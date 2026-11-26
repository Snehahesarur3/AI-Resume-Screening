"""Request logging middleware. Logs method, path, status and duration only —
never request bodies, headers or tokens."""
import logging
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

logger = logging.getLogger("app.request")


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("[%s] %s %s failed", request_id, request.method, request.url.path)
            raise
        ms = (time.perf_counter() - start) * 1000
        logger.info("[%s] %s %s -> %s (%.0f ms)", request_id, request.method, request.url.path, response.status_code, ms)
        response.headers["X-Request-ID"] = request_id
        return response
