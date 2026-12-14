from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app.api.auth_dependencies import CurrentUser, current_user, require_roles
from app.integrations.auth import SupabaseAuthGateway
from app.schemas.auth import Profile, ProfileUpdate, WorkspaceAccess

router = APIRouter(tags=["authentication"])


@router.get("/me", response_model=Profile)
async def me(response: Response, user: Annotated[CurrentUser, Depends(current_user)]) -> Profile:
    response.headers["Cache-Control"] = "no-store"
    return user.profile


@router.patch("/me", response_model=Profile)
async def update_me(
    request: Request,
    response: Response,
    update: ProfileUpdate,
    user: Annotated[CurrentUser, Depends(current_user)],
) -> Profile:
    response.headers["Cache-Control"] = "no-store"
    gateway: SupabaseAuthGateway = request.app.state.auth_gateway
    return await gateway.update_profile(user.token, user.profile.id, update)


@router.get("/auth/access/learning", response_model=WorkspaceAccess)
async def learning(
    user: Annotated[CurrentUser, Depends(require_roles("HOC_VIEN"))],
) -> WorkspaceAccess:
    return WorkspaceAccess(workspace="learning", role=user.profile.role)


@router.get("/auth/access/teaching", response_model=WorkspaceAccess)
async def teaching(
    user: Annotated[CurrentUser, Depends(require_roles("GIANG_VIEN"))],
) -> WorkspaceAccess:
    return WorkspaceAccess(workspace="teaching", role=user.profile.role)


@router.get("/auth/access/administration", response_model=WorkspaceAccess)
async def administration(
    user: Annotated[CurrentUser, Depends(require_roles("ADMIN"))],
) -> WorkspaceAccess:
    return WorkspaceAccess(workspace="administration", role=user.profile.role)
