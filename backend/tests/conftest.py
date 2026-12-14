import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,
        app_env="test",
        log_level="INFO",
        supabase_project_ref="derkuplzvtyulpobwyew",
        supabase_url="https://derkuplzvtyulpobwyew.supabase.co",
        supabase_publishable_key=SecretStr("sb_publishable_unit_test_only"),
        cors_origins=["http://localhost:5173"],
        supabase_timeout_seconds=1,
    )


@pytest.fixture
def healthy_transport() -> httpx.MockTransport:
    return httpx.MockTransport(lambda request: httpx.Response(200, json=[]))
