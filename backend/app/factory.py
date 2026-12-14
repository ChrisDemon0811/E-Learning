from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.v1.router import router
from app.core.config import Settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.integrations.auth import SupabaseAuthGateway
from app.integrations.supabase import SupabaseConnection


def create_app(settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        connection = SupabaseConnection(settings, transport)
        app.state.supabase = connection
        auth_gateway = SupabaseAuthGateway(settings, transport)
        app.state.auth_gateway = auth_gateway
        try:
            yield
        finally:
            await connection.close()
            await auth_gateway.close()

    app = FastAPI(
        title="E-Learning Backend",
        version=__version__,
        debug=False,
        lifespan=lifespan,
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.app_env != "production" else None,
    )
    register_error_handlers(app)
    app.include_router(router)
    app.add_middleware(RequestContextMiddleware)
    # Outermost user middleware: error responses also receive CORS headers.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        allow_credentials=False,
    )
    return app
