"""enable_rls_all_tables

Revision ID: e2a4b6c8d0f1
Revises: d7e9f12a4b6c
Create Date: 2026-12-27 14:20:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e2a4b6c8d0f1'
down_revision: Union[str, Sequence[str], None] = 'd7e9f12a4b6c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = [
    "alembic_version",
    "audit_logs",
    "dining_sessions",
    "feedback",
    "menu_categories",
    "menu_items",
    "order_items",
    "orders",
    "tables",
    "tenants",
    "users",
]


def upgrade() -> None:
    """
    Enable Row Level Security on all public tables.

    Without anon/authenticated policies, this blocks direct PostgREST Data API
    access using the public anon key, while FastAPI's postgres role continues
    to bypass RLS normally.
    """
    for table in TABLES:
        op.execute(f'ALTER TABLE public."{table}" ENABLE ROW LEVEL SECURITY;')


def downgrade() -> None:
    """Disable Row Level Security on all public tables."""
    for table in TABLES:
        op.execute(f'ALTER TABLE public."{table}" DISABLE ROW LEVEL SECURITY;')
