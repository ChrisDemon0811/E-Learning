from typing import Literal
from uuid import UUID

from pydantic import ConfigDict, Field

from app.schemas.common import Contract

Role = Literal["ADMIN", "GIANG_VIEN", "HOC_VIEN"]


class Profile(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: UUID
    email: str
    full_name: str = Field(validation_alias="ho_ten")
    role: Role = Field(validation_alias="ma_vai_tro")
    account_status: Literal["HOAT_DONG", "BI_KHOA"] = Field(validation_alias="trang_thai")
    avatar_url: str | None = Field(default=None, validation_alias="anh_dai_dien")
    level: Literal["CO_BAN", "TRUNG_CAP", "NANG_CAO"] | None = Field(
        default=None, validation_alias="trinh_do"
    )
    learning_goal: str | None = Field(default=None, validation_alias="muc_tieu_hoc_tap")
    academic_degree: str | None = Field(default=None, validation_alias="hoc_vi")
    specialty: str | None = Field(default=None, validation_alias="chuyen_mon")
    biography: str | None = Field(default=None, validation_alias="gioi_thieu")


class ProfileUpdate(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str = Field(min_length=1, max_length=120)
    level: Literal["CO_BAN", "TRUNG_CAP", "NANG_CAO"] | None = None
    learning_goal: str | None = Field(default=None, max_length=2000)
    biography: str | None = Field(default=None, max_length=2000)


class WorkspaceAccess(Contract):
    workspace: Literal["learning", "teaching", "administration"]
    role: Role
