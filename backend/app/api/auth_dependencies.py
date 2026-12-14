from collections.abc import Callable, Coroutine
from dataclasses import dataclass, field
from typing import Annotated, Any

from fastapi import Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.errors import AccessDenied
from app.integrations.auth import SupabaseAuthGateway
from app.schemas.auth import Profile, Role

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    profile: Profile
    token: str = field(repr=False)


async def current_user(
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> CurrentUser:
    if credentials is None or len(credentials.credentials) > 16384:
        raise AccessDenied
    gateway: SupabaseAuthGateway = request.app.state.auth_gateway
    subject = await gateway.verify(credentials.credentials)
    profile = await gateway.profile(credentials.credentials, subject)
    response.headers["Cache-Control"] = "no-store"
    return CurrentUser(profile=profile, token=credentials.credentials)


def require_roles(*roles: Role) -> Callable[..., Coroutine[Any, Any, CurrentUser]]:
    async def dependency(user: Annotated[CurrentUser, Depends(current_user)]) -> CurrentUser:
        if user.profile.role not in roles:
            raise AccessDenied("FORBIDDEN", 403)
        return user

    return dependency
