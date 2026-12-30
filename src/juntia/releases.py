"""Compare the running image with Juntia's latest published CalVer release."""

import asyncio
import logging
import re
from datetime import date
from time import monotonic
from typing import Literal

import httpx

from .contracts import Contract

log = logging.getLogger(__name__)
LATEST_RELEASE = "https://api.github.com/repos/DrDonoso/juntia/releases/latest"


class VersionStatusOut(Contract):
    version: str
    latest: str | None
    status: Literal["current", "available", "local", "unknown"]


def calver(tag: str) -> tuple[date, int]:
    # The first image of the day has no suffix; later ones start at .02.
    match = re.fullmatch(r"v?([0-9]{8})(?:\.([0-9]+))?", tag)
    if not match:
        raise ValueError("Invalid release tag")
    revision = int(match[2] or "1")
    if revision < 1:
        raise ValueError("Invalid release revision")
    return date.fromisoformat(match[1]), revision


class ReleaseChecker:
    """One check per application, shared by every signed-in account."""

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.transport = transport
        self.lock = asyncio.Lock()
        self.cached: VersionStatusOut | None = None
        self.expires = 0.0

    async def status(self, installed: str) -> VersionStatusOut:
        async with self.lock:
            if self.cached and self.cached.version == installed and monotonic() < self.expires:
                return self.cached
            try:
                result = await self._check(installed)
            except (httpx.HTTPError, TimeoutError, ValueError) as error:
                log.warning("Could not check the latest Juntia release (%s)", type(error).__name__)
                result = VersionStatusOut(version=installed, latest=None, status="unknown")
            self.cached = result
            self.expires = monotonic() + (300 if result.status == "unknown" else 3600)
            return result

    async def _check(self, installed: str) -> VersionStatusOut:
        current = calver(installed)
        async with asyncio.timeout(4), httpx.AsyncClient(transport=self.transport) as client:
            response = await client.get(LATEST_RELEASE, headers={"User-Agent": "Juntia"})
            response.raise_for_status()
        data = response.json()
        tag = data.get("tag_name") if isinstance(data, dict) else None
        if not isinstance(tag, str):
            raise ValueError("Missing release tag")
        return VersionStatusOut(
            version=installed, latest=tag,
            status="available" if current < calver(tag) else "current",
        )
