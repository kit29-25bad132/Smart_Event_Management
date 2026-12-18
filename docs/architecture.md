# Architecture

The application uses Next.js/TypeScript, FastAPI, PostgreSQL and pgvector.
Authenticated API routes call business services for events, venues, registrations,
tickets, attendance, profiles, saved events, feedback and notifications.

The bounded LangGraph assistant selects schema-validated tools. Identity comes
from JWT authentication, never model arguments. Administrators manage events;
participants manage their own registrations. Cancellation requires an exact
confirmation command. RAG embeds approved documents and questions with local
Ollama nomic-embed-text, retrieves active chunks and validates citation labels.
A separate chat-completions provider selects tools and generates policy answers.
Retrieved prose is never supplied to the business selector during hybrid flows.

See [Phase 6 integration](phase6-integration.md) and the
[validation report](PHASE6_INTEGRATION_REPORT.md) for current limitations.
