"""add_tenant_theme_id

Revision ID: c4f8a21d9e3b
Revises: 9350f2f4a3fa
Create Date: 2026-12-27 12:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c4f8a21d9e3b'
down_revision: Union[str, Sequence[str], None] = '9350f2f4a3fa'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add per-tenant theme_id column."""
    op.add_column(
        'tenants',
        sa.Column(
            'theme_id',
            sa.String(length=64),
            nullable=False,
            server_default='artisan_base',
        ),
    )


def downgrade() -> None:
    """Remove per-tenant theme_id column."""
    op.drop_column('tenants', 'theme_id')
