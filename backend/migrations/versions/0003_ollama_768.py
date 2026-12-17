from alembic import op


revision = "0003_ollama_768"
down_revision = "0002_knowledge_rag"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        "ALTER TABLE knowledge_chunks "
        "ALTER COLUMN embedding TYPE vector(768) "
        "USING embedding::vector(768)"
    )


def downgrade():
    raise NotImplementedError(
        "Cannot safely restore 1536-dimensional embeddings automatically."
    )
