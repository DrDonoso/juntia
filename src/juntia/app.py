import logging
import traceback
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from starlette.responses import FileResponse, JSONResponse
from starlette.staticfiles import StaticFiles
from starlette.types import ASGIApp

from . import (
    api,
    auth,
    community_actions,
    community_documents,
    community_events,
    community_images,
    contacts,
    document_index,
    document_reading,
    google_auth,
    notifications,
    push,
    queries,
    search,
    storage_admin,
    users,
    whats_new,
)
from .config import Settings, retired_settings
from .contracts import Contract, reader_route
from .db import State, User
from .errors import AppError
from .imports import clean_expired
from .middleware import SecurityMiddleware
from .releases import ReleaseChecker, VersionStatusOut
from .texts import ServerLanguage, texts

log = logging.getLogger(__name__)


class FinanceApp(FastAPI):
    def build_middleware_stack(self) -> ASGIApp:
        return SecurityMiddleware(super().build_middleware_stack(), lambda: self.state.settings)


class HealthOut(Contract):
    status: str


class VersionOut(Contract):
    version: str
    build_date: str


async def warn_without_administrators(db: AsyncSession) -> None:
    if await db.scalar(select(User.id).limit(1)) is None:
        return
    if await db.scalar(select(User.id).where(
        User.administrator.is_(True), User.disabled.is_(False),
    ).limit(1)) is None:
        log.warning(
            "No account is an administrator: grant the role with "
            "`python -m juntia.admins grant EMAIL` (docs/deployment.md)"
        )


def create_app(
    config: Settings | None = None, *, text_worker: bool = True, notifier: bool = True
) -> FastAPI:
    """`text_worker=False` leaves the shared documents' text unread until tests read it, and
    `notifier=False` leaves the notifications alone until tests call
    ``app.state.notifier.tick``."""

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        current = config or Settings()
        application.state.settings = current
        for name in retired_settings():
            log.warning(
                "%s is no longer used and is ignored: remove it. Accounts with the "
                "administrator role replace the technical administrator (docs/deployment.md)",
                name,
            )
        current.upload_dir.mkdir(parents=True, exist_ok=True)
        # SQL parameters can hold personal data: keep them out of error messages and logs.
        engine = create_async_engine(current.database_url, pool_pre_ping=True, hide_parameters=True)
        application.state.sessions = async_sessionmaker(engine, expire_on_commit=False)
        application.state.google_provider = google_auth.GoogleProvider(current)
        application.state.releases = ReleaseChecker()
        reader = document_index.DocumentReader(application.state.sessions, current)
        application.state.document_reader = reader
        application.state.notifier = push.Notifier(application.state.sessions, current)
        try:
            async with application.state.sessions() as db:
                if await db.get(State, 1) is None:
                    raise RuntimeError("Run migrations and seed before starting the application")
                await warn_without_administrators(db)
                await clean_expired(db, current.upload_dir)
                await auth.clean_user_access(db)
                await community_documents.clean_uploads(db, current.upload_dir)
            await reader.prepare()
            if text_worker:
                reader.start()
            if notifier:
                await application.state.notifier.start()
            yield
        finally:
            await application.state.notifier.stop()
            await reader.stop()
            await application.state.google_provider.close()
            await engine.dispose()

    application = FinanceApp(
        title="Juntia",
        version="0.1.0",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @application.exception_handler(AppError)
    async def known_error(request: Request, error: AppError) -> JSONResponse:
        content: dict[str, object] = {"code": error.code}
        if error.fields:
            content["fields"] = error.fields
        return JSONResponse(content, status_code=error.status)

    @application.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
        content: dict[str, object] = {"code": "invalid_request"}
        path = request.url.path
        if path == "/api/admin/dwellings/layout":
            content["code"] = "dwelling_layout_invalid"
        if path == "/api/events" or path.startswith("/api/events/"):
            fields = community_events.validation_fields(error.errors())
            if fields:
                content["fields"] = fields
        if path == "/api/contacts" or path.startswith("/api/contacts/") or (
            path == "/api/contact-tags" or path.startswith("/api/contact-tags/")
        ) or path.startswith(("/api/admin/contact-tags", "/api/admin/action-labels")):
            fields = contacts.validation_fields(
                error.errors(), tag=path.startswith((
                    "/api/contact-tags", "/api/admin/contact-tags", "/api/admin/action-labels",
                )),
            )
            if fields:
                content["fields"] = fields
        return JSONResponse(content, status_code=422)

    @application.exception_handler(Exception)
    async def unexpected(request: Request, error: Exception) -> JSONResponse:
        # Exception strings can contain SQL parameters or imported personal data.
        log.error(
            "Unhandled %s\n%s",
            type(error).__name__,
            "".join(traceback.format_tb(error.__traceback__)),
        )
        return JSONResponse({"code": "internal_error"}, status_code=500)

    application.include_router(auth.router)
    application.include_router(google_auth.router)
    application.include_router(users.router)
    application.include_router(users.public_router)
    application.include_router(users.profile_router)
    application.include_router(community_actions.router)
    application.include_router(community_actions.admin_router)
    application.include_router(community_images.actions_router)
    application.include_router(storage_admin.router)
    application.include_router(community_images.events_router)
    application.include_router(community_events.router)
    application.include_router(community_documents.router)
    application.include_router(community_documents.admin_router)
    application.include_router(community_documents.settings_router)
    application.include_router(document_reading.router)
    application.include_router(contacts.router)
    application.include_router(search.router)
    application.include_router(whats_new.router)
    application.include_router(notifications.router)
    application.include_router(push.router)
    application.include_router(api.public_router)
    application.include_router(api.reader)
    application.include_router(api.admin_router)

    @application.get("/health", response_model=HealthOut)
    async def health(db: auth.DB) -> HealthOut:
        if await db.scalar(select(State.id).where(State.id == 1)) != 1:
            raise AppError("not_ready", 503)
        return HealthOut(status="ok")

    @application.get("/api/version", response_model=VersionOut)
    async def version(request: Request) -> VersionOut:
        current = auth.settings(request)
        return VersionOut(version=current.image_tag, build_date=current.build_date)

    @application.get("/api/version/status", response_model=VersionStatusOut)
    async def version_status(
        request: Request, user_id: auth.CurrentUser, db: auth.DB
    ) -> VersionStatusOut:
        installed = auth.settings(request).image_tag
        if installed == "development":
            return VersionStatusOut(version=application.version, latest=None, status="local")
        # Release the connection used to authenticate before waiting on GitHub.
        await db.rollback()
        checker: ReleaseChecker = application.state.releases
        return await checker.status(installed)

    @application.get("/manifest.webmanifest", include_in_schema=False)
    async def manifest(db: auth.DB, language: ServerLanguage) -> JSONResponse:
        general = await queries.general_settings(db)
        return JSONResponse(
            {
                "id": "/",
                "name": general.community_name,
                "short_name": general.community_name,
                "description": texts(language).manifest_description,
                "lang": language,
                "dir": "ltr",
                "start_url": "/",
                "scope": "/",
                "display": "standalone",
                "background_color": "#eaf1f8",
                "theme_color": "#123a6b",
                "icons": [
                    {
                        "src": "/icons/icon-192.png",
                        "sizes": "192x192",
                        "type": "image/png",
                        "purpose": "any",
                    },
                    {
                        "src": "/icons/icon-512.png",
                        "sizes": "512x512",
                        "type": "image/png",
                        "purpose": "any",
                    },
                    {
                        "src": "/icons/icon-maskable-512.png",
                        "sizes": "512x512",
                        "type": "image/png",
                        "purpose": "maskable",
                    },
                    {"src": "/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"},
                ],
            },
            media_type="application/manifest+json",
        )

    dist = Path("frontend/dist")
    if (dist / "assets").is_dir():
        application.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")
    if (dist / "fonts").is_dir():
        application.mount("/fonts", StaticFiles(directory=dist / "fonts"), name="fonts")
    if (dist / "icons").is_dir():
        application.mount("/icons", StaticFiles(directory=dist / "icons"), name="icons")

    @application.get("/{path:path}", include_in_schema=False)
    async def frontend(path: str):
        if path in {"theme-init.js", "icon.svg"} and (dist / path).is_file():
            return FileResponse(dist / path)
        # The service worker of push notifications (frontend/public/sw.js), for the whole site.
        if path == "sw.js" and (dist / path).is_file():
            return FileResponse(dist / path, media_type="text/javascript")
        if path not in {
            "",
            "transactions",
            "admin",
            "login",
            "activate",
            "forgot-password",
            "reset-password",
            "profile",
            "neighbors",
        } and not path.startswith("admin/") and not reader_route("/" + path):
            raise AppError("not_found", 404)
        if not (dist / "index.html").is_file():
            raise AppError("frontend_not_built", 503)
        return FileResponse(dist / "index.html")

    return application


app = create_app()
