"""The installed version remains public and independent of the signed-in update check."""

import asyncio

import httpx
import pytest

from juntia import releases
from juntia.releases import ReleaseChecker


def test_only_the_local_version_is_public(admin, config):
    requests = []

    def release(request):
        requests.append(request)
        return httpx.Response(200, json={"tag_name": "20261213"})

    admin.app.state.releases = ReleaseChecker(httpx.MockTransport(release))
    config.image_tag = "20261212"
    assert admin.get("/api/version/status").json() == {
        "version": "20261212", "latest": "20261213", "status": "available",
    }
    assert admin.post("/api/auth/logout").status_code == 204
    assert admin.get("/api/version/status").status_code == 401
    assert admin.get("/api/version").json() == {
        "version": config.image_tag, "build_date": config.build_date,
    }
    assert len(requests) == 1


def test_local_and_unrecognised_builds_do_not_call_github(admin, config):
    def reject(request):
        pytest.fail("A non-release build must not contact GitHub")

    admin.app.state.releases = ReleaseChecker(httpx.MockTransport(reject))
    config.image_tag = "development"
    assert admin.get("/api/version/status").json() == {
        "version": admin.app.version, "latest": None, "status": "local",
    }
    for tag in ("latest", "20260229", "20261212.00"):
        config.image_tag = tag
        assert admin.get("/api/version/status").json() == {
            "version": tag, "latest": None, "status": "unknown",
        }


@pytest.mark.parametrize(("installed", "latest", "expected"), [
    ("20261212", "v20261212", "current"),
    ("v20261212", "20261212.02", "available"),
    ("20261212.99", "20261212.100", "available"),
    ("20261212.10", "20261212.2", "current"),
    ("20261213", "20261212.03", "current"),
    ("20261212.03", "20261213", "available"),
])
async def test_compares_dates_and_numeric_revisions(installed, latest, expected):
    def release(request):
        assert str(request.url) == "https://api.github.com/repos/DrDonoso/juntia/releases/latest"
        return httpx.Response(200, json={"tag_name": latest})

    result = await ReleaseChecker(httpx.MockTransport(release)).status(installed)
    assert result.model_dump() == {"version": installed, "latest": latest, "status": expected}


@pytest.mark.parametrize("response", [
    httpx.Response(403), httpx.Response(200, text="not JSON"),
    httpx.Response(200, json=[]), httpx.Response(200, json={"tag_name": 42}),
    httpx.Response(200, json={"tag_name": "20261301"}),
])
async def test_failed_comparisons_do_not_claim_to_be_current(response, caplog):
    checker = ReleaseChecker(httpx.MockTransport(lambda request: response))
    result = await checker.status("20261212")
    assert result.status == "unknown" and result.latest is None
    assert "Could not check the latest Juntia release" in caplog.text


async def test_concurrent_checks_share_success_and_failure_until_expiry(monkeypatch):
    now = 0
    monkeypatch.setattr(releases, "monotonic", lambda: now)
    requests = []

    async def release(request):
        requests.append(request)
        await asyncio.sleep(0)
        if len(requests) == 2:
            raise httpx.ReadTimeout("No response")
        return httpx.Response(200, json={"tag_name": "20261212" if now == 0 else "20261213"})

    checker = ReleaseChecker(httpx.MockTransport(release))
    first, second = await asyncio.gather(checker.status("20261212"), checker.status("20261212"))
    assert first.status == second.status == "current"
    now = 3599
    assert (await checker.status("20261212")).status == "current"
    assert len(requests) == 1
    now = 3600
    assert (await checker.status("20261212")).status == "unknown"
    now += 299
    assert (await checker.status("20261212")).status == "unknown"
    assert len(requests) == 2
    now += 1
    assert (await checker.status("20261212")).status == "available"
    assert len(requests) == 3
