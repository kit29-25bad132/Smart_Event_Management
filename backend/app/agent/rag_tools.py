
"""RAG policy retrieval tool for the event agent."""

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import User
from app.rag.dependencies import (
    get_answer_generator,
    get_embedding_provider,
)
from app.rag.service import answer_question


class PolicyQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=3, max_length=4000)


def execute_policy_question(
    db: Session,
    user: User,
    arguments: PolicyQuestion,
) -> dict:
    """Retrieve relevant policy documents and answer with verified citations."""

    return answer_question(
        db,
        arguments.question,
        embedder=get_embedding_provider(),
        generator=get_answer_generator(),
        minimum_similarity=get_settings().rag_min_similarity,
    )


POLICY_TOOL = (
    PolicyQuestion,
    execute_policy_question,
    "Answer questions about event policies using uploaded knowledge documents. "
    "Use this tool for policy and knowledge questions, not event transactions.",
)
