"""Menu repository — database access for categories and items."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.menu import MenuCategory, MenuItem
from app.models.tenant import Tenant


class MenuRepository:
    """Data access layer for menu categories and items."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def resolve_tenant_id(
        self, tenant_id_str: str | None, slug: str | None = None
    ) -> uuid.UUID | None:
        """Resolve a tenant by slug, tenant ID string, or first active tenant (MVP)."""
        if slug:
            stmt = select(Tenant.id).where(
                Tenant.slug == slug.strip().lower(),
                Tenant.is_active == True,  # noqa: E712
            )
            result = await self.db.execute(stmt)
            found = result.scalar_one_or_none()
            if found:
                return found
            return None
        if tenant_id_str:
            try:
                return uuid.UUID(tenant_id_str)
            except ValueError:
                return None
        # MVP single-tenant fallback: use the first active tenant
        stmt = select(Tenant).where(Tenant.is_active == True).limit(1)  # noqa: E712
        result = await self.db.execute(stmt)
        tenant = result.scalar_one_or_none()
        return tenant.id if tenant else None

    async def get_categories_by_tenant(
        self, tenant_id: uuid.UUID
    ) -> list[MenuCategory]:
        """Fetch all categories for a tenant, ordered by sort_order."""
        stmt = (
            select(MenuCategory)
            .where(MenuCategory.tenant_id == tenant_id)
            .order_by(MenuCategory.sort_order)
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_available_items_by_category(
        self, category_id: uuid.UUID
    ) -> list[MenuItem]:
        """Fetch available (non-deleted) items for a category."""
        stmt = (
            select(MenuItem)
            .where(MenuItem.category_id == category_id)
            .where(MenuItem.is_available == True)  # noqa: E712
            .where(MenuItem.is_deleted == False)  # noqa: E712
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_item_by_id(self, item_id: uuid.UUID) -> MenuItem | None:
        """Fetch a single menu item by ID."""
        stmt = select(MenuItem).where(MenuItem.id == item_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

