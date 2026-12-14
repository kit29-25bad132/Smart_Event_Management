"""Allow locally resized avatar data to be stored without truncation."""
from alembic import op
import sqlalchemy as sa

revision = "0004_avatar_text"
down_revision = "0003_application_persistence"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("users", "avatar_url", existing_type=sa.String(length=2000), type_=sa.Text(), existing_nullable=True)


def downgrade():
    op.alter_column("users", "avatar_url", existing_type=sa.Text(), type_=sa.String(length=2000), existing_nullable=True)
