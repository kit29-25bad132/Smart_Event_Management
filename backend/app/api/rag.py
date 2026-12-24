
import mimetypes
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models import User, KnowledgeDocument
from app.rag.chunking import DocumentParseError, extract_text
from app.rag.dependencies import (
    get_answer_generator,
    get_embedding_provider,
)
from app.rag.providers import RagProviderError
from app.rag.service import (
    answer_question,
    deactivate_document,
    ingest_document,
)
from app.schemas.knowledge import (
    KnowledgeAnswer,
    KnowledgeDocumentOut,
    KnowledgeQuestion,
)
from app.services.observability_service import record_audit, request_id_from

router = APIRouter(prefix="/api/rag", tags=["knowledge"])
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


@router.get("/documents", response_model=list[KnowledgeDocumentOut])
def list_documents(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(user)
    documents = db.scalars(select(KnowledgeDocument).order_by(KnowledgeDocument.source, KnowledgeDocument.version.desc())).all()
    return [KnowledgeDocumentOut(
        id=item.id, source=item.source, title=item.title, version=item.version,
        status=item.status, chunk_count=len(item.chunks),
    ) for item in documents]


@router.post(
    "/documents",
    response_model=KnowledgeDocumentOut,
    status_code=201,
)
async def upload_document(
    request: Request,
    file: Annotated[UploadFile, File()],
    source: Annotated[str, Form(min_length=1, max_length=500)],
    title: Annotated[str | None, Form(max_length=200)] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(user)

    if not file.filename:
        raise HTTPException(422, "A document filename is required")

    try:
        payload = await file.read(MAX_UPLOAD_BYTES + 1)
    finally:
        await file.close()

    if len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Document exceeds the 5 MiB upload limit")

    if not source.strip():
        raise HTTPException(422, "A document source is required")

    try:
        content = extract_text(file.filename, payload)
    except DocumentParseError as exc:
        raise HTTPException(422, str(exc)) from exc

    clean_title = (title or "").strip() or file.filename
    if len(clean_title) > 200:
        raise HTTPException(422, "Document title must be at most 200 characters")

    try:
        document = ingest_document(
            db,
            user,
            source=source.strip(),
            title=clean_title,
            mime_type=(
                file.content_type
                or mimetypes.guess_type(file.filename)[0]
                or "application/octet-stream"
            ),
            content=content,
            embedder=get_embedding_provider(),
        )
    except RagProviderError as exc:
        raise HTTPException(
            503,
            "The knowledge embedding provider failed",
        ) from exc

    record_audit(
        db,
        user=user,
        action="knowledge.upload",
        resource_type="knowledge_document",
        resource_id=document.id,
        request_id=request_id_from(request),
        details={
            "title": document.title,
            "chunk_count": len(document.chunks),
            "version": document.version,
        },
    )
    return KnowledgeDocumentOut(
        id=document.id,
        source=document.source,
        title=document.title,
        version=document.version,
        status=document.status,
        chunk_count=len(document.chunks),
    )


@router.delete(
    "/documents/{document_id}",
    response_model=KnowledgeDocumentOut,
)
def remove_document(
    document_id: UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(user)

    document = deactivate_document(db, document_id)
    record_audit(
        db,
        user=user,
        action="knowledge.deactivate",
        resource_type="knowledge_document",
        resource_id=document.id,
        request_id=request_id_from(request),
        details={"title": document.title},
    )

    return KnowledgeDocumentOut(
        id=document.id,
        source=document.source,
        title=document.title,
        version=document.version,
        status=document.status,
        chunk_count=len(document.chunks),
    )


@router.post("/ask", response_model=KnowledgeAnswer)
def ask_knowledge(
    request: KnowledgeQuestion,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        result = answer_question(
            db,
            request.question,
            embedder=get_embedding_provider(),
            generator=get_answer_generator(),
            minimum_similarity=get_settings().rag_min_similarity,
        )
    except RagProviderError as exc:
        raise HTTPException(
            503,
            "The knowledge assistant provider failed",
        ) from exc

    return KnowledgeAnswer(**result)
