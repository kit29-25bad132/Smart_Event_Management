import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.api import agent, application, audit, auth, events, rag, registrations, users, venues
from app.core.config import get_settings
from app.core.middleware import (
    REQUEST_ID_HEADER,
    RateLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from app.db.session import engine

settings = get_settings()
logging.basicConfig(level=settings.log_level.upper(), format="%(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Starting %s", settings.app_name)
    yield
    logger.info("Stopping %s", settings.app_name)


app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.enable_api_docs else None,
    redoc_url="/redoc" if settings.enable_api_docs else None,
    openapi_url="/openapi.json" if settings.enable_api_docs else None,
)

app.add_middleware(
    RateLimitMiddleware,
    enabled=settings.rate_limit_enabled,
    window_seconds=settings.rate_limit_window_seconds,
    default_requests=settings.rate_limit_default_requests,
    auth_requests=settings.rate_limit_auth_requests,
    ai_requests=settings.rate_limit_ai_requests,
    trust_proxy_headers=settings.trust_proxy_headers,
)
app.add_middleware(
    SecurityHeadersMiddleware,
    enabled=settings.security_headers_enabled,
    production=settings.environment.lower() == "production",
)
app.add_middleware(RequestContextMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[REQUEST_ID_HEADER],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(venues.router)
app.include_router(events.router)
app.include_router(registrations.router)
app.include_router(agent.router)
app.include_router(agent.compat_router)
app.include_router(rag.router)
app.include_router(application.router)
app.include_router(audit.router)


def _request_id(request: Request) -> str:
    request_id = getattr(request.state, "request_id", None)
    if request_id:
        return request_id
    return request.headers.get(REQUEST_ID_HEADER, "unassigned")


def _error(code: str, message: str, request: Request, details=None):
    return {
        "error": {
            "code": code,
            "message": message,
            "request_id": _request_id(request),
            "details": details or {},
        }
    }


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logger.exception("Unhandled application error [request_id=%s]", _request_id(request))
    return JSONResponse(
        status_code=500,
        content=_error("INTERNAL_ERROR", "An internal error occurred", request),
    )


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        headers=exc.headers,
        content=_error(f"HTTP_{exc.status_code}", str(exc.detail), request),
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    safe_errors = []
    for error in exc.errors():
        location = error.get("loc", ())
        safe_errors.append(
            {
                "type": str(error.get("type", "value_error")),
                "loc": list(location) if isinstance(location, (list, tuple)) else [str(location)],
                "msg": str(error.get("msg", "Invalid value")),
            }
        )
    return JSONResponse(
        status_code=422,
        content=_error(
            "VALIDATION_ERROR",
            "Request validation failed",
            request,
            safe_errors,
        ),
    )


@app.exception_handler(IntegrityError)
async def integrity_error(request: Request, _: IntegrityError):
    return JSONResponse(
        status_code=409,
        content=_error(
            "INTEGRITY_CONFLICT",
            "The requested change conflicts with existing data",
            request,
        ),
    )


@app.get("/api/health", tags=["system"])
async def health() -> dict[str, str]:
    return {"application": settings.app_name, "status": "healthy"}


@app.get("/api/ready", tags=["system"])
async def ready() -> dict[str, str]:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:
        logger.warning("Readiness database check failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Database is unavailable") from exc
    return {"application": settings.app_name, "status": "ready"}
