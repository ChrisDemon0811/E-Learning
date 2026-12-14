import logging

import httpx

from app.core.config import Settings
from app.core.errors import DependencyUnavailable

logger = logging.getLogger("app.supabase")


class SupabaseConnection:
    """Publishable-key connection for a bounded read-only Data API readiness probe.

    This is not an authenticated user gateway or a privileged business repository.
    """

    def __init__(
        self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        self.client = httpx.AsyncClient(
            base_url=f"{str(settings.supabase_url).rstrip('/')}/rest/v1/",
            headers={
                "apikey": settings.supabase_publishable_key.get_secret_value(),
                "Accept": "application/json",
            },
            timeout=httpx.Timeout(settings.supabase_timeout_seconds),
            follow_redirects=False,
            transport=transport,
        )

    async def check(self) -> None:
        try:
            # Public taxonomy: no personal data, writes, RPC or schema changes.
            response = await self.client.get("linh_vuc", params={"select": "id", "limit": "1"})
            if response.status_code != 200:
                logger.warning("supabase_probe_failed", extra={"status_code": response.status_code})
                raise DependencyUnavailable
            data = response.json()
            if not isinstance(data, list) or any(
                not isinstance(row, dict) or set(row) != {"id"} or type(row["id"]) is not int
                for row in data
            ):
                logger.warning("supabase_probe_failed", extra={"reason": "invalid_response"})
                raise DependencyUnavailable
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("supabase_probe_failed", extra={"exception_type": type(exc).__name__})
            raise DependencyUnavailable from None

    async def close(self) -> None:
        await self.client.aclose()
