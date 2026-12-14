from typing import Annotated, Literal
from uuid import UUID

from pydantic import ConfigDict, Field, field_validator, model_validator

from app.schemas.common import Contract
from app.schemas.instructor import CourseInput

ID = Annotated[int, Field(gt=0, le=9223372036854775807)]
Title = Annotated[str, Field(min_length=1, max_length=200)]
Revision = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
Kind = Literal["VAN_BAN", "VIDEO", "TAI_LIEU"]


class ChapterSave(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    op: Literal["chapter_save"]
    id: ID | None = None
    title: Title


class TopicSave(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    op: Literal["topic_save"]
    id: ID | None = None
    chapter_id: ID
    name: Title
    description: str | None = Field(default=None, max_length=10000)


class LessonSave(Contract):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    op: Literal["lesson_save"]
    id: ID | None = None
    chapter_id: ID
    topic_id: ID | None = None
    title: Title
    kind: Kind
    content: str | None = Field(default=None, max_length=100000)
    url: str | None = Field(default=None, max_length=2048)
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)

    @field_validator("url")
    @classmethod
    def safe_url(cls, value: str | None) -> str | None:
        return CourseInput.safe_cover(value)

    @model_validator(mode="after")
    def matching_content(self) -> "LessonSave":
        if self.kind == "VAN_BAN":
            if not self.content or self.url is not None:
                raise ValueError("Text lessons require content only")
        elif self.url is None or self.content is not None:
            raise ValueError("Video/document lessons require URL only")
        return self


class NodeDelete(Contract):
    op: Literal["chapter_delete", "topic_delete", "lesson_delete"]
    id: ID


class Ordered(Contract):
    ordered_ids: list[ID] = Field(max_length=5000)

    @field_validator("ordered_ids")
    @classmethod
    def unique_ids(cls, value: list[int]) -> list[int]:
        if len(value) != len(set(value)):
            raise ValueError("Duplicate IDs")
        return value


class ChapterOrder(Ordered):
    op: Literal["chapter_order"]


class LessonOrder(Ordered):
    op: Literal["lesson_order"]
    chapter_id: ID


class Prerequisites(Contract):
    op: Literal["prerequisites"]
    id: ID
    prerequisite_ids: list[ID] = Field(max_length=5000)

    @field_validator("prerequisite_ids")
    @classmethod
    def unique_ids(cls, value: list[int]) -> list[int]:
        return Ordered.unique_ids(value)

    @model_validator(mode="after")
    def not_self(self) -> "Prerequisites":
        if self.id in self.prerequisite_ids:
            raise ValueError("A topic cannot depend on itself")
        return self


Command = Annotated[
    ChapterSave | TopicSave | LessonSave | NodeDelete | ChapterOrder | LessonOrder | Prerequisites,
    Field(discriminator="op"),
]


class CurriculumChange(Contract):
    revision: Revision
    command: Command


class Topic(Contract):
    id: ID
    chapter_id: ID
    name: str
    description: str | None
    prerequisite_ids: list[ID]


class Lesson(Contract):
    id: ID
    chapter_id: ID
    topic_id: ID | None
    title: str
    kind: Kind
    content: str | None
    url: str | None
    duration_minutes: int | None
    position: int = Field(gt=0)


class Chapter(Contract):
    id: ID
    title: str
    position: int = Field(gt=0)
    topics: list[Topic]
    lessons: list[Lesson]


class Curriculum(Contract):
    course_id: ID
    owner_id: UUID
    title: str
    revision: Revision
    chapters: list[Chapter]
