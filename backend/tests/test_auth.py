import json
import time
from uuid import UUID

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.config import Settings
from app.factory import create_app
from tests.client import app_client

pytestmark = pytest.mark.anyio
SUBJECT = "00000000-0000-4000-8000-000000000001"


@pytest.fixture(scope="module")
def private_key() -> ec.EllipticCurvePrivateKey:
    return ec.generate_private_key(ec.SECP256R1())


def token_for(key: ec.EllipticCurvePrivateKey, **changes: object) -> str:
    claims = {
        "sub": SUBJECT,
        "aud": "authenticated",
        "role": "authenticated",
        "iss": "https://derkuplzvtyulpobwyew.supabase.co/auth/v1",
        "iat": int(time.time()) - 1,
        "exp": int(time.time()) + 600,
        "user_metadata": {"role": "ADMIN", "vai_tro_id": 1},
        **changes,
    }
    return jwt.encode(claims, key, algorithm="ES256", headers={"kid": "test-key"})


def profile_for(role: str = "HOC_VIEN", status: str = "HOAT_DONG") -> dict[str, object]:
    return {
        "id": SUBJECT,
        "email": "fixture@example.invalid",
        "ho_ten": "Học viên kiểm thử",
        "ma_vai_tro": role,
        "trang_thai": status,
        "anh_dai_dien": None,
        "trinh_do": None,
        "muc_tieu_hoc_tap": None,
        "hoc_vi": None,
        "chuyen_mon": None,
        "gioi_thieu": None,
    }


def auth_transport(
    key: ec.EllipticCurvePrivateKey, profile: dict[str, object], calls: list[httpx.Request]
) -> httpx.MockTransport:
    jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(key.public_key()))
    jwk.update({"kid": "test-key", "alg": "ES256", "use": "sig"})

    def respond(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path.endswith("jwks.json"):
            return httpx.Response(200, json={"keys": [jwk]})
        assert request.headers["authorization"].startswith("Bearer ")
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": SUBJECT, "is_anonymous": False})
        if request.url.path == "/rest/v1/rpc/ho_so_cua_toi":
            assert json.loads(request.content) == {}
            return httpx.Response(200, json=profile)
        if request.method == "PATCH":
            assert request.url.params["id"] == f"eq.{SUBJECT}"
            update = json.loads(request.content)
            assert set(update) == {"ho_ten", "trinh_do", "muc_tieu_hoc_tap", "gioi_thieu"}
            profile.update(update)
            return httpx.Response(204)
        raise AssertionError("Unexpected request")

    return httpx.MockTransport(respond)


async def test_missing_token_rejected(settings: Settings) -> None:
    async with app_client(
        create_app(settings, transport=httpx.MockTransport(lambda r: httpx.Response(500)))
    ) as client:
        response = await client.get("/api/v1/me")
        assert response.status_code == 401
        assert response.headers["www-authenticate"] == "Bearer"
        assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize(
    "changes",
    [
        {"exp": 1},
        {"iss": "https://evil.invalid/auth/v1"},
        {"aud": "other"},
        {"role": "service_role"},
        {"is_anonymous": True},
        {"iat": 9999999999},
        {"sub": "invalid-uuid"},
        {"sub": "00000000-0000-4000-8000-000000000099"},
    ],
)
async def test_invalid_claims_are_rejected(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey, changes: dict[str, object]
) -> None:
    calls: list[httpx.Request] = []
    app = create_app(settings, transport=auth_transport(private_key, profile_for(), calls))
    async with app_client(app) as client:
        response = await client.get(
            "/api/v1/me", headers={"Authorization": f"Bearer {token_for(private_key, **changes)}"}
        )
        assert response.status_code == 401
        assert "fixture@example.invalid" not in response.text
        assert not any(r.url.path.endswith("ho_so_cua_toi") for r in calls)


async def test_forged_signature_is_rejected(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey
) -> None:
    calls: list[httpx.Request] = []
    app = create_app(settings, transport=auth_transport(private_key, profile_for(), calls))
    forged = token_for(ec.generate_private_key(ec.SECP256R1()))
    async with app_client(app) as client:
        assert (
            await client.get("/api/v1/me", headers={"Authorization": f"Bearer {forged}"})
        ).status_code == 401
    assert not any(r.url.path == "/auth/v1/user" for r in calls)


@pytest.mark.parametrize("role", ["ADMIN", "GIANG_VIEN", "HOC_VIEN"])
@pytest.mark.parametrize(
    "space,expected_role",
    [("learning", "HOC_VIEN"), ("teaching", "GIANG_VIEN"), ("administration", "ADMIN")],
)
async def test_role_matrix_uses_database_not_user_metadata(
    settings: Settings,
    private_key: ec.EllipticCurvePrivateKey,
    role: str,
    space: str,
    expected_role: str,
) -> None:
    calls: list[httpx.Request] = []
    app = create_app(settings, transport=auth_transport(private_key, profile_for(role), calls))
    async with app_client(app) as client:
        response = await client.get(
            f"/api/v1/auth/access/{space}",
            headers={"Authorization": f"Bearer {token_for(private_key)}"},
        )
        assert response.status_code == (200 if role == expected_role else 403)


async def test_lock_is_read_fresh_without_trusting_token(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey
) -> None:
    profile = profile_for()
    calls: list[httpx.Request] = []
    app = create_app(settings, transport=auth_transport(private_key, profile, calls))
    headers = {"Authorization": f"Bearer {token_for(private_key)}"}
    async with app_client(app) as client:
        assert (await client.get("/api/v1/me", headers=headers)).status_code == 200
        profile["trang_thai"] = "BI_KHOA"
        response = await client.get("/api/v1/me", headers=headers)
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "ACCOUNT_LOCKED"
        assert (
            await client.get("/api/v1/auth/access/learning", headers=headers)
        ).status_code == 403
    assert len([r for r in calls if r.url.path.endswith("jwks.json")]) == 1


async def test_profile_update_has_no_role_email_or_password_fields(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey
) -> None:
    profile = profile_for()
    calls: list[httpx.Request] = []
    app = create_app(settings, transport=auth_transport(private_key, profile, calls))
    headers = {"Authorization": f"Bearer {token_for(private_key)}"}
    async with app_client(app) as client:
        for key in ["role", "vai_tro_id", "email", "password", "id", "account_status"]:
            response = await client.patch(
                "/api/v1/me",
                headers=headers,
                json={"full_name": "Updated", key: "sensitive-fixture"},
            )
            assert response.status_code == 422
            assert "sensitive-fixture" not in response.text
        response = await client.patch(
            "/api/v1/me", headers=headers, json={"full_name": "Updated", "level": "CO_BAN"}
        )
        assert response.status_code == 200
        assert response.json()["full_name"] == "Updated"
        assert response.json()["role"] == "HOC_VIEN"
        assert response.json()["email"] == "fixture@example.invalid"


async def test_cross_user_profile_response_fails_closed(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey
) -> None:
    profile = profile_for()
    profile["id"] = str(UUID(int=99))
    app = create_app(settings, transport=auth_transport(private_key, profile, []))
    async with app_client(app) as client:
        assert (
            await client.get(
                "/api/v1/me", headers={"Authorization": f"Bearer {token_for(private_key)}"}
            )
        ).status_code == 401


async def test_auth_outage_is_not_reported_as_a_bad_password(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey
) -> None:
    app = create_app(
        settings, transport=httpx.MockTransport(lambda r: httpx.Response(503, text="private"))
    )
    async with app_client(app) as client:
        response = await client.get(
            "/api/v1/me", headers={"Authorization": f"Bearer {token_for(private_key)}"}
        )
        assert response.status_code == 503
        assert "private" not in response.text


async def test_auth_network_diagnostic_never_logs_credentials(
    settings: Settings, private_key: ec.EllipticCurvePrivateKey, capsys: pytest.CaptureFixture[str]
) -> None:
    def timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("private-auth-sentinel", request=request)

    token = token_for(private_key)
    async with app_client(create_app(settings, transport=httpx.MockTransport(timeout))) as client:
        response = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 503
    logs = capsys.readouterr().out
    assert "ConnectTimeout" in logs and "auth_dependency_failed" in logs
    assert "private-auth-sentinel" not in logs and token not in logs
    assert settings.supabase_publishable_key.get_secret_value() not in logs
