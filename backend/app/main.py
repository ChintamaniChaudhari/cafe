"""
CafeOS — FastAPI Application Entry Point.

Configures:
- Async lifespan (DB init/teardown)
- CORS middleware
- All API routers under /api/v1/
- Health check endpoint
- Kitchen WebSocket event subscriptions
"""

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import Depends, FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
import os
import sys
import asyncio
import uuid

if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from app.core.config import settings
from app.core.database import close_db, engine, get_db, init_db
from app.core.security import get_session_id
from app.modules.kitchen.manager import kitchen_manager

# ── Logging ───────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


# ── Lifespan ──────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application startup and shutdown lifecycle."""
    logger.info("🚀 Starting CafeOS %s", settings.APP_VERSION)

    # Import all models so SQLModel.metadata knows about them
    import app.models  # noqa: F401

    # Create tables (dev only — Alembic handles production schema)
    if settings.ENVIRONMENT != "production":
        await init_db()
        logger.info("✅ Database tables created/verified")
    else:
        logger.info("⏭️ Skipping init_db() in production (managed by Alembic)")

    # Register kitchen WS event handlers
    kitchen_manager.register_event_handlers()
    logger.info("✅ Kitchen WebSocket event handlers registered")

    yield

    # Shutdown
    await close_db()
    logger.info("🛑 CafeOS shut down gracefully")


# ── App Factory ───────────────────────────────────────────────
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Restaurant Operating System — QR Ordering & Kitchen Display",
    lifespan=lifespan,
)

from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from app.modules.auth.router import limiter

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ── CORS ──────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,  # Required for cookies
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Mount Routers ─────────────────────────────────────────────
from app.modules.dining.router import router as dining_router
from app.modules.menu.router import router as menu_router
from app.modules.orders.router import router as orders_router
from app.modules.kitchen.router import router as kitchen_router
from app.modules.auth.router import router as auth_router
from app.modules.admin.router import router as admin_router
from app.modules.onboarding.router import router as onboarding_router

app.include_router(onboarding_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(dining_router, prefix="/api/v1")
app.include_router(menu_router, prefix="/api/v1")
app.include_router(orders_router, prefix="/api/v1")
app.include_router(kitchen_router, prefix="/api/v1")


# ── Public Active Theme & App Mode ────────────────────────────
@app.get("/api/v1/theme", tags=["theme"])
async def get_active_theme(
    request: Request,
    tenant_id: str | None = Query(default=None),
    slug: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """
    GET /api/v1/theme

    Returns the active theme ID, basic branding, and app mode ('full_os' | 'menu_only').
    Resolves via ?slug, ?tenant_id, session cookie, or the first active tenant (MVP).
    """
    from app.core.modes import MODE_FULL_OS, normalize_mode
    from app.core.themes import resolve_theme_id
    from app.models.dining_session import DiningSession
    from app.models.tenant import Tenant

    tenant: Tenant | None = None

    if slug:
        res = await db.execute(
            select(Tenant).where(Tenant.slug == slug.strip().lower(), Tenant.is_active == True)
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
        session_id = get_session_id(request)
        if session_id:
            try:
                sid = uuid.UUID(session_id)
                res = await db.execute(
                    select(Tenant)
                    .join(DiningSession, DiningSession.tenant_id == Tenant.id)
                    .where(DiningSession.id == sid)
                )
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
            "mode": MODE_FULL_OS,
            "slug": None,
        }

    safe_theme_id = resolve_theme_id(theme_id=tenant.theme_id) or "artisan_base"
    return {
        "status": "success",
        "theme_id": safe_theme_id,
        "brand_name": tenant.name,
        "currency": tenant.currency_symbol,
        "mode": normalize_mode(tenant.mode),
        "slug": tenant.slug,
    }


# ── Health Check ──────────────────────────────────────────────
@app.get("/api/v1/health", tags=["health"])
async def health_check() -> dict:
    """
    GET /api/v1/health

    Pings the Postgres database and returns connection status.
    """
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception as e:
        logger.error("Health check failed: %s", e)
        return {"status": "error", "db": "disconnected", "detail": str(e)}

# Serve uploaded static files (menu images, etc)
os.makedirs("app/static/images", exist_ok=True)
app.mount("/static", StaticFiles(directory="app/static"), name="static")