import hashlib
import re
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models import KnowledgeChunk, KnowledgeDocument, User
from app.rag.chunking import split_into_chunks
from app.rag.providers import RagProviderError


INSUFFICIENT_EVIDENCE = (
    "The knowledge documents do not provide enough information to answer that."
)
MINIMUM_SIMILARITY = 0.65
MAX_CHUNK_CHARS = 1200
CHUNK_OVERLAP = 150
LEXICAL_MINIMUM = 0.15


def _lexical_similarity(question: str, content: str) -> float:
    """Small lexical recall signal for paraphrases missed by vector thresholding."""
    terms = set(re.findall(r"[a-z0-9]{3,}", question.lower()))
    if not terms:
        return 0.0
    content_terms = set(re.findall(r"[a-z0-9]{3,}", content.lower()))
    return len(terms & content_terms) / len(terms)


def _lock_source(db: Session, source: str) -> None:
    key = int.from_bytes(
        hashlib.blake2b(source.encode("utf-8"), digest_size=8).digest(),
        byteorder="big",
        signed=True,
    )
    db.execute(select(func.pg_advisory_xact_lock(key)))


def ingest_document(
    db: Session,
    user: User,
    *,
    source: str,
    title: str,
    mime_type: str,
    content: str,
    embedder,
) -> KnowledgeDocument:
    chunks = split_into_chunks(
        content,
        max_chars=MAX_CHUNK_CHARS,
        overlap=CHUNK_OVERLAP,
    )
    if not chunks:
        raise HTTPException(422, "The document contains no extractable text")

    embeddings = embedder.embed_documents(chunks)
    if len(embeddings) != len(chunks):
        raise RagProviderError("Embedding provider returned an incomplete batch")

    try:
        _lock_source(db, source)
        latest = db.scalar(
            select(KnowledgeDocument)
            .where(KnowledgeDocument.source == source)
            .order_by(KnowledgeDocument.version.desc())
            .limit(1)
            .with_for_update()
        )
        version = latest.version + 1 if latest else 1
        if latest:
            db.execute(
                update(KnowledgeDocument)
                .where(KnowledgeDocument.source == source)
                .values(status="SUPERSEDED", is_active=False)
            )

        document = KnowledgeDocument(
            source=source,
            title=title,
            version=version,
            mime_type=mime_type,
            content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest(),
            content=content,
            status="ACTIVE",
            is_active=True,
            uploaded_by=user.id,
        )
        db.add(document)
        db.flush()
        db.add_all(
            KnowledgeChunk(
                document_id=document.id,
                chunk_index=index,
                content=chunk,
                embedding=embedding,
            )
            for index, (chunk, embedding) in enumerate(
                zip(chunks, embeddings, strict=True)
            )
        )
        db.commit()
        db.refresh(document)
        return document
    except Exception:
        db.rollback()
        raise


def deactivate_document(db: Session, document_id: UUID) -> KnowledgeDocument:
    document = db.scalar(
        select(KnowledgeDocument)
        .where(KnowledgeDocument.id == document_id)
        .with_for_update()
    )
    if not document:
        raise HTTPException(404, "Knowledge document not found")
    document.status = "INACTIVE"
    document.is_active = False
    try:
        db.commit()
        db.refresh(document)
        return document
    except Exception:
        db.rollback()
        raise


def retrieve(
    db: Session,
    question: str,
    *,
    embedder,
    limit: int = 5,
    minimum_similarity: float = MINIMUM_SIMILARITY,
) -> list[dict]:
    query_vector = embedder.embed_query(question)
    distance = KnowledgeChunk.embedding.cosine_distance(query_vector)
    rows = db.execute(
        select(KnowledgeChunk, KnowledgeDocument, distance.label("distance"))
        .join(KnowledgeDocument, KnowledgeChunk.document_id == KnowledgeDocument.id)
        .where(KnowledgeDocument.is_active.is_(True), KnowledgeChunk.embedding.is_not(None))
        .order_by(distance)
        .limit(limit)
    ).all()

    matches = []
    for chunk, document, cosine_distance in rows:
        similarity = 1 - float(cosine_distance)
        lexical_similarity = _lexical_similarity(question, chunk.content)
        if similarity < minimum_similarity and lexical_similarity < LEXICAL_MINIMUM:
            continue
        matches.append(
            {
                "document_id": document.id,
                "source": document.source,
                "title": document.title,
                "version": document.version,
                "chunk_index": chunk.chunk_index,
                "content": chunk.content,
                "similarity": similarity,
                "lexical_similarity": lexical_similarity,
                "ranking_score": max(similarity, lexical_similarity),
            }
        )
    return sorted(matches, key=lambda item: item["ranking_score"], reverse=True)


def answer_question(
    db: Session,
    question: str,
    *,
    embedder,
    generator,
    minimum_similarity: float = MINIMUM_SIMILARITY,
) -> dict:
    matches = retrieve(
        db,
        question,
        embedder=embedder,
        minimum_similarity=minimum_similarity,
    )
    if not matches:
        return {
            "answer": INSUFFICIENT_EVIDENCE,
            "citations": [],
            "insufficient_evidence": True,
        }
    if generator is None:
        raise RagProviderError("Answer model is not configured")

    labels = {
        f"S{index}": match
        for index, match in enumerate(matches, start=1)
    }
    evidence = [
        {"label": f"[{label}]", "text": match["content"]}
        for label, match in labels.items()
    ]
    answer = generator.generate(question, evidence)
    cited_labels = set(re.findall(r"\[S\d+\]", answer))
    allowed_labels = {f"[{label}]" for label in labels}
    transaction_claim = re.search(
        r"\b(registration|booking|payment|refund)\s+(?:(?:is|was|has been)\s+)?"
        r"(successful|confirmed|completed|processed)\b|"
        r"\bsuccessfully\s+(registered|booked|cancelled|canceled)\b|"
        r"\b(?:you|I)\s+(?:are|am|have)\s+(?:now\s+)?(?:registered|booked)\b",
        answer, re.IGNORECASE,
    )
    insufficiency_claim = re.search(
        r"\b(insufficient evidence|not enough information|does not provide|doesn't provide|no information about)\b",
        answer,
        re.IGNORECASE,
    )
    if transaction_claim or insufficiency_claim or not cited_labels or not cited_labels.issubset(allowed_labels):
        return {
            "answer": INSUFFICIENT_EVIDENCE,
            "citations": [],
            "insufficient_evidence": True,
        }

    citations = [
        {
            "document_id": labels[label[1:-1]]["document_id"],
            "source": labels[label[1:-1]]["source"],
            "title": labels[label[1:-1]]["title"],
            "version": labels[label[1:-1]]["version"],
            "chunk_index": labels[label[1:-1]]["chunk_index"],
            "excerpt": labels[label[1:-1]]["content"],
        }
        for label in sorted(cited_labels)
    ]
    return {
        "answer": answer,
        "citations": citations,
        "insufficient_evidence": False,
    }
