from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request

from app.api.auth_dependencies import CurrentUser, require_roles
from app.repositories.instructor import InstructorRepository
from app.schemas.admin import Deleted, Page
from app.schemas.instructor import (
    Course,
    CourseDelete,
    CourseDetail,
    CourseInput,
    CourseStateChange,
    CourseStatus,
    CourseUpdate,
    Level,
    NamedOption,
)

router = APIRouter(prefix="/instructor", tags=["instructor courses"])


def repository(
    request: Request, user: Annotated[CurrentUser, Depends(require_roles("GIANG_VIEN"))]
) -> InstructorRepository:
    return InstructorRepository(request.app.state.auth_gateway.client, user.token, user.profile.id)


Repo = Annotated[InstructorRepository, Depends(repository)]
CourseID = Annotated[int, Path(gt=0, le=9223372036854775807)]
Search = Annotated[str, Query(max_length=200)]
PageNumber = Annotated[int, Query(ge=1, le=1000000)]
PageSize = Annotated[int, Query(ge=1, le=100)]


@router.get("/courses", response_model=Page[Course])
async def courses(
    repo: Repo,
    search: Search = "",
    status: CourseStatus | None = None,
    level: Level | None = None,
    field_id: Annotated[int | None, Query(gt=0)] = None,
    page: PageNumber = 1,
    page_size: PageSize = 20,
) -> Page[Course]:
    return await repo.courses(search.strip(), status, level, field_id, page, page_size)


@router.post("/courses", response_model=CourseDetail, status_code=201)
async def create_course(value: CourseInput, repo: Repo) -> CourseDetail:
    return await repo.save(value)


@router.get("/courses/{course_id}", response_model=CourseDetail)
async def detail(course_id: CourseID, repo: Repo) -> CourseDetail:
    return await repo.detail(course_id)


@router.patch("/courses/{course_id}", response_model=CourseDetail)
async def edit_course(course_id: CourseID, value: CourseUpdate, repo: Repo) -> CourseDetail:
    return await repo.save(value, course_id)


@router.patch("/courses/{course_id}/status", response_model=CourseDetail)
async def change_status(course_id: CourseID, value: CourseStateChange, repo: Repo) -> CourseDetail:
    return await repo.change_status(course_id, value.status, value.revision)


@router.delete("/courses/{course_id}", response_model=Deleted)
async def delete_course(course_id: CourseID, value: CourseDelete, repo: Repo) -> Deleted:
    await repo.delete(course_id, value.revision)
    return Deleted()


@router.get("/fields", response_model=Page[NamedOption])
async def fields(
    repo: Repo, search: Search = "", page: PageNumber = 1, page_size: PageSize = 20
) -> Page[NamedOption]:
    return await repo.options("fields", search.strip(), page, page_size)


@router.get("/tags", response_model=Page[NamedOption])
async def tags(
    repo: Repo, search: Search = "", page: PageNumber = 1, page_size: PageSize = 20
) -> Page[NamedOption]:
    return await repo.options("tags", search.strip(), page, page_size)
