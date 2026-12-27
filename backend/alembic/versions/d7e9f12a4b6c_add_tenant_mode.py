"""add_tenant_mode

Revision ID: d7e9f12a4b6c
Revises: c4f8a21d9e3b
Create Date: 2026-12-27 14:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd7e9f12a4b6c'
down_revision: Union[str, Sequence[str], None] = 'c4f8a21d9e3b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add per-tenant mode column ('full_os' or 'menu_only')."""
    op.add_column(
        'tenants',
        sa.Column(
            'mode',
            sa.String(length=16),
            nullable=False,
            server_default='full_os',
        ),
    )


def downgrade() -> None:
    """Remove per-tenant mode column."""
    op.drop_column('tenants', 'mode')
