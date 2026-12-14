from typing import Literal

from pydantic import BaseModel, ConfigDict


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ErrorDetail(Contract):
    location: list[str | int]
    type: str


class ErrorBody(Contract):
    code: str
    message: str
    details: list[ErrorDetail]
    request_id: str


class ErrorResponse(Contract):
    error: ErrorBody


class LivenessResponse(Contract):
    status: Literal["ok"] = "ok"
    service: Literal["e-learning-backend"] = "e-learning-backend"
    version: str


class ReadinessChecks(Contract):
    supabase: Literal["ok"] = "ok"


class ReadinessResponse(Contract):
    status: Literal["ready"] = "ready"
    checks: ReadinessChecks
