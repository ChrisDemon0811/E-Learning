import json

import httpx
import pytest
from fastapi import FastAPI
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.factory import create_app
from tests.client import app_client


async def test_not_found_and_method_not_allowed_have_consistent_errors(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    async with app_client(create_app(settings, transport=healthy_transport)) as client:
        for method, path, status, code in [
            ("GET", "/missing", 404, "NOT_FOUND"),
            ("POST", "/api/v1/health", 405, "METHOD_NOT_ALLOWED"),
        ]:
            response = await client.request(method, path)
            assert response.status_code == status
            assert response.json()["error"]["code"] == code
            assert response.json()["error"]["request_id"] == response.headers["x-request-id"]
            assert set(response.json()["error"]) == {"code", "message", "details", "request_id"}


class ValidationPayload(BaseModel):
    count: int = Field(ge=1)


def add_validation_fixture(app: FastAPI) -> None:

    @app.post("/test-only/validation", include_in_schema=False)
    async def validate(payload: ValidationPayload) -> ValidationPayload:
        return payload


async def test_validation_does_not_echo_sensitive_input(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    app = create_app(settings, transport=healthy_transport)
    add_validation_fixture(app)
    async with app_client(app) as client:
        response = await client.post("/test-only/validation", json={"count": "secret-user-input"})
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "VALIDATION_ERROR"
        assert response.json()["error"]["details"][0]["location"] == ["body", "count"]
        assert "secret-user-input" not in response.text
        assert "input" not in response.json()["error"]["details"][0]


async def test_unhandled_error_is_safe_correlated_and_cors_enabled(
    settings: Settings, healthy_transport: httpx.MockTransport, capsys: pytest.CaptureFixture[str]
) -> None:
    app = create_app(settings, transport=healthy_transport)

    @app.get("/test-only/error", include_in_schema=False)
    async def fail() -> None:
        raise RuntimeError("sensitive-internal-error")

    async with app_client(app) as client:
        response = await client.get(
            "/test-only/error?key=sensitive-query",
            headers={"Origin": "http://localhost:5173", "X-Request-ID": "test-error"},
        )
        assert response.status_code == 500
        assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
        assert response.headers["x-request-id"] == "test-error"
        assert response.json()["error"]["request_id"] == "test-error"
        assert "sensitive" not in response.text
    logs = capsys.readouterr().out
    assert "sensitive" not in logs
    events = [json.loads(line) for line in logs.splitlines()]
    assert any(e["event"] == "unhandled_exception" for e in events)
    assert any(e["event"] == "http_request" and e["status_code"] == 500 for e in events)
    assert all(e["request_id"] == "test-error" for e in events)


async def test_upstream_credentials_and_body_are_not_logged(
    settings: Settings, capsys: pytest.CaptureFixture[str]
) -> None:
    transport = httpx.MockTransport(
        lambda request: httpx.Response(401, text="sensitive-upstream-body")
    )
    async with app_client(create_app(settings, transport=transport)) as client:
        await client.get("/api/v1/health/ready", headers={"Authorization": "sensitive-token"})
    logs = capsys.readouterr().out
    assert "sensitive" not in logs
    assert settings.supabase_publishable_key.get_secret_value() not in logs


async def test_cors_allows_only_configured_origin_and_method(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    async with app_client(create_app(settings, transport=healthy_transport)) as client:
        allowed = await client.options(
            "/api/v1/health",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "x-request-id",
            },
        )
        assert allowed.status_code == 200
        assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
        assert "access-control-allow-credentials" not in allowed.headers
        blocked = await client.options(
            "/api/v1/health",
            headers={"Origin": "https://untrusted.test", "Access-Control-Request-Method": "GET"},
        )
        assert blocked.status_code == 400
        assert "access-control-allow-origin" not in blocked.headers
        blocked_method = await client.options(
            "/api/v1/health",
            headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "PUT"},
        )
        assert blocked_method.status_code == 400


async def test_invalid_request_id_is_replaced(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    async with app_client(create_app(settings, transport=healthy_transport)) as client:
        response = await client.get("/api/v1/health", headers={"X-Request-ID": "x" * 65})
        assert response.headers["x-request-id"] != "x" * 65
        assert len(response.headers["x-request-id"]) == 36


async def test_production_disables_documentation(
    settings: Settings, healthy_transport: httpx.MockTransport
) -> None:
    settings.app_env = "production"
    async with app_client(create_app(settings, transport=healthy_transport)) as client:
        assert (await client.get("/docs")).status_code == 404
        assert (await client.get("/openapi.json")).status_code == 404


pytestmark = pytest.mark.anyio
