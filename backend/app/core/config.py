from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import AnyHttpUrl, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="forbid",
        hide_input_in_errors=True,
    )

    app_env: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    supabase_project_ref: str = Field(pattern=r"^[a-z]{20}$")
    supabase_url: AnyHttpUrl
    supabase_publishable_key: SecretStr
    supabase_timeout_seconds: float = Field(default=3, ge=0.1, le=10)

    @field_validator("cors_origins")
    @classmethod
    def validate_origins(cls, origins: list[str]) -> list[str]:
        result = []
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.hostname
                or parsed.username
                or parsed.password
                or parsed.path not in {"", "/"}
                or parsed.query
                or parsed.fragment
                or "*" in origin
            ):
                raise ValueError("CORS requires explicit HTTP(S) origins without paths")
            normalized = origin.rstrip("/")
            if normalized not in result:
                result.append(normalized)
        return result

    @field_validator("supabase_publishable_key")
    @classmethod
    def validate_publishable_key(cls, key: SecretStr) -> SecretStr:
        import re

        if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key.get_secret_value()):
            raise ValueError("A modern Supabase publishable key is required; secret keys forbidden")
        return key

    @model_validator(mode="after")
    def validate_target(self) -> "Settings":
        url = self.supabase_url
        if (
            url.scheme != "https"
            or url.host != f"{self.supabase_project_ref}.supabase.co"
            or url.username
            or url.password
            or url.port != 443
            or url.path not in {"", "/"}
            or url.query
            or url.fragment
        ):
            raise ValueError("Supabase URL must match the configured HTTPS project reference")
        return self
