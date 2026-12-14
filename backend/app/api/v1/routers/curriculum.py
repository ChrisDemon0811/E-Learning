from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.api.auth_dependencies import CurrentUser, require_roles
from app.api.v1.routers.instructor import CourseID
from app.repositories.curriculum import CurriculumRepository
from app.schemas.curriculum import Curriculum, CurriculumChange

router = APIRouter(prefix="/instructor/courses", tags=["instructor curriculum"])


def repository(
    request: Request, user: Annotated[CurrentUser, Depends(require_roles("GIANG_VIEN"))]
) -> CurriculumRepository:
    return CurriculumRepository(request.app.state.auth_gateway.client, user.token, user.profile.id)


Repo = Annotated[CurriculumRepository, Depends(repository)]


@router.get("/{course_id}/curriculum", response_model=Curriculum)
async def curriculum(course_id: CourseID, repo: Repo) -> Curriculum:
    return await repo.curriculum(course_id)


@router.post("/{course_id}/curriculum/commands", response_model=Curriculum)
async def change(course_id: CourseID, value: CurriculumChange, repo: Repo) -> Curriculum:
    return await repo.change(course_id, value)
