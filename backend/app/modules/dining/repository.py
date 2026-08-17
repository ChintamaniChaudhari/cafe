"""Dining repository — database access for tables and sessions."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.dining_session import DiningSession, SessionStatus
from app.models.table import DiningTable
from app.models.tenant import Tenant


class DiningRepository:
    """Data access layer for dining tables and sessions."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def find_table_by_shortcode(self, shortcode: str) -> DiningTable | None:
        """Look up a table by its QR shortcode."""
        stmt = select(DiningTable).where(DiningTable.qr_shortcode == shortcode)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def find_active_session(self, table_id: uuid.UUID) -> DiningSession | None:
        """Find an existing ACTIVE or PAYMENT_PENDING session for a given table."""
        stmt = (
            select(DiningSession)
            .where(DiningSession.table_id == table_id)
            .where(DiningSession.status.in_([SessionStatus.ACTIVE, SessionStatus.PAYMENT_PENDING]))
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def create_session(self, table_id: uuid.UUID) -> DiningSession:
        """Create a new ACTIVE dining session for a table and mark the table as occupied."""
        session = DiningSession(table_id=table_id, status=SessionStatus.ACTIVE)
        self.db.add(session)

        # Mark the table as occupied
        table_stmt = select(DiningTable).where(DiningTable.id == table_id)
        table_result = await self.db.execute(table_stmt)
        table = table_result.scalar_one_or_none()
        if table:
            table.is_occupied = True
            self.db.add(table)

        await self.db.flush()
        return session

    async def get_tenant_for_table(self, tenant_id: uuid.UUID) -> Tenant | None:
        """Fetch the tenant that owns a table."""
        stmt = select(Tenant).where(Tenant.id == tenant_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()
