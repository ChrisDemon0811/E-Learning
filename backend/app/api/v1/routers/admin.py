from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, Request

from app.api.auth_dependencies import CurrentUser, require_roles
from app.repositories.admin import AdminRepository
from app.schemas.admin import (
    AccountStatus,
    Category,
    CategoryInput,
    Deleted,
    Page,
    RoleOption,
    TagInput,
    UserAccessUpdate,
    UserDetail,
    UserStatistics,
    UserSummary,
)
from app.schemas.auth import Role

router = APIRouter(prefix="/admin", tags=["administration"])


def repository(
    request: Request, user: Annotated[CurrentUser, Depends(require_roles("ADMIN"))]
) -> AdminRepository:
    return AdminRepository(request.app.state.auth_gateway.client, user.token)


Repo = Annotated[AdminRepository, Depends(repository)]
Search = Annotated[str, Query(max_length=200)]
PageNumber = Annotated[int, Query(ge=1, le=1000000)]
PageSize = Annotated[int, Query(ge=1, le=100)]
CategoryID = Annotated[int, Path(gt=0)]


@router.get("/users", response_model=Page[UserSummary])
async def users(
    repo: Repo,
    search: Search = "",
    role: Role | None = None,
    status: AccountStatus | None = None,
    page: PageNumber = 1,
    page_size: PageSize = 20,
) -> Page[UserSummary]:
    return await repo.users(search.strip(), role, status, page, page_size)


@router.get("/users/statistics", response_model=UserStatistics)
async def statistics(repo: Repo) -> UserStatistics:
    return await repo.statistics()


@router.get("/roles", response_model=list[RoleOption])
async def roles(repo: Repo) -> list[RoleOption]:
    return await repo.roles()


@router.get("/users/{user_id}", response_model=UserDetail)
async def detail(user_id: UUID, repo: Repo) -> UserDetail:
    return await repo.detail(user_id)


@router.patch("/users/{user_id}", response_model=UserDetail)
async def update_user(user_id: UUID, update: UserAccessUpdate, repo: Repo) -> UserDetail:
    return await repo.update_user(user_id, update)


@router.get("/fields", response_model=Page[Category])
async def fields(
    repo: Repo, search: Search = "", page: PageNumber = 1, page_size: PageSize = 20
) -> Page[Category]:
    return await repo.categories("fields", search.strip(), page, page_size)


@router.post("/fields", response_model=Category, status_code=201)
async def create_field(value: CategoryInput, repo: Repo) -> Category:
    return await repo.save_category("fields", value, None)


@router.patch("/fields/{category_id}", response_model=Category)
async def edit_field(category_id: CategoryID, value: CategoryInput, repo: Repo) -> Category:
    return await repo.save_category("fields", value, category_id)


@router.delete("/fields/{category_id}", response_model=Deleted)
async def delete_field(category_id: CategoryID, repo: Repo) -> Deleted:
    await repo.delete_category("fields", category_id)
    return Deleted()


@router.get("/tags", response_model=Page[Category])
async def tags(
    repo: Repo, search: Search = "", page: PageNumber = 1, page_size: PageSize = 20
) -> Page[Category]:
    return await repo.categories("tags", search.strip(), page, page_size)


@router.post("/tags", response_model=Category, status_code=201)
async def create_tag(value: TagInput, repo: Repo) -> Category:
    return await repo.save_category("tags", value, None)


@router.patch("/tags/{category_id}", response_model=Category)
async def edit_tag(category_id: CategoryID, value: TagInput, repo: Repo) -> Category:
    return await repo.save_category("tags", value, category_id)


@router.delete("/tags/{category_id}", response_model=Deleted)
async def delete_tag(category_id: CategoryID, repo: Repo) -> Deleted:
    await repo.delete_category("tags", category_id)
    return Deleted()
