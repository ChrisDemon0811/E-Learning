from fastapi import APIRouter

from app.api.v1.routers.admin import router as admin_router
from app.api.v1.routers.auth import router as auth_router
from app.api.v1.routers.curriculum import router as curriculum_router
from app.api.v1.routers.health import router as health_router
from app.api.v1.routers.instructor import router as instructor_router

router = APIRouter(prefix="/api/v1")
router.include_router(health_router)
router.include_router(auth_router)
router.include_router(admin_router)
router.include_router(instructor_router)
router.include_router(curriculum_router)
