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
BASE = "/api/v1/instructor/courses/1/curriculum"
COMMANDS = [
    {"op": "chapter_save", "title": "Chapter"},
    {"op": "chapter_delete", "id": 1},
    {"op": "chapter_order", "ordered_ids": [2, 1]},
    {"op": "topic_save", "chapter_id": 1, "name": "Topic", "description": "Description"},
    {"op": "topic_delete", "id": 1},
    {"op": "prerequisites", "id": 1, "prerequisite_ids": [2]},
    {
        "op": "lesson_save",
        "chapter_id": 1,
        "topic_id": 1,
        "title": "Text",
        "kind": "VAN_BAN",
        "content": "Plain text",
        "duration_minutes": 300,
    },
    {"op": "lesson_delete", "id": 1},
    {"op": "lesson_order", "chapter_id": 1, "ordered_ids": [2, 1]},
]


def tree_data() -> dict[str, object]:
    return {
        "course_id": 1,
        "owner_id": SUBJECT,
        "title": "Fixture course",
        "revision": REVISION,
        "chapters": [
            {
                "id": 1,
                "title": "Chapter",
                "position": 1,
                "topics": [
                    {
                        "id": 1,
                        "chapter_id": 1,
                        "name": "Topic",
                        "description": None,
                        "prerequisite_ids": [],
                    }
                ],
                "lessons": [
                    {
                        "id": 1,
                        "chapter_id": 1,
                        "topic_id": 1,
                        "title": "Text",
                        "kind": "VAN_BAN",
                        "content": "Text",
                        "url": None,
                        "duration_minutes": 300,
                        "position": 1,
                    }
                ],
            }
        ],
    }


def transport_for(
    key: ec.EllipticCurvePrivateKey,
    role: str = "GIANG_VIEN",
    status: str = "HOAT_DONG",
    error: str | None = None,
    foreign: bool = False,
    malformed: bool = False,
) -> tuple[httpx.MockTransport, list[httpx.Request]]:
    calls: list[httpx.Request] = []
    auth = auth_transport(key, profile_for(role, status), calls)

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path.startswith("/auth/") or request.url.path.endswith("/ho_so_cua_toi"):
            return auth.handler(request)
        calls.append(request)
        assert request.headers["authorization"].startswith("Bearer ")
        if error:
            return httpx.Response(400, json={"code": error, "message": "PRIVATE SQL"})
        value = tree_data()
        if foreign:
            value["owner_id"] = str(UUID(int=999))
        if malformed:
            value["chapters"] = [
                {
                    "id": 1,
                    "title": "Wrong",
                    "position": 1,
                    "lessons": [],
                    "topics": [
                        {
                            "id": 1,
                            "chapter_id": 9,
                            "name": "Wrong",
                            "description": None,
                            "prerequisite_ids": [],
                        }
                    ],
                }
            ]
        return httpx.Response(200, json=value)

    return httpx.MockTransport(respond), calls


@pytest.fixture
def key() -> ec.EllipticCurvePrivateKey:
    return ec.generate_private_key(ec.SECP256R1())


@pytest.mark.parametrize(
    "role,status", [("ADMIN", "HOAT_DONG"), ("HOC_VIEN", "HOAT_DONG"), ("GIANG_VIEN", "BI_KHOA")]
)
@pytest.mark.parametrize("method,path", [("GET", ""), ("POST", "/commands")])
async def test_roles_denied(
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
            method, BASE + path, json={}, headers={"Authorization": f"Bearer {token_for(key)}"}
        )
        assert response.status_code == 403
    assert not any("noi_dung_khoa_hoc" in r.url.path for r in calls)


@pytest.mark.parametrize("command", COMMANDS)
async def test_commands_use_atomic_rpc(
    settings: Settings, key: ec.EllipticCurvePrivateKey, command: dict[str, object]
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        headers = {"Authorization": f"Bearer {token_for(key)}"}
        assert (await client.get(BASE, headers=headers)).status_code == 200
        result = await client.post(
            BASE + "/commands", json={"revision": REVISION, "command": command}, headers=headers
        )
        assert result.status_code == 200 and result.headers["cache-control"] == "no-store"
    writes = [r for r in calls if r.url.path.endswith("/sua_noi_dung_khoa_hoc")]
    assert len(writes) == 1
    value = json.loads(writes[0].content)
    assert value["p_khoa_hoc_id"] == 1 and value["p_phien_ban"] == REVISION
    assert value["p_lenh"]["op"] == command["op"] and "owner_id" not in value
    assert writes[0].headers["authorization"] == headers["Authorization"]


@pytest.mark.parametrize(
    "code,status,expected",
    [
        ("P4604", 404, "CURRICULUM_NOT_FOUND"),
        ("P4606", 409, "PREREQUISITE_CYCLE"),
        ("P4607", 409, "CURRICULUM_SCOPE"),
        ("P4608", 409, "LESSON_HISTORY"),
        ("P4609", 409, "STALE_CURRICULUM"),
        ("P4622", 422, "INVALID_CURRICULUM"),
        ("23001", 409, "CURRICULUM_IN_USE"),
        ("23503", 409, "CURRICULUM_IN_USE"),
        ("23505", 409, "DUPLICATE_TOPIC"),
        ("PGRST202", 503, "CURRICULUM_MIGRATION_REQUIRED"),
        ("P4512", 409, "COURSE_CONTENT_REQUIRED"),
    ],
)
async def test_safe_errors(
    settings: Settings, key: ec.EllipticCurvePrivateKey, code: str, status: int, expected: str
) -> None:
    transport, _ = transport_for(key, error=code)
    async with app_client(create_app(settings, transport=transport)) as client:
        result = await client.post(
            BASE + "/commands",
            json={"revision": REVISION, "command": COMMANDS[0]},
            headers={"Authorization": f"Bearer {token_for(key)}"},
        )
        assert result.status_code == status and result.json()["error"]["code"] == expected
        assert "PRIVATE" not in result.text


@pytest.mark.parametrize(
    "command",
    [
        {"op": "chapter_save", "title": "  "},
        {"op": "chapter_order", "ordered_ids": [1, 1]},
        {"op": "chapter_delete", "id": 0},
        {"op": "prerequisites", "id": 1, "prerequisite_ids": [1]},
        {"op": "topic_save", "chapter_id": 1, "name": "Topic", "bkt_p_l0": 1},
        {"op": "chapter_save", "title": "Title", "owner_id": SUBJECT},
        {
            "op": "lesson_save",
            "chapter_id": 1,
            "title": "Bad",
            "kind": "VIDEO",
            "url": "javascript:alert(1)",
        },
        {"op": "lesson_save", "chapter_id": 1, "title": "Bad", "kind": "VAN_BAN", "content": ""},
        {
            "op": "lesson_save",
            "chapter_id": 1,
            "title": "Bad",
            "kind": "VIDEO",
            "content": "Text",
            "url": "https://media.example.org/video.mp4",
        },
        {
            "op": "lesson_save",
            "chapter_id": 1,
            "title": "Bad",
            "kind": "VAN_BAN",
            "content": "Text",
            "duration_minutes": 0,
        },
    ],
)
async def test_validation(
    settings: Settings, key: ec.EllipticCurvePrivateKey, command: dict[str, object]
) -> None:
    transport, calls = transport_for(key)
    async with app_client(create_app(settings, transport=transport)) as client:
        result = await client.post(
            BASE + "/commands",
            json={"revision": REVISION, "command": command},
            headers={"Authorization": f"Bearer {token_for(key)}"},
        )
        assert result.status_code == 422
    assert not any(r.url.path.endswith("/sua_noi_dung_khoa_hoc") for r in calls)


@pytest.mark.parametrize("foreign,malformed,status", [(True, False, 404), (False, True, 503)])
async def test_upstream_relationship_guards(
    settings: Settings, key: ec.EllipticCurvePrivateKey, foreign: bool, malformed: bool, status: int
) -> None:
    transport, _ = transport_for(key, foreign=foreign, malformed=malformed)
    async with app_client(create_app(settings, transport=transport)) as client:
        result = await client.get(BASE, headers={"Authorization": f"Bearer {token_for(key)}"})
        assert result.status_code == status and "Fixture course" not in result.text


async def test_anonymous(settings: Settings) -> None:
    async with app_client(create_app(settings)) as client:
        assert (await client.get(BASE)).status_code == 401
        assert (await client.post(BASE + "/commands", json={})).status_code == 401
