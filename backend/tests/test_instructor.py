import json
from uuid import UUID

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.config import Settings
from app.factory import create_app
from tests.client import app_client
from tests.test_auth import SUBJECT, auth_transport, profile_for, token_for

pytestmark = pytest.mark.anyio
REVISION = "a" * 32
OPERATIONS = [
    ("GET", "/courses"),
    ("POST", "/courses"),
    ("GET", "/courses/1"),
    ("PATCH", "/courses/1"),
    ("PATCH", "/courses/1/status"),
    ("DELETE", "/courses/1"),
    ("GET", "/fields"),
    ("GET", "/tags"),
]


@pytest.fixture
def key() -> ec.EllipticCurvePrivateKey:
    return ec.generate_private_key(ec.SECP256R1())


def course_data() -> dict[str, object]:
    return {
        "id": 1,
        "giang_vien_id": SUBJECT,
        "linh_vuc_id": 2,
        "tieu_de": "Fixture course",
        "mo_ta": "Description",
        "cap_do": "CO_BAN",
        "anh_bia": None,
        "trang_thai": "NHAP",
        "ngay_tao": "2026-12-14T00:00:00Z",
        "linh_vuc": {"id": 2, "ten": "Fixture field"},
        "the": [{"id": 3, "ten": "Fixture tag"}],
    }


def transport_for(
    key: ec.EllipticCurvePrivateKey,
    role: str = "GIANG_VIEN",
    status: str = "HOAT_DONG",
    error: str | None = None,
    foreign: bool = False,
    range_error: bool = False,
) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    calls: list[httpx.Request] = []
    auth = auth_transport(key, profile_for(role, status), calls)

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/auth/") or request.url.path.endswith("/ho_so_cua_toi"):
            return auth.handler(request)
        calls.append(request)
        verified = next(call for call in calls if call.url.path == "/auth/v1/user")
        assert request.headers["authorization"] == verified.headers["authorization"]
        if error:
            return httpx.Response(400, json={"code": error, "message": "private upstream error"})
        data = course_data()
        if foreign:
            data["giang_vien_id"] = str(UUID(int=999))
        if request.url.path == "/rest/v1/khoa_hoc":
            assert request.url.params["giang_vien_id"] == f"eq.{SUBJECT}"
            rows = dict(data)
            rows["khoa_hoc_the"] = [{"the": tag} for tag in rows.pop("the")]
            return httpx.Response(200, json=[rows], headers={"Content-Range": "0-0/1"})
        if request.url.path in {"/rest/v1/linh_vuc", "/rest/v1/the"}:
            if range_error:
                return httpx.Response(
                    416, json={"code": "PGRST103"}, headers={"Content-Range": "*/0"}
                )
            return httpx.Response(
                200, json=[{"id": 2, "ten": "Fixture option"}], headers={"Content-Range": "0-0/1"}
            )
        if request.url.path.endswith("/xoa_khoa_hoc_nhap"):
            return httpx.Response(200, json=True)
        if request.url.path.endswith("/luu_khoa_hoc_giang_vien"):
            value = json.loads(request.content)
            data["tieu_de"] = value["p_tieu_de"]
            data["linh_vuc_id"] = value["p_linh_vuc_id"]
            assert "giang_vien_id" not in value
        if request.url.path.endswith("/doi_trang_thai_khoa_hoc"):
            data["trang_thai"] = json.loads(request.content)["p_trang_thai"]
        return httpx.Response(
            200,
            json={
                **data,
                "phien_ban": REVISION,
                "so_chuong": 0,
                "so_bai_hoc": 0,
                "co_the_xoa": True,
                "co_the_xuat_ban": False,
            },
        )

    return httpx.MockTransport(respond), calls


@pytest.mark.parametrize(
    "role,status", [("ADMIN", "HOAT_DONG"), ("HOC_VIEN", "HOAT_DONG"), ("GIANG_VIEN", "BI_KHOA")]
)
@pytest.mark.parametrize("method,path", OPERATIONS)
async def test_instructor_routes_deny_other_roles_and_locked_accounts(
    settings: Settings,
    key: ec.EllipticCurvePrivateKey,
    role: str,
    status: str,
    method: str,
    path: str,
) -> None:
    transport, calls = transport_for(key, role, status)
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.request(
            method,
            "/api/v1/instructor" + path,
            json={},
            headers={"Authorization": f"Bearer {token_for(key)}"},
        )
        assert response.status_code == 403
    assert all(
        r.url.path.startswith("/auth/") or r.url.path.endswith("/ho_so_cua_toi") for r in calls
    )


async def test_list_filters_owner_from_verified_subject_and_lookups(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        response = await client.get(
            "/api/v1/instructor/courses",
            headers=headers,
            params={
                "search": " C++ ",
                "status": "NHAP",
                "level": "CO_BAN",
                "field_id": 2,
                "page": 2,
                "page_size": 10,
                "owner_id": "untrusted-owner",
            },
        )
        assert response.status_code == 200 and response.json()["items"][0]["owner_id"] == SUBJECT
        assert response.headers["cache-control"] == "no-store"
        query = next(r.url.params for r in calls if r.url.path == "/rest/v1/khoa_hoc")
        assert query["giang_vien_id"] == f"eq.{SUBJECT}" and query["offset"] == "10"
        assert query["tieu_de"] == r"imatch.C\+\+" and query["trang_thai"] == "eq.NHAP"
        assert "embedding" not in query["select"]
        for kind in ["fields", "tags"]:
            result = await client.get(
                f"/api/v1/instructor/{kind}", headers=headers, params={"search": "Option"}
            )
            assert (
                result.status_code == 200 and result.json()["items"][0]["name"] == "Fixture option"
            )


async def test_create_edit_hide_detail_delete_use_transaction_rpcs(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        value = {
            "title": " New course ",
            "description": "Description",
            "field_id": 2,
            "level": "TRUNG_CAP",
            "tag_ids": [3, 4],
            "cover_url": "https://images.example.org/cover.jpg",
        }
        response = await client.post("/api/v1/instructor/courses", headers=headers, json=value)
        assert response.status_code == 201 and response.json()["title"] == "New course"
        assert (
            await client.patch(
                "/api/v1/instructor/courses/1",
                headers=headers,
                json={**value, "revision": REVISION},
            )
        ).status_code == 200
        assert (
            await client.get("/api/v1/instructor/courses/1", headers=headers)
        ).status_code == 200
        response = await client.patch(
            "/api/v1/instructor/courses/1/status",
            headers=headers,
            json={"revision": REVISION, "status": "AN"},
        )
        assert response.status_code == 200 and response.json()["status"] == "AN"
        assert (
            await client.request(
                "DELETE",
                "/api/v1/instructor/courses/1",
                headers=headers,
                json={"revision": REVISION},
            )
        ).json() == {"deleted": True}
        writes = [r for r in calls if r.url.path.endswith("/luu_khoa_hoc_giang_vien")]
        assert json.loads(writes[0].content)["p_id"] is None
        assert json.loads(writes[1].content)["p_phien_ban"] == REVISION
        assert json.loads(writes[0].content)["p_the_ids"] == [3, 4]


@pytest.mark.parametrize(
    "code,status,safe_code",
    [
        ("P4504", 404, "COURSE_NOT_FOUND"),
        ("P4509", 409, "STALE_COURSE"),
        ("P4510", 409, "COURSE_NOT_DELETABLE"),
        ("P4511", 409, "COURSE_CANNOT_DRAFT"),
        ("P4512", 409, "COURSE_CONTENT_REQUIRED"),
        ("P4513", 409, "COURSE_CATEGORY_UNAVAILABLE"),
        ("P4522", 422, "INVALID_COURSE"),
        ("23503", 409, "COURSE_DEPENDENCIES"),
        ("PGRST202", 503, "COURSE_MIGRATION_REQUIRED"),
    ],
)
async def test_safe_course_errors(
    settings: Settings, key: ec.EllipticCurvePrivateKey, code: str, status: int, safe_code: str
) -> None:
    transport, _ = transport_for(key, error=code)
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.get(
            "/api/v1/instructor/courses/1", headers={"Authorization": f"Bearer {token_for(key)}"}
        )
        assert response.status_code == status and response.json()["error"]["code"] == safe_code
        assert "private upstream" not in response.text


@pytest.mark.parametrize(
    "cover",
    [
        "http://images.example.org/x",
        "https://127.0.0.1/x",
        "https://localhost/x",
        "https://a.local/x",
        "https://user:pass@images.example.org/x",
        "https://images.example.org/x?token=secret",
        "https://images.example.org/x#fragment",
        "https://images.example.org:443/x",
    ],
)
async def test_unsafe_cover_rejected(
    settings: Settings, key: ec.EllipticCurvePrivateKey, cover: str
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.post(
            "/api/v1/instructor/courses",
            headers={"Authorization": f"Bearer {token_for(key)}"},
            json={"title": "Course", "field_id": 2, "cover_url": cover},
        )
        assert (
            response.status_code == 422
            and "pass@" not in response.text
            and "secret" not in response.text
        )
    assert not any(r.url.path.endswith("/luu_khoa_hoc_giang_vien") for r in calls)


async def test_validation_and_anonymous_requests(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, _ = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        for method, path in OPERATIONS:
            assert (
                await client.request(method, "/api/v1/instructor" + path, json={})
            ).status_code == 401
        for extra in [
            {"owner_id": str(UUID(int=1))},
            {"giang_vien_id": str(UUID(int=1))},
            {"embedding": [1]},
            {"status": "DA_XUAT_BAN"},
            {"tag_ids": [1, 1]},
            {"field_id": 0},
            {"title": "   "},
        ]:
            assert (
                await client.post(
                    "/api/v1/instructor/courses",
                    headers=headers,
                    json={"title": "Course", "field_id": 2, **extra},
                )
            ).status_code == 422
        for query in [
            {"status": "PUBLISHED"},
            {"level": "EXPERT"},
            {"page": 0},
            {"page_size": 101},
        ]:
            assert (
                await client.get("/api/v1/instructor/courses", headers=headers, params=query)
            ).status_code == 422


async def test_foreign_upstream_owner_never_leaks_course(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, _ = transport_for(key, foreign=True)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        response = await client.get("/api/v1/instructor/courses/1", headers=headers)
        assert response.status_code == 404 and "Fixture course" not in response.text
        response = await client.get("/api/v1/instructor/courses", headers=headers)
        assert response.status_code == 503 and "Fixture course" not in response.text


async def test_lookup_out_of_range_is_empty(
    settings: Settings, key: ec.EllipticCurvePrivateKey
) -> None:
    transport, _ = transport_for(key, range_error=True)
    async with app_client(create_app(settings, transport=transport)) as client:
        response = await client.get(
            "/api/v1/instructor/fields?page=2",
            headers={"Authorization": f"Bearer {token_for(key)}"},
        )
        assert (
            response.status_code == 200
            and response.json()["total"] == 0
            and response.json()["items"] == []
        )
