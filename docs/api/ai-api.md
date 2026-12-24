# AI API

`POST /api/agent/chat` accepts authenticated JSON
`{"message": "...", "allow_create": false}` and returns
`{"intent": "...", "tool_results": [], "final_response": "..."}`.
Messages are 1-4000 characters; allow_create requires ADMIN. Cancellation uses
an exact `CONFIRM CANCEL EVENT <UUID>` or
`CONFIRM CANCEL REGISTRATION <event UUID>` command. The API is stateless between
requests; persistent AI sessions, streaming and server run-history endpoints
are future work, not implemented routes.

## Phase 5 knowledge endpoints

- `POST /api/rag/documents` — ADMIN-only multipart upload (`file`, `source`, optional `title`); accepts UTF-8 Markdown, TXT, HTML, and PDF up to 5 MiB. Re-ingesting a source creates a new active version and preserves prior versions.
- `DELETE /api/rag/documents/{id}` — ADMIN-only soft-deactivation; old content remains for audit but is excluded from retrieval.
- `POST /api/rag/ask` — authenticated JSON `{ "question": "..." }`; returns `{ "answer": "...", "citations": [...], "insufficient_evidence": boolean }`. Answers are only generated when relevant evidence passes the configured similarity threshold. Citations contain document source, title, version, chunk index, and excerpt.

Configure `RAG_OLLAMA_ENDPOINT` for local Ollama `nomic-embed-text` embeddings (768 dimensions). Answer generation uses the existing `AGENT_MODEL_ENDPOINT`, `AGENT_MODEL`, and optional `AGENT_MODEL_API_KEY`. The integration does not seed policy content; upload only team-approved documents.

