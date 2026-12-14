from typing import Annotated

from fastapi import APIRouter, Depends

from app import __version__
from app.api.dependencies import get_supabase
from app.integrations.supabase import SupabaseConnection
from app.schemas.common import (
    ErrorResponse,
    LivenessResponse,
    ReadinessChecks,
    ReadinessResponse,
)

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=LivenessResponse)
async def health() -> LivenessResponse:
    """Process liveness; does not depend on Supabase availability."""
    return LivenessResponse(version=__version__)


@router.get("/ready", response_model=ReadinessResponse, responses={503: {"model": ErrorResponse}})
async def readiness(
    supabase: Annotated[SupabaseConnection, Depends(get_supabase)],
) -> ReadinessResponse:
    """Check Data API reachability and anon SELECT permission, without reading business data."""
    await supabase.check()
    return ReadinessResponse(checks=ReadinessChecks())
