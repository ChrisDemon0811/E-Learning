import pytest
from pydantic import SecretStr, ValidationError

from app.core.config import Settings


def build_settings(**changes: object) -> Settings:
    values: dict[str, object] = {
        "supabase_project_ref": "derkuplzvtyulpobwyew",
        "supabase_url": "https://derkuplzvtyulpobwyew.supabase.co",
        "supabase_publishable_key": "sb_publishable_test_only",
        **changes,
    }
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize(
    "url",
    [
        "http://derkuplzvtyulpobwyew.supabase.co",
        "https://another-project.supabase.co",
        "https://derkuplzvtyulpobwyew.supabase.co/secret",
        "https://derkuplzvtyulpobwyew.supabase.co?key=private",
        "https://user:password@derkuplzvtyulpobwyew.supabase.co",
    ],
)
def test_wrong_target_is_rejected(url: str) -> None:
    with pytest.raises(ValidationError):
        build_settings(supabase_url=url)


@pytest.mark.parametrize(
    "origin", ["*", "https://*.example.com", "not-a-url", "https://ui.test/path"]
)
def test_cors_wildcard_or_invalid_origin_is_rejected(origin: str) -> None:
    with pytest.raises(ValidationError):
        build_settings(cors_origins=[origin])


@pytest.mark.parametrize("timeout", [0, -1, 11])
def test_timeout_is_bounded(timeout: float) -> None:
    with pytest.raises(ValidationError):
        build_settings(supabase_timeout_seconds=timeout)


def test_secret_key_is_rejected_without_leaking_value() -> None:
    secret = "sb_secret_do_not_print_this"
    with pytest.raises(ValidationError) as exc:
        build_settings(supabase_publishable_key=SecretStr(secret))
    assert secret not in str(exc.value)


def test_unknown_setting_is_rejected() -> None:
    with pytest.raises(ValidationError):
        build_settings(supabase_service_role_key="do-not-accept")


def test_environment_overrides_dotenv(tmp_path: object, monkeypatch: pytest.MonkeyPatch) -> None:
    # Use a real temporary dotenv file; never read project secrets in isolated tests.
    from pathlib import Path

    assert isinstance(tmp_path, Path)
    env_file = tmp_path / ".env"
    env_file.write_text(
        "SUPABASE_PROJECT_REF=derkuplzvtyulpobwyew\n"
        "SUPABASE_URL=https://derkuplzvtyulpobwyew.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_test_only\nLOG_LEVEL=INFO\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("LOG_LEVEL", "ERROR")
    assert Settings(_env_file=env_file).log_level == "ERROR"
