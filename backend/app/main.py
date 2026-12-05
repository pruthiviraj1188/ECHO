"""FastAPI entry point for Project Echo."""

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.logging import setup_logging
from app.core.supabase_client import check_db_connectivity
from app.api.documents import router as documents_router
from app.api.ask import router as ask_router
from app.api.discoveries import router as discoveries_router
from app.api.insights import router as insights_router
from app.api.graph import router as graph_router
from app.api.connectors import router as connectors_router

setup_logging()
logger = logging.getLogger("echo.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    assert settings.embedding_dim > 0, "EMBEDDING_DIM must be positive"
    logger.info(
        "Project Echo starting | env=%s | embed_model=%s | embed_dim=%d | gemini_configured=%s",
        settings.app_env,
        settings.gemini_embed_model,
        settings.embedding_dim,
        settings.gemini_configured,
    )
    yield
    logger.info("Project Echo shutting down")


app = FastAPI(
    title="Project Echo API",
    description="AI Organizational Memory — The Memory That Never Forgets",
    version="1.0.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(documents_router)
app.include_router(ask_router)
app.include_router(discoveries_router)
app.include_router(insights_router)
app.include_router(graph_router)
app.include_router(connectors_router)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal error occurred."},
    )


@app.get("/health")
async def health_check() -> dict:
    """Check service health, DB connectivity, and Gemini key presence without calling Gemini."""
    cfg = get_settings()
    db_ok, db_error = check_db_connectivity()
    status = "ok" if (db_ok and cfg.gemini_configured) else "degraded"
    return {
        "status": status,
        "service": "project-echo-api",
        "environment": cfg.app_env,
        "database": {
            "connected": db_ok,
            "error": db_error,
        },
        "gemini": {
            "configured": cfg.gemini_configured,
            "model": cfg.gemini_model,
            "embed_model": cfg.gemini_embed_model,
            "embedding_dim": cfg.embedding_dim,
        },
    }
