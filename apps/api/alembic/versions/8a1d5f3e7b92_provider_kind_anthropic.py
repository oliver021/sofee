"""provider kind anthropic

Revision ID: 8a1d5f3e7b92
Revises: 4c7e9a2b1f60
Create Date: 2026-11-14 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = '8a1d5f3e7b92'
down_revision: Union[str, Sequence[str], None] = '4c7e9a2b1f60'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # El valor nuevo no se puede usar en la misma transacción que lo crea.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE provider_kind ADD VALUE IF NOT EXISTS 'anthropic'")


def downgrade() -> None:
    """Downgrade schema."""
    # Postgres no permite quitar un valor de un enum; sin filas que lo usen es inocuo dejarlo.
    pass
