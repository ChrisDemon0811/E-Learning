import re
from uuid import UUID

import httpx
from pydantic import TypeAdapter, ValidationError

from app.core.errors import AccessDenied, CourseOperationError, DependencyUnavailable
from app.schemas.admin import Page
from app.schemas.instructor import (
    Course,
    CourseDetail,
    CourseInput,
    CourseStatus,
    CourseUpdate,
    Level,
    NamedOption,
)

COURSE_COLUMNS = (
    "id,giang_vien_id,linh_vuc_id,tieu_de,mo_ta,cap_do,anh_bia,trang_thai,ngay_tao,"
    "linh_vuc(id,ten),khoa_hoc_the(the(id,ten))"
)


class InstructorRepository:
    def __init__(self, client: httpx.AsyncClient, token: str, owner_id: UUID) -> None:
        self.client, self.token, self.owner_id = client, token, owner_id

    async def request(
        self,
        method: str,
        path: str,
        *,
        payload: dict[str, object] | None = None,
        params: dict[str, str] | None = None,
    ) -> httpx.Response:
        try:
            response = await self.client.request(
                method,
                f"rest/v1/{path}",
                json=payload,
                params=params,
                headers={"Authorization": f"Bearer {self.token}", "Prefer": "count=exact"},
            )
        except httpx.HTTPError:
            raise DependencyUnavailable from None
        if response.status_code in {200, 201}:
            return response
        try:
            data = response.json()
            value = data.get("code") if isinstance(data, dict) else None
            code = value if isinstance(value, str) else None
        except ValueError:
            code = None
        if response.status_code == 416 and method == "GET" and code == "PGRST103":
            return response
        if response.status_code == 401:
            raise AccessDenied
        if response.status_code == 403 or code == "42501":
            raise AccessDenied("FORBIDDEN", 403)
        codes = {
            "P4604": "CURRICULUM_NOT_FOUND",
            "P4606": "PREREQUISITE_CYCLE",
            "P4607": "CURRICULUM_SCOPE",
            "P4608": "LESSON_HISTORY",
            "P4609": "STALE_CURRICULUM",
            "P4622": "INVALID_CURRICULUM",
            "P4504": "COURSE_NOT_FOUND",
            "P4509": "STALE_COURSE",
            "P4510": "COURSE_NOT_DELETABLE",
            "P4511": "COURSE_CANNOT_DRAFT",
            "P4512": "COURSE_CONTENT_REQUIRED",
            "P4513": "COURSE_CATEGORY_UNAVAILABLE",
            "P4522": "INVALID_COURSE",
            "23503": "COURSE_DEPENDENCIES",
            "23001": "COURSE_DEPENDENCIES",
            "23514": "INVALID_COURSE",
            "23502": "INVALID_COURSE",
            "PGRST202": "COURSE_MIGRATION_REQUIRED",
        }
        if "noi_dung_khoa_hoc" in path:
            codes.update(
                {
                    "23503": "CURRICULUM_IN_USE",
                    "23001": "CURRICULUM_IN_USE",
                    "23505": "DUPLICATE_TOPIC",
                    "23514": "INVALID_CURRICULUM",
                    "23502": "INVALID_CURRICULUM",
                    "22P02": "INVALID_CURRICULUM",
                    "22003": "INVALID_CURRICULUM",
                    "P0001": "INVALID_CURRICULUM",
                    "PGRST202": "CURRICULUM_MIGRATION_REQUIRED",
                }
            )
        if code in codes:
            raise CourseOperationError(codes[code])
        raise DependencyUnavailable

    async def courses(
        self,
        search: str,
        state: CourseStatus | None,
        level: Level | None,
        field_id: int | None,
        page: int,
        page_size: int,
    ) -> Page[Course]:
        params = {
            "select": COURSE_COLUMNS,
            "giang_vien_id": f"eq.{self.owner_id}",
            "order": "ngay_tao.desc,id.desc",
            "limit": str(page_size),
            "offset": str((page - 1) * page_size),
        }
        if search:
            params["tieu_de"] = f"imatch.{re.escape(search)}"
        if state:
            params["trang_thai"] = f"eq.{state}"
        if level:
            params["cap_do"] = f"eq.{level}"
        if field_id:
            params["linh_vuc_id"] = f"eq.{field_id}"
        response = await self.request("GET", "khoa_hoc", params=params)
        try:
            items = (
                []
                if response.status_code == 416
                else TypeAdapter(list[Course]).validate_python(response.json())
            )
            if any(course.owner_id != self.owner_id for course in items):
                raise DependencyUnavailable
            return Page[Course](
                items=items,
                total=int(response.headers["content-range"].rsplit("/", 1)[1]),
                page=page,
                page_size=page_size,
            )
        except (ValueError, KeyError, ValidationError):
            raise DependencyUnavailable from None

    def parse_detail(self, response: httpx.Response) -> CourseDetail:
        try:
            course = CourseDetail.model_validate(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None
        if course.owner_id != self.owner_id:
            raise CourseOperationError("COURSE_NOT_FOUND")
        return course

    async def detail(self, course_id: int) -> CourseDetail:
        response = await self.request(
            "POST", "rpc/chi_tiet_khoa_hoc_giang_vien", payload={"p_id": course_id}
        )
        return self.parse_detail(response)

    async def save(self, value: CourseInput, course_id: int | None = None) -> CourseDetail:
        payload: dict[str, object] = {
            "p_tieu_de": value.title,
            "p_mo_ta": value.description,
            "p_linh_vuc_id": value.field_id,
            "p_cap_do": value.level,
            "p_anh_bia": value.cover_url,
            "p_the_ids": value.tag_ids,
            "p_id": course_id,
            "p_phien_ban": value.revision if isinstance(value, CourseUpdate) else None,
        }
        response = await self.request("POST", "rpc/luu_khoa_hoc_giang_vien", payload=payload)
        return self.parse_detail(response)

    async def change_status(
        self, course_id: int, state: CourseStatus, revision: str
    ) -> CourseDetail:
        response = await self.request(
            "POST",
            "rpc/doi_trang_thai_khoa_hoc",
            payload={"p_id": course_id, "p_trang_thai": state, "p_phien_ban": revision},
        )
        return self.parse_detail(response)

    async def delete(self, course_id: int, revision: str) -> None:
        response = await self.request(
            "POST", "rpc/xoa_khoa_hoc_nhap", payload={"p_id": course_id, "p_phien_ban": revision}
        )
        try:
            valid = response.json() is True
        except ValueError:
            raise DependencyUnavailable from None
        if not valid:
            raise CourseOperationError("COURSE_NOT_FOUND")

    async def options(self, kind: str, search: str, page: int, page_size: int) -> Page[NamedOption]:
        table = {"fields": "linh_vuc", "tags": "the"}[kind]
        params = {
            "select": "id,ten",
            "order": "ten,id",
            "limit": str(page_size),
            "offset": str((page - 1) * page_size),
        }
        if search:
            params["ten"] = f"imatch.{re.escape(search)}"
        response = await self.request("GET", table, params=params)
        try:
            return Page[NamedOption](
                items=[]
                if response.status_code == 416
                else TypeAdapter(list[NamedOption]).validate_python(response.json()),
                total=int(response.headers["content-range"].rsplit("/", 1)[1]),
                page=page,
                page_size=page_size,
            )
        except (ValueError, KeyError, ValidationError):
            raise DependencyUnavailable from None
