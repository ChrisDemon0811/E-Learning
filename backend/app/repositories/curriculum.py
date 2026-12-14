import httpx
from pydantic import ValidationError

from app.core.errors import CourseOperationError, DependencyUnavailable
from app.repositories.instructor import InstructorRepository
from app.schemas.curriculum import Curriculum, CurriculumChange


class CurriculumRepository(InstructorRepository):
    def parse_curriculum(self, response: httpx.Response, course_id: int) -> Curriculum:
        try:
            curriculum = Curriculum.model_validate(response.json())
        except (ValueError, ValidationError):
            raise DependencyUnavailable from None
        if curriculum.owner_id != self.owner_id or curriculum.course_id != course_id:
            raise CourseOperationError("COURSE_NOT_FOUND")
        # Defend against malformed relationship data at the integration boundary as well.
        topics = {t.id: t for c in curriculum.chapters for t in c.topics}
        for chapter in curriculum.chapters:
            if (
                any(t.chapter_id != chapter.id for t in chapter.topics)
                or any(
                    lesson.chapter_id != chapter.id
                    or (
                        lesson.topic_id is not None
                        and (
                            lesson.topic_id not in topics
                            or topics[lesson.topic_id].chapter_id != chapter.id
                        )
                    )
                    for lesson in chapter.lessons
                )
                or any(p not in topics for t in chapter.topics for p in t.prerequisite_ids)
            ):
                raise DependencyUnavailable
        return curriculum

    async def curriculum(self, course_id: int) -> Curriculum:
        response = await self.request(
            "POST", "rpc/noi_dung_khoa_hoc_giang_vien", payload={"p_khoa_hoc_id": course_id}
        )
        return self.parse_curriculum(response, course_id)

    async def change(self, course_id: int, value: CurriculumChange) -> Curriculum:
        response = await self.request(
            "POST",
            "rpc/sua_noi_dung_khoa_hoc",
            payload={
                "p_khoa_hoc_id": course_id,
                "p_phien_ban": value.revision,
                "p_lenh": value.command.model_dump(),
            },
        )
        return self.parse_curriculum(response, course_id)
