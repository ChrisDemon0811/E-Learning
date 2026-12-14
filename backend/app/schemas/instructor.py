import re
from datetime import datetime
from typing import Any, Literal
from urllib.parse import urlsplit, urlunsplit
from uuid import UUID

from pydantic import ConfigDict, Field, field_validator, model_validator

from app.schemas.common import Contract

Level = Literal["CO_BAN", "TRUNG_CAP", "NANG_CAO"]
CourseStatus = Literal["NHAP", "DA_XUAT_BAN", "AN"]
EntityID = int


class NamedOption(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: int = Field(gt=0)
    name: str = Field(validation_alias="ten")


class Course(Contract):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    id: int = Field(gt=0)
    owner_id: UUID = Field(validation_alias="giang_vien_id")
    field_id: int = Field(validation_alias="linh_vuc_id")
    title: str = Field(validation_alias="tieu_de")
    description: str | None = Field(validation_alias="mo_ta")
    level: Level = Field(validation_alias="cap_do")
    cover_url: str | None = Field(validation_alias="anh_bia")
    status: CourseStatus = Field(validation_alias="trang_thai")
    created_at: datetime = Field(validation_alias="ngay_tao")
    field: NamedOption = Field(validation_alias="linh_vuc")
    tags: list[NamedOption] = Field(validation_alias="the")

    @model_validator(mode="before")
    @classmethod
    def flatten_postgrest_tags(cls, value: Any) -> Any:
        if isinstance(value, dict) and "khoa_hoc_the" in value:
            value = dict(value)
            rows = value.pop("khoa_hoc_the")
            if not isinstance(rows, list) or not all(
                isinstance(row, dict) and "the" in row for row in rows
            ):
                raise ValueError("Invalid course tag relationship")
            value["the"] = [row["the"] for row in rows]
        return value


class CourseDetail(Course):
    revision: str = Field(validation_alias="phien_ban", pattern=r"^[a-f0-9]{32}$")
    chapter_count: int = Field(validation_alias="so_chuong", ge=0)
    lesson_count: int = Field(validation_alias="so_bai_hoc", ge=0)
    can_delete: bool = Field(validation_alias="co_the_xoa")
    can_publish: bool = Field(validation_alias="co_the_xuat_ban")


class CourseInput(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    field_id: int = Field(gt=0, le=9223372036854775807)
    level: Level = "CO_BAN"
    cover_url: str | None = Field(default=None, max_length=2048)
    tag_ids: list[int] = Field(default_factory=list, max_length=50)

    @field_validator("tag_ids")
    @classmethod
    def valid_tags(cls, value: list[int]) -> list[int]:
        if any(i <= 0 or i > 9223372036854775807 for i in value) or len(value) != len(set(value)):
            raise ValueError("Tags must have unique positive IDs")
        return value

    @field_validator("cover_url")
    @classmethod
    def safe_cover(cls, value: str | None) -> str | None:
        if not value:
            return None
        url = urlsplit(value)
        host = url.hostname or ""
        if (
            url.scheme != "https"
            or url.username is not None
            or url.password is not None
            or url.port is not None
            or any(c.isspace() or c in "?#\\" for c in value)
            or not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host)
            or host.rsplit(".", 1)[-1] in {"local", "internal", "localhost", "invalid", "test"}
        ):
            raise ValueError(
                "Cover must be a public HTTPS URL without credentials, port, query or fragment"
            )
        return urlunsplit(("https", host, url.path, "", ""))


class CourseUpdate(CourseInput):
    revision: str = Field(pattern=r"^[a-f0-9]{32}$")


class CourseStateChange(Contract):
    status: CourseStatus
    revision: str = Field(pattern=r"^[a-f0-9]{32}$")


class CourseDelete(Contract):
    revision: str = Field(pattern=r"^[a-f0-9]{32}$")
