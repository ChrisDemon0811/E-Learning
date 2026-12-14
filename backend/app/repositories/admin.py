from typing import TypeVar
from uuid import UUID

import httpx
from pydantic import BaseModel, TypeAdapter, ValidationError

from app.core.errors import AccessDenied, AdminOperationError, DependencyUnavailable
from app.schemas.admin import (
    AccountStatus,
    Category,
    CategoryInput,
    CategoryKind,
    Page,
    RoleOption,
    TagInput,
    UserAccessUpdate,
    UserDetail,
    UserStatistics,
    UserSummary,
)
from app.schemas.auth import Role

T = TypeVar("T", bound=BaseModel)


class AdminRepository:
    """Narrow admin operations using the verified caller JWT, never a service key."""

    def __init__(self, client: httpx.AsyncClient, token: str) -> None:
        self.client = client
        self.token = token

    async def request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        payload: dict[str, object] | None = None,
        user_change: bool = False,
    ) -> httpx.Response:
        try:
            response = await self.client.request(
                method,
                f"rest/v1/{path}",
                params=params,
                json=payload,
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "Prefer": "return=representation,count=exact",
                },
            )
        except httpx.HTTPError:
            raise DependencyUnavailable from None
        if response.status_code in {200, 201, 204}:
            return response
        try:
            data = response.json()
            value = data.get("code") if isinstance(data, dict) else None
            code = value if isinstance(value, str) else None
        except ValueError:
            code = None
        mapped = {
            "P4404": "USER_NOT_FOUND",
            "P4409": "STALE_USER",
            "P4410": "LAST_ACTIVE_ADMIN",
            "P4411": "SELF_ACCESS_CHANGE",
            "P4422": "INVALID_OPERATION",
            "23505": "DUPLICATE_CATEGORY",
            "23503": "CATEGORY_IN_USE",
            "23001": "CATEGORY_IN_USE",
            "23514": "INVALID_OPERATION",
            "PGRST202": "MIGRATION_REQUIRED",
        }
        if (
            response.status_code == 416
            and method == "GET"
            and path in {"linh_vuc", "the"}
            and code == "PGRST103"
        ):
            return response
        if code == "42501" or response.status_code == 403:
            raise AccessDenied("FORBIDDEN", 403)
        if response.status_code == 401:
            raise AccessDenied
        if user_change and code == "P0001":
            raise AdminOperationError("ROLE_IN_USE")
        if code in mapped:
            raise AdminOperationError(mapped[code])
        raise DependencyUnavailable

    @staticmethod
    def parse(response: httpx.Response, model: type[T]) -> T:
        try:
            return model.model_validate(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None

    async def users(
        self,
        search: str,
        role: Role | None,
        status: AccountStatus | None,
        page: int,
        page_size: int,
    ) -> Page[UserSummary]:
        response = await self.request(
            "POST",
            "rpc/quan_tri_danh_sach_nguoi_dung",
            payload={
                "p_tim_kiem": search,
                "p_vai_tro": role,
                "p_trang_thai": status,
                "p_trang": page,
                "p_kich_thuoc": page_size,
            },
        )
        return self.parse(response, Page[UserSummary])

    async def detail(self, user_id: UUID) -> UserDetail:
        return self.parse(
            await self.request(
                "POST", "rpc/quan_tri_chi_tiet_nguoi_dung", payload={"p_id": str(user_id)}
            ),
            UserDetail,
        )

    async def statistics(self) -> UserStatistics:
        return self.parse(
            await self.request("POST", "rpc/quan_tri_thong_ke_nguoi_dung", payload={}),
            UserStatistics,
        )

    async def update_user(self, user_id: UUID, update: UserAccessUpdate) -> UserDetail:
        return self.parse(
            await self.request(
                "POST",
                "rpc/quan_tri_cap_nhat_nguoi_dung",
                payload={
                    "p_id": str(user_id),
                    "p_vai_tro_cu": update.expected_role,
                    "p_trang_thai_cu": update.expected_status,
                    "p_vai_tro": update.role,
                    "p_trang_thai": update.account_status,
                },
                user_change=True,
            ),
            UserDetail,
        )

    async def roles(self) -> list[RoleOption]:
        response = await self.request(
            "GET", "vai_tro", params={"select": "id,ma_vai_tro,ten_vai_tro", "order": "id"}
        )
        try:
            return TypeAdapter(list[RoleOption]).validate_python(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None

    @staticmethod
    def table(kind: CategoryKind) -> str:
        return {"fields": "linh_vuc", "tags": "the"}[kind]

    async def categories(
        self, kind: CategoryKind, search: str, page: int, page_size: int
    ) -> Page[Category]:
        params = {
            "select": "id,ten,mo_ta" if kind == "fields" else "id,ten",
            "order": "id.desc",
            "limit": str(page_size),
            "offset": str((page - 1) * page_size),
        }
        if search:
            escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params["ten"] = f"ilike.%{escaped}%"
        response = await self.request("GET", self.table(kind), params=params)
        try:
            total = int(response.headers["content-range"].rsplit("/", 1)[1])
            return Page[Category](
                items=[]
                if response.status_code == 416
                else TypeAdapter(list[Category]).validate_python(response.json()),
                total=total,
                page=page,
                page_size=page_size,
            )
        except (KeyError, ValueError, ValidationError):
            raise DependencyUnavailable from None

    async def save_category(
        self, kind: CategoryKind, value: CategoryInput | TagInput, category_id: int | None
    ) -> Category:
        payload: dict[str, object] = {"ten": value.name}
        if isinstance(value, CategoryInput):
            payload["mo_ta"] = value.description
        response = await self.request(
            "POST" if category_id is None else "PATCH",
            self.table(kind),
            params={"id": f"eq.{category_id}"} if category_id is not None else None,
            payload=payload,
        )
        try:
            rows = TypeAdapter(list[Category]).validate_python(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None
        if not rows:
            raise AdminOperationError("CATEGORY_NOT_FOUND")
        return rows[0]

    async def delete_category(self, kind: CategoryKind, category_id: int) -> None:
        response = await self.request(
            "DELETE", self.table(kind), params={"id": f"eq.{category_id}"}
        )
        try:
            rows = TypeAdapter(list[Category]).validate_python(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None
        if not rows:
            raise AdminOperationError("CATEGORY_NOT_FOUND")
