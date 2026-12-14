import json

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.config import Settings
from app.factory import create_app
from tests.client import app_client
from tests.test_auth import auth_transport, profile_for, token_for

pytestmark = pytest.mark.anyio
TARGET = "00000000-0000-4000-8000-000000000002"
OPERATIONS = [
    ("GET", "/users"),
    ("GET", "/users/statistics"),
    ("GET", f"/users/{TARGET}"),
    ("PATCH", f"/users/{TARGET}"),
    ("GET", "/roles"),
    ("GET", "/fields"),
    ("POST", "/fields"),
    ("PATCH", "/fields/1"),
    ("DELETE", "/fields/1"),
    ("GET", "/tags"),
    ("POST", "/tags"),
    ("PATCH", "/tags/1"),
    ("DELETE", "/tags/1"),
]


@pytest.fixture
def key() -> ec.EllipticCurvePrivateKey:
    return ec.generate_private_key(ec.SECP256R1())


def transport_for(
    key: ec.EllipticCurvePrivateKey,
    role: str = "ADMIN",
    status: str = "HOAT_DONG",
    error: str | None = None,
    malformed: bool = False,
) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    calls: list[httpx.Request] = []
    auth = auth_transport(key, profile_for(role, status), calls)

    def respond(r: httpx.Request) -> httpx.Response:
        if r.url.path.startswith("/auth/") or r.url.path.endswith("/ho_so_cua_toi"):
            return auth.handler(r)
        calls.append(r)
        verified_request = next(call for call in calls if call.url.path == "/auth/v1/user")
        assert r.headers["authorization"] == verified_request.headers["authorization"]
        if error:
            return httpx.Response(400, json={"code": error, "message": "private upstream sentinel"})
        if malformed:
            return httpx.Response(200, json={"private": "malformed"})
        detail = {**profile_for(), "id": TARGET, "ngay_tao": "2026-12-13T00:00:00Z"}
        if r.url.path.endswith("quan_tri_danh_sach_nguoi_dung"):
            body = json.loads(r.content)
            summary = {
                k: v
                for k, v in detail.items()
                if k in {"id", "email", "ho_ten", "ma_vai_tro", "trang_thai", "ngay_tao"}
            }
            return httpx.Response(
                200,
                json={
                    "items": [summary],
                    "total": 1,
                    "page": body["p_trang"],
                    "page_size": body["p_kich_thuoc"],
                },
            )
        if r.url.path.endswith("quan_tri_thong_ke_nguoi_dung"):
            return httpx.Response(
                200,
                json={
                    "total": 2,
                    "active": 2,
                    "locked": 0,
                    "by_role": [
                        {"role": "ADMIN", "count": 1},
                        {"role": "HOC_VIEN", "count": 1},
                        {"role": "GIANG_VIEN", "count": 0},
                    ],
                },
            )
        if r.url.path.endswith("quan_tri_cap_nhat_nguoi_dung"):
            update = json.loads(r.content)
            detail["ma_vai_tro"] = update["p_vai_tro"] or "HOC_VIEN"
            detail["trang_thai"] = update["p_trang_thai"] or "HOAT_DONG"
            return httpx.Response(200, json=detail)
        if r.url.path.endswith("quan_tri_chi_tiet_nguoi_dung"):
            return httpx.Response(200, json=detail)
        if r.url.path.endswith("/vai_tro"):
            return httpx.Response(
                200, json=[{"id": 1, "ma_vai_tro": "ADMIN", "ten_vai_tro": "Quản trị viên"}]
            )
        assert r.url.path in {"/rest/v1/linh_vuc", "/rest/v1/the"}
        item: dict[str, object] = {"id": 1, "ten": "Danh mục thật từ gateway"}
        if r.url.path.endswith("linh_vuc"):
            item["mo_ta"] = None
        if r.method in {"POST", "PATCH"}:
            item.update(json.loads(r.content))
        return httpx.Response(
            201 if r.method == "POST" else 200, json=[item], headers={"Content-Range": "0-0/1"}
        )

    return httpx.MockTransport(respond), calls


@pytest.mark.parametrize(
    "role,status,expected",
    [("HOC_VIEN", "HOAT_DONG", 403), ("GIANG_VIEN", "HOAT_DONG", 403), ("ADMIN", "BI_KHOA", 403)],
)
@pytest.mark.parametrize("method,path", OPERATIONS)
async def test_every_admin_operation_denies_wrong_role_and_locked_account(
    settings: Settings,
    key: ec.EllipticCurvePrivateKey,
    role: str,
    status: str,
    expected: int,
    method: str,
    path: str,
) -> None:
    transport, calls = transport_for(key, role, status)
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.request(
            method,
            "/api/v1/admin" + path,
            headers={"Authorization": f"Bearer {token_for(key)}"},
            json={"name": "Fixture"},
        )
        assert response.status_code == expected
    assert all(
        r.url.path.startswith("/auth/") or r.url.path.endswith("/ho_so_cua_toi") for r in calls
    )


async def test_admin_list_search_filter_pagination_detail_stats_and_roles(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        r = await client.get(
            "/api/v1/admin/users",
            params={
                "search": "  fixture@example.invalid ",
                "role": "HOC_VIEN",
                "status": "HOAT_DONG",
                "page": 2,
                "page_size": 10,
            },
            headers=headers,
        )
        assert r.status_code == 200 and r.json()["items"][0]["role"] == "HOC_VIEN"
        assert r.headers["cache-control"] == "no-store"
        request = next(r for r in calls if r.url.path.endswith("quan_tri_danh_sach_nguoi_dung"))
        assert json.loads(request.content) == {
            "p_tim_kiem": "fixture@example.invalid",
            "p_vai_tro": "HOC_VIEN",
            "p_trang_thai": "HOAT_DONG",
            "p_trang": 2,
            "p_kich_thuoc": 10,
        }
        assert (await client.get(f"/api/v1/admin/users/{TARGET}", headers=headers)).json()[
            "id"
        ] == TARGET
        assert (await client.get("/api/v1/admin/users/statistics", headers=headers)).json()[
            "total"
        ] == 2
        assert (await client.get("/api/v1/admin/roles", headers=headers)).json()[0][
            "code"
        ] == "ADMIN"


async def test_admin_mutations_and_category_query_use_only_user_jwt(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        for value in [
            {"role": "GIANG_VIEN"},
            {"account_status": "BI_KHOA"},
            {"account_status": "HOAT_DONG"},
        ]:
            r = await client.patch(
                f"/api/v1/admin/users/{TARGET}",
                headers=headers,
                json={"expected_role": "HOC_VIEN", "expected_status": "HOAT_DONG", **value},
            )
            assert r.status_code == 200
        for kind in ["fields", "tags"]:
            assert (
                await client.get(
                    f"/api/v1/admin/{kind}",
                    headers=headers,
                    params={"search": "100%_", "page": 2, "page_size": 10},
                )
            ).status_code == 200
            table = "linh_vuc" if kind == "fields" else "the"
            query = next(
                r.url.params
                for r in calls
                if r.url.path.endswith("/" + table) and r.method == "GET"
            )
            assert (
                query["offset"] == "10"
                and query["limit"] == "10"
                and query["ten"] == "ilike.%100\\%\\_%"
            )
            assert (
                await client.post(f"/api/v1/admin/{kind}", headers=headers, json={"name": " New "})
            ).json()["name"] == "New"
            assert (
                await client.patch(
                    f"/api/v1/admin/{kind}/1", headers=headers, json={"name": "Updated"}
                )
            ).status_code == 200
            assert (await client.delete(f"/api/v1/admin/{kind}/1", headers=headers)).json() == {
                "deleted": True
            }


@pytest.mark.parametrize(
    "sqlstate,code,status",
    [
        ("P4410", "LAST_ACTIVE_ADMIN", 409),
        ("P4411", "SELF_ACCESS_CHANGE", 409),
        ("P4409", "STALE_USER", 409),
        ("P4404", "USER_NOT_FOUND", 404),
        ("P0001", "ROLE_IN_USE", 409),
        ("P4422", "INVALID_OPERATION", 422),
        ("PGRST202", "MIGRATION_REQUIRED", 503),
        ("42501", "FORBIDDEN", 403),
    ],
)
async def test_safe_user_errors(
    settings: Settings, key: ec.EllipticCurvePrivateKey, sqlstate: str, code: str, status: int
) -> None:
    transport, _ = transport_for(key, error=sqlstate)
    async with app_client(create_app(settings, transport=transport)) as client:
        r = await client.patch(
            f"/api/v1/admin/users/{TARGET}",
            headers={"Authorization": f"Bearer {token_for(key)}"},
            json={"expected_role": "HOC_VIEN", "expected_status": "HOAT_DONG", "role": "ADMIN"},
        )
        assert r.status_code == status and r.json()["error"]["code"] == code
        assert "private upstream sentinel" not in r.text


@pytest.mark.parametrize(
    "sqlstate,code",
    [("23505", "DUPLICATE_CATEGORY"), ("23503", "CATEGORY_IN_USE"), ("23001", "CATEGORY_IN_USE")],
)
async def test_category_constraint_errors(
    settings: Settings, key: ec.EllipticCurvePrivateKey, sqlstate: str, code: str
) -> None:
    transport, _ = transport_for(key, error=sqlstate)
    async with app_client(create_app(settings, transport=transport)) as client:
        r = await client.delete(
            "/api/v1/admin/fields/1", headers={"Authorization": f"Bearer {token_for(key)}"}
        )
        assert r.status_code == 409 and r.json()["error"]["code"] == code


async def test_validation_and_anonymous_access(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, _ = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        for method, path in OPERATIONS:
            assert (
                await client.request(method, "/api/v1/admin" + path, json={})
            ).status_code == 401
        for query in [
            {"page": 0},
            {"page_size": 101},
            {"role": "OWNER"},
            {"status": "ACTIVE"},
            {"search": "x" * 201},
        ]:
            assert (
                await client.get("/api/v1/admin/users", params=query, headers=headers)
            ).status_code == 422
        for value in [
            {"name": "  "},
            {"name": "Valid", "id": 123},
            {"name": "Valid", "description": "not a tag field"},
        ]:
            assert (
                await client.post("/api/v1/admin/tags", json=value, headers=headers)
            ).status_code == 422
        for value in [
            {"role": "ADMIN"},
            {"expected_role": "HOC_VIEN", "expected_status": "HOAT_DONG"},
        ]:
            assert (
                await client.patch(f"/api/v1/admin/users/{TARGET}", json=value, headers=headers)
            ).status_code == 422


async def test_malformed_admin_data_fails_closed(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, _ = transport_for(key, malformed=True)
    async with app_client(create_app(settings, transport=transport)) as client:
        r = await client.get(
            "/api/v1/admin/users", headers={"Authorization": f"Bearer {token_for(key)}"}
        )
        assert r.status_code == 503 and "malformed" not in r.text


@pytest.mark.parametrize("kind", ["fields", "tags"])
async def test_category_page_beyond_last_row_returns_empty_page(
    settings: Settings, key: ec.EllipticCurvePrivateKey, kind: str
) -> None:
    base, _ = transport_for(key)

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path in {"/rest/v1/linh_vuc", "/rest/v1/the"}:
            return httpx.Response(416, json={"code": "PGRST103"}, headers={"Content-Range": "*/0"})
        return base.handler(request)

    async with app_client(create_app(settings, transport=httpx.MockTransport(respond))) as client:
        response = await client.get(
            f"/api/v1/admin/{kind}?page=2&page_size=10",
            headers={"Authorization": f"Bearer {token_for(key)}"},
        )
        assert response.status_code == 200
        assert response.json() == {"items": [], "total": 0, "page": 2, "page_size": 10}
