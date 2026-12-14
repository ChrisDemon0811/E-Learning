import asyncio
import logging
import time
from typing import Any
from uuid import UUID

import httpx
import jwt
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import AccessDenied, DependencyUnavailable
from app.schemas.auth import Profile, ProfileUpdate

logger = logging.getLogger("app.auth")


class SupabaseAuthGateway:
    """JWKS verification + online Auth verification + user-JWT PostgREST access.

    No service key, password handling or role claims from user_metadata.
    """

    def __init__(
        self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        self.issuer = f"{str(settings.supabase_url).rstrip('/')}/auth/v1"
        self.client = httpx.AsyncClient(
            base_url=f"{str(settings.supabase_url).rstrip('/')}/",
            headers={"apikey": settings.supabase_publishable_key.get_secret_value()},
            timeout=settings.supabase_timeout_seconds,
            follow_redirects=False,
            transport=transport,
        )
        self._keys: list[dict[str, Any]] = []
        self._loaded_at = 0.0
        self._lock = asyncio.Lock()

    async def _request(
        self,
        method: str,
        path: str,
        token: str | None = None,
        payload: dict[str, object] | None = None,
    ) -> httpx.Response:
        try:
            response = await self.client.request(
                method,
                path,
                headers={"Authorization": f"Bearer {token}"} if token else {},
                json=payload,
            )
        except httpx.HTTPError as exc:
            logger.warning(
                "auth_dependency_failed",
                extra={
                    "exception_type": type(exc).__name__,
                    "reason": "auth" if path.startswith("auth/") else "profile",
                },
            )
            raise DependencyUnavailable from None
        if response.status_code in {401, 403}:
            if token:
                raise AccessDenied
            raise DependencyUnavailable
        if response.status_code not in {200, 204}:
            raise DependencyUnavailable
        return response

    async def verify(self, token: str) -> UUID:
        try:
            header = jwt.get_unverified_header(token)
            algorithm, kid = header.get("alg"), header.get("kid")
            if algorithm not in {"ES256", "RS256"} or not isinstance(kid, str) or not kid:
                raise AccessDenied
            async with self._lock:
                age = time.monotonic() - self._loaded_at
                unknown = not any(k.get("kid") == kid for k in self._keys)
                if not self._keys or age > 300 or (unknown and age > 10):
                    response = await self._request("GET", "auth/v1/.well-known/jwks.json")
                    try:
                        data = response.json()
                        keys = data.get("keys") if isinstance(data, dict) else None
                    except ValueError:
                        raise DependencyUnavailable from None
                    if not isinstance(keys, list) or not all(isinstance(k, dict) for k in keys):
                        raise DependencyUnavailable
                    self._keys = keys
                    self._loaded_at = time.monotonic()
                key = next((k for k in self._keys if k.get("kid") == kid), None)
            if key is None or key.get("alg") != algorithm:
                raise AccessDenied
            jwk = jwt.PyJWK.from_dict(key, algorithm=algorithm)
            claims = jwt.decode(
                token,
                jwk.key,
                algorithms=[algorithm],
                issuer=self.issuer,
                audience="authenticated",
                options={"require": ["exp", "iat", "iss", "aud", "sub"]},
            )
            subject = UUID(claims["sub"])
            if claims.get("role") != "authenticated" or claims.get("is_anonymous") is True:
                raise AccessDenied
        except (jwt.PyJWTError, ValueError, TypeError, KeyError):
            raise AccessDenied from None
        # Auth verifies the user still exists, beyond a cached signed token.
        response = await self._request("GET", "auth/v1/user", token)
        try:
            user = response.json()
        except ValueError:
            raise DependencyUnavailable from None
        if not isinstance(user, dict):
            raise DependencyUnavailable
        if user.get("id") != str(subject) or user.get("is_anonymous") is True:
            raise AccessDenied
        return subject

    async def profile(self, token: str, subject: UUID) -> Profile:
        response = await self._request("POST", "rest/v1/rpc/ho_so_cua_toi", token, {})
        try:
            data = response.json()
            if data is None:
                raise AccessDenied("PROFILE_UNAVAILABLE", 403)
            profile = Profile.model_validate(data)
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None
        if profile.id != subject:
            raise AccessDenied
        if profile.account_status != "HOAT_DONG":
            raise AccessDenied("ACCOUNT_LOCKED", 403)
        return profile

    async def update_profile(self, token: str, subject: UUID, update: ProfileUpdate) -> Profile:
        await self._request(
            "PATCH",
            f"rest/v1/nguoi_dung?id=eq.{subject}",
            token,
            {
                "ho_ten": update.full_name,
                "trinh_do": update.level,
                "muc_tieu_hoc_tap": update.learning_goal,
                "gioi_thieu": update.biography,
            },
        )
        return await self.profile(token, subject)

    async def close(self) -> None:
        await self.client.aclose()
