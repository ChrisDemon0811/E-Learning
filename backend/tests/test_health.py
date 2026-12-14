import os

import httpx
import pytest

from app.core.config import Settings
from app.factory import create_app
from tests.client import app_client


async def test_liveness_does_not_call_supabase(settings: Settings) -> None:

    def unexpected(request: httpx.Request) -> httpx.Response:
        raise AssertionError("Liveness must not depend on a network service")

    async with app_client(
        create_app(settings, transport=httpx.MockTransport(unexpected))
    ) as client:
        response = await client.get("/api/v1/health")
        assert response.status_code == 200
        assert response.json() == {
            "status": "ok",
            "service": "e-learning-backend",
            "version": "0.1.0",
        }
        assert response.headers["x-request-id"]


async def test_readiness_uses_bounded_public_select_and_closes_client(settings: Settings) -> None:
    calls = []

    def respond(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        assert request.method == "GET"
        assert request.url.host == "derkuplzvtyulpobwyew.supabase.co"
        assert request.url.path == "/rest/v1/linh_vuc"
        assert dict(request.url.params) == {"select": "id", "limit": "1"}
        assert request.headers["apikey"] == "sb_publishable_unit_test_only"
        assert "authorization" not in request.headers
        assert request.extensions["timeout"]["read"] == 1
        return httpx.Response(200, json=[{"id": 7}])

    app = create_app(settings, transport=httpx.MockTransport(respond))
    async with app_client(app) as client:
        connection = app.state.supabase
        response = await client.get("/api/v1/health/ready")
        assert response.status_code == 200
        assert response.json() == {"status": "ready", "checks": {"supabase": "ok"}}
    assert len(calls) == 1
    assert connection.client.is_closed


@pytest.mark.parametrize("status", [401, 403, 404, 429, 500, 302])
async def test_upstream_failure_is_503_without_details(settings: Settings, status: int) -> None:
    transport = httpx.MockTransport(
        lambda request: httpx.Response(status, text="PRIVATE upstream credentials and SQL")
    )
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.get("/api/v1/health/ready")
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "DEPENDENCY_UNAVAILABLE"
        assert response.json()["error"]["request_id"] == response.headers["x-request-id"]
        assert "PRIVATE" not in response.text
        assert (await client.get("/api/v1/health")).status_code == 200


@pytest.mark.parametrize("failure", [httpx.ConnectError, httpx.ReadTimeout])
async def test_network_failure_is_503(settings: Settings, failure: type[httpx.HTTPError]) -> None:

    def respond(request: httpx.Request) -> httpx.Response:
        raise failure("sensitive network message", request=request)

    async with app_client(create_app(settings, transport=httpx.MockTransport(respond))) as client:
        response = await client.get("/api/v1/health/ready")
        assert response.status_code == 503
        assert "sensitive" not in response.text


@pytest.mark.parametrize(
    "body", [b"bad json", b"{}", b'[{"unexpected":"private"}]', b'[{"id":true}]']
)
async def test_unexpected_data_api_response_is_not_healthy(settings: Settings, body: bytes) -> None:
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=body))
    async with app_client(create_app(settings, transport=transport)) as client:
        assert (await client.get("/api/v1/health/ready")).status_code == 503


async def test_openapi_lists_only_implemented_endpoints(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    async with app_client(create_app(settings, transport=healthy_transport)) as client:
        schema = (await client.get("/openapi.json")).json()
        assert set(schema["paths"]) == {
            "/api/v1/health",
            "/api/v1/health/ready",
            "/api/v1/me",
            "/api/v1/auth/access/learning",
            "/api/v1/auth/access/teaching",
            "/api/v1/auth/access/administration",
            "/api/v1/admin/users",
            "/api/v1/admin/users/statistics",
            "/api/v1/admin/users/{user_id}",
            "/api/v1/admin/roles",
            "/api/v1/admin/fields",
            "/api/v1/admin/fields/{category_id}",
            "/api/v1/admin/tags",
            "/api/v1/admin/tags/{category_id}",
            "/api/v1/instructor/courses",
            "/api/v1/instructor/courses/{course_id}",
            "/api/v1/instructor/courses/{course_id}/status",
            "/api/v1/instructor/fields",
            "/api/v1/instructor/tags",
            "/api/v1/instructor/courses/{course_id}/curriculum",
            "/api/v1/instructor/courses/{course_id}/curriculum/commands",
        }
        assert "503" in schema["paths"]["/api/v1/health/ready"]["get"]["responses"]
        assert (await client.get("/api/v1/me")).status_code == 401
        for path in ["/api/v1/courses", "/health"]:
            assert (await client.get(path)).status_code == 404


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_LIVE_SUPABASE") != "1", reason="Live check is opt-in")
async def test_live_supabase_readiness() -> None:
    async with app_client(create_app(Settings())) as client:
        response = await client.get("/api/v1/health/ready")
        assert response.status_code == 200, "Live readiness failed; inspect sanitized server logs"


pytestmark = pytest.mark.anyio
