"""
CafeOS (Digital Menu Template) — FastAPI Application Entry Point.

Lean digital menu backend:
- Async lifespan (DB init in dev only; Alembic handles prod)
- CORS middleware
- Routers: onboarding, auth, menu, admin (menu/upload/themes/settings)
- Public /api/v1/theme & /api/v1/health endpoints
"""

import asyncio
import logging
import os
import sys
import uuid
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import Depends, FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from app.core.config import settings
from app.core.database import close_db, engine, get_db, init_db
from app.modules.admin.router import router as admin_router
from app.modules.auth.router import limiter, router as auth_router
from app.modules.menu.router import router as menu_router
from app.modules.onboarding.router import router as onboarding_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application startup and shutdown lifecycle."""
    logger.info("Starting CafeOS Digital Menu %s", settings.APP_VERSION)
    import app.models  # noqa: F401

    if settings.ENVIRONMENT != "production":
        await init_db()
        logger.info("Database tables created/verified")
    else:
        logger.info("Skipping init_db() in production (managed by Alembic)")

    yield

    await close_db()
    logger.info("CafeOS Digital Menu shut down gracefully")


app = FastAPI(
    title=f"{settings.APP_NAME} Digital Menu",
    version=settings.APP_VERSION,
    description="Digital QR Menu & Theme Management API",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(onboarding_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(menu_router, prefix="/api/v1")


@app.get("/api/v1/theme", tags=["theme"])
async def get_active_theme(
    request: Request,
    tenant_id: str | None = Query(default=None),
    slug: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Return active theme ID, branding, and menu-only mode flag."""
    from app.core.themes import resolve_theme_id
    from app.models.tenant import Tenant

    tenant: Tenant | None = None

    if slug:
        res = await db.execute(
            select(Tenant).where(
                Tenant.slug == slug.strip().lower(), Tenant.is_active == True
            )
        )
        tenant = res.scalar_one_or_none()

    if tenant is None and tenant_id:
        try:
            tid = uuid.UUID(tenant_id)
            res = await db.execute(select(Tenant).where(Tenant.id == tid))
            tenant = res.scalar_one_or_none()
        except ValueError:
            tenant = None

    if tenant is None:
        res = await db.execute(
            select(Tenant).where(Tenant.is_active == True).limit(1)
        )
        tenant = res.scalar_one_or_none()

    if tenant is None:
        return {
            "status": "success",
            "theme_id": "artisan_base",
            "brand_name": "My Cafe",
            "currency": "₹",
            "mode": "menu_only",
            "slug": None,
        }

    safe_theme_id = resolve_theme_id(theme_id=tenant.theme_id) or "artisan_base"
    return {
        "status": "success",
        "theme_id": safe_theme_id,
        "brand_name": tenant.name,
        "currency": tenant.currency_symbol,
        "mode": "menu_only",
        "slug": tenant.slug,
    }


@app.get("/api/v1/health", tags=["health"])
async def health_check() -> dict:
    """Ping the Postgres database and return connection status."""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception as e:
        logger.error("Health check failed: %s", e)
        return {"status": "error", "db": "disconnected", "detail": str(e)}


# Local development fallback for uploaded images
os.makedirs("app/static/images", exist_ok=True)
app.mount("/static", StaticFiles(directory="app/static"), name="static")
