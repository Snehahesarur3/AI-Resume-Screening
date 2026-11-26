"""FastAPI application entry point."""
import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.config import settings
from app.middleware.logging import RequestLoggingMiddleware
from app.routes import analysis, applications, auth, candidates, dashboard, interviews, jobs, resumes

logging.basicConfig(level=settings.LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("app")


def create_app() -> FastAPI:
    app = FastAPI(title=settings.APP_NAME, version="1.0.0",
                  description="AI-assisted resume screening. Scores support recruiters; they never make hiring decisions.")

    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Content-Disposition", "X-Request-ID"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError):
        errors = [{"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"]} for e in exc.errors()]
        msg = "; ".join(f"{e['field']}: {e['message']}" if e["field"] else e["message"] for e in errors)
        return JSONResponse(status_code=422, content={"detail": msg, "errors": errors})

    @app.exception_handler(IntegrityError)
    async def integrity_handler(_: Request, exc: IntegrityError):
        logger.warning("Integrity error: %s", exc.orig)
        return JSONResponse(status_code=status.HTTP_409_CONFLICT, content={"detail": "Conflicts with existing data"})

    @app.exception_handler(SQLAlchemyError)
    async def db_handler(_: Request, exc: SQLAlchemyError):
        logger.exception("Database error")
        return JSONResponse(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, content={"detail": "Database error"})

    for r in (auth, jobs, resumes, analysis, candidates, applications, interviews, dashboard):
        app.include_router(r.router)

    @app.get("/api/health", tags=["health"])
    def health():
        return {"status": "ok"}

    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if settings.JWT_SECRET == "change-me-in-env" and settings.ENVIRONMENT != "development":
        raise RuntimeError("JWT_SECRET must be set in production")
    return app


app = create_app()
