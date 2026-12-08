from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from typing import Annotated


class KnowledgeDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source: str
    title: str
    version: int
    status: str
    chunk_count: int


class KnowledgeQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=2000),
    ]


class KnowledgeCitation(BaseModel):
    document_id: UUID
    source: str
    title: str
    version: int
    chunk_index: int
    excerpt: str


class KnowledgeAnswer(BaseModel):
    answer: str
    citations: list[KnowledgeCitation] = Field(default_factory=list)
    insufficient_evidence: bool
