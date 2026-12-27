"""Tenant feature-mode guards ('full_os' vs 'menu_only')."""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.dining_session import DiningSession
from app.models.table import DiningTable
from app.models.tenant import Tenant

MODE_FULL_OS = "full_os"
MODE_MENU_ONLY = "menu_only"
VALID_MODES = {MODE_FULL_OS, MODE_MENU_ONLY}

MENU_ONLY_DETAIL = "This feature is disabled on the Digital Menu plan."


def normalize_mode(mode: str | None) -> str:
    """Return a valid mode string, defaulting to full_os."""
    if mode in VALID_MODES:
        return mode  # type: ignore[return-value]
    return MODE_FULL_OS


async def is_menu_only_tenant(db: AsyncSession, tenant_id: uuid.UUID) -> bool:
    """Return True if the specified tenant is configured for menu_only mode."""
    stmt = select(Tenant.mode).where(Tenant.id == tenant_id)
    res = await db.execute(stmt)
    return normalize_mode(res.scalar_one_or_none()) == MODE_MENU_ONLY


async def require_full_os_for_tenant(db: AsyncSession, tenant_id: uuid.UUID) -> None:
    """Raise 403 if the tenant is in menu_only mode."""
    if await is_menu_only_tenant(db, tenant_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=MENU_ONLY_DETAIL,
        )


async def require_full_os_for_session(db: AsyncSession, session_id: uuid.UUID) -> None:
    """Raise 403 if the dining session belongs to a menu_only tenant."""
    stmt = (
        select(Tenant.mode)
        .join(DiningTable, DiningTable.tenant_id == Tenant.id)
        .join(DiningSession, DiningSession.table_id == DiningTable.id)
        .where(DiningSession.id == session_id)
    )
    res = await db.execute(stmt)
    mode = res.scalar_one_or_none()
    if mode == MODE_MENU_ONLY:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=MENU_ONLY_DETAIL,
        )
