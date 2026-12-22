from collections import deque
from math import ceil
from threading import Lock
import time
from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


REQUEST_ID_HEADER = "X-Request-ID"
REQUEST_ID_CHARS = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")


def _request_id(request: Request) -> str:
    request_id = getattr(request.state, "request_id", None)
    if request_id:
        return request_id
    supplied = request.headers.get(REQUEST_ID_HEADER, "")
    if 0 < len(supplied) <= 128 and set(supplied) <= REQUEST_ID_CHARS:
        return supplied
    return "unassigned"


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        supplied = request.headers.get(REQUEST_ID_HEADER, "")
        request_id = (
            supplied
            if 0 < len(supplied) <= 128 and set(supplied) <= REQUEST_ID_CHARS
            else uuid4().hex
        )
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = request_id
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, *, enabled: bool, production: bool):
        super().__init__(app)
        self.enabled = enabled
        self.production = production

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        if self.enabled:
            response.headers.setdefault("X-Content-Type-Options", "nosniff")
            response.headers.setdefault("X-Frame-Options", "DENY")
            response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
            response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
            if self.production:
                response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(
        self,
        app,
        *,
        enabled: bool,
        window_seconds: int,
        default_requests: int,
        auth_requests: int,
        ai_requests: int,
        trust_proxy_headers: bool,
    ):
        super().__init__(app)
        self.enabled = enabled
        self.window_seconds = window_seconds
        self.limits = {
            "default": default_requests,
            "auth": auth_requests,
            "ai": ai_requests,
        }
        self.trust_proxy_headers = trust_proxy_headers
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = Lock()

    @staticmethod
    def _client_key(request: Request, trust_proxy_headers: bool) -> str:
        if trust_proxy_headers:
            forwarded = request.headers.get("X-Forwarded-For", "")
            first = forwarded.split(",")[0].strip()
            if first:
                return first[:64]
        return request.client.host if request.client else "unknown"

    @staticmethod
    def _bucket(path: str) -> str:
        if path.startswith("/api/auth"):
            return "auth"
        if path.startswith("/api/agent") or path.startswith("/api/rag"):
            return "ai"
        return "default"

    def _allow(self, key: tuple[str, str], limit: int, now: float) -> tuple[bool, int]:
        cutoff = now - self.window_seconds
        with self._lock:
            if len(self._hits) > 10_000:
                stale = [item for item, hits in self._hits.items() if not hits or hits[-1] <= cutoff]
                for item in stale:
                    del self._hits[item]
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= limit:
                retry_after = max(1, ceil(hits[0] + self.window_seconds - now))
                return False, retry_after
            hits.append(now)
            return True, 0

    async def dispatch(self, request: Request, call_next):
        if not self.enabled or request.url.path in {"/api/health", "/api/ready"}:
            return await call_next(request)

        bucket = self._bucket(request.url.path)
        limit = self.limits[bucket]
        client = self._client_key(request, self.trust_proxy_headers)
        allowed, retry_after = self._allow((client, bucket), limit, time.monotonic())
        if not allowed:
            request_id = getattr(request.state, "request_id", None) or _request_id(request)
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry_after)},
                content={
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many requests. Please try again later.",
                        "request_id": request_id,
                        "details": {"retry_after_seconds": retry_after},
                    }
                },
            )
        return await call_next(request)
