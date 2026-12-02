"""SMART-Q FastAPI entry point.

Run from this directory with:
    python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.database import init_database
from app.routers import admin, auth, push, services, tickets, websockets
from app.push_service import push_is_configured

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("smartq")


@asynccontextmanager
async def lifespan(application: FastAPI):
    init_database()
    logger.info("[SMART-Q][STARTUP] Database ready; SMC service catalogue seeded")
    if push_is_configured():
        logger.info("[SMART-Q][PUSH] VAPID is configured; citizen background notifications are enabled")
    else:
        logger.warning("[SMART-Q][PUSH] VAPID keys not configured; citizen notifications work only while SMART-Q is open")
    yield
    logger.info("[SMART-Q][SHUTDOWN] API stopped")


app = FastAPI(
    title="SMART-Q API",
    description=(
        "Queue-management API for the Siliguri Municipal Corporation Head Office. "
        "The same database state is used by the citizen portal, operator console and public display."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "Accept"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.perf_counter()
    if request.url.path.startswith("/api/"):
        logger.info("[SMART-Q][HTTP ->] %s %s", request.method, request.url.path)
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    if request.url.path.startswith("/api/"):
        logger.info(
            "[SMART-Q][HTTP <-] %s %s %s (%.1f ms)",
            response.status_code,
            request.method,
            request.url.path,
            elapsed_ms,
        )
    return response


app.include_router(auth.router)
app.include_router(push.router)
app.include_router(services.router)
app.include_router(tickets.router)
app.include_router(admin.router)
app.include_router(websockets.router)


@app.get("/", tags=["System"])
def root() -> dict:
    return {"name": "SMART-Q API", "version": app.version, "docs": "/docs", "health": "/health"}


@app.get("/health", status_code=status.HTTP_200_OK, tags=["System"])
@app.get("/api/health", status_code=status.HTTP_200_OK, tags=["System"])
def health() -> dict:
    return {"status": "healthy", "message": "SMART-Q backend is running."}
