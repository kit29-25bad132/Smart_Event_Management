"""Add Ollama vectors without changing or discarding legacy vectors.

This incoming, unapplied revision follows the integrated Phase 1-5 head.
"""
from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector

revision = "0005_ollama_vectors"
down_revision = "0004_avatar_text"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("knowledge_chunks", "embedding", existing_type=Vector(1536), nullable=True)
    op.add_column("knowledge_chunks", sa.Column("embedding_ollama", Vector(768), nullable=True))


def downgrade():
    raise NotImplementedError("Retain both embedding spaces; rollback requires a reviewed data migration.")
