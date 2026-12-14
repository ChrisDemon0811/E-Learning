from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import ConfigDict, Field, model_validator

from app.schemas.auth import Profile, Role
from app.schemas.common import Contract

AccountStatus = Literal["HOAT_DONG", "BI_KHOA"]
CategoryKind = Literal["fields", "tags"]


class Page[T](Contract):
    items: list[T]
    total: int = Field(ge=0)
    page: int = Field(ge=1, le=1000000)
    page_size: int = Field(ge=1, le=100)


class UserSummary(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: UUID
    email: str
    full_name: str = Field(validation_alias="ho_ten")
    role: Role = Field(validation_alias="ma_vai_tro")
    account_status: AccountStatus = Field(validation_alias="trang_thai")
    created_at: datetime = Field(validation_alias="ngay_tao")


class UserDetail(Profile):
    created_at: datetime = Field(validation_alias="ngay_tao")


class UserAccessUpdate(Contract):
    expected_role: Role
    expected_status: AccountStatus
    role: Role | None = None
    account_status: AccountStatus | None = None

    @model_validator(mode="after")
    def require_change(self) -> "UserAccessUpdate":
        if self.role is None and self.account_status is None:
            raise ValueError("At least one access field is required")
        return self


class RoleCount(Contract):
    role: Role
    count: int = Field(ge=0)


class UserStatistics(Contract):
    total: int = Field(ge=0)
    active: int = Field(ge=0)
    locked: int = Field(ge=0)
    by_role: list[RoleCount]


class RoleOption(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: int
    code: Role = Field(validation_alias="ma_vai_tro")
    name: str = Field(validation_alias="ten_vai_tro")


class Category(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: int = Field(gt=0)
    name: str = Field(validation_alias="ten")
    description: str | None = Field(default=None, validation_alias="mo_ta")


class CategoryInput(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)


class TagInput(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=120)


class Deleted(Contract):
    deleted: Literal[True] = True
