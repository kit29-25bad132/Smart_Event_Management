"""Fill missing Ollama vectors while retaining documents and legacy vectors.

Usage: uv run python -m scripts.reembed_knowledge <document UUID> [...]
Apply the forward migration and verify the configured provider before use.
Each document is committed atomically; failed embedding leaves it unchanged.
"""
import argparse
from uuid import UUID
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models import KnowledgeChunk, KnowledgeDocument
from app.rag.dependencies import get_embedding_provider


def reembed_document(db, document_id, provider):
    document = db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.id == document_id).with_for_update())
    if document is None:
        raise ValueError('Knowledge document not found')
    chunks = list(db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.document_id == document_id, KnowledgeChunk.embedding.is_(None)).order_by(KnowledgeChunk.chunk_index).with_for_update()))
    vectors = provider.embed_documents([chunk.content for chunk in chunks])
    if len(vectors) != len(chunks):
        raise ValueError('Incomplete embedding batch')
    for chunk, vector in zip(chunks, vectors, strict=True):
        chunk.embedding = vector
    db.commit()
    return len(chunks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('document_ids', nargs='+', type=UUID)
    args = parser.parse_args()
    provider = get_embedding_provider()
    for document_id in args.document_ids:
        with SessionLocal() as db:
            try:
                count = reembed_document(db, document_id, provider)
            except Exception:
                db.rollback()
                raise
        print(f'{document_id}: added {count} Ollama vectors; legacy vectors retained')


if __name__ == '__main__':
    main()
