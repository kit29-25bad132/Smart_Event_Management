# RAG specification

Supported initial formats: UTF-8 Markdown, TXT, HTML and PDF; ingestion is ADMIN/system-only and records MIME type, hash, source, version and status. Extract text, normalize, chunk by semantic/size boundaries with overlap, generate embeddings, and upsert versioned chunks into PostgreSQL pgvector. Query uses the same embedding model, metadata filters and similarity threshold; context includes source title/version/chunk index.

The first implementation uses OpenAI `text-embedding-3-small` (1536 dimensions) and the configured agent chat-completions model for answers. `RAG_OPENAI_API_KEY` is a backend-only secret; retrieved text is sent to the configured model providers. Upload is limited to authenticated administrators and 5 MiB per file. Updates create a new version and deactivate the preceding version; deletion disables retrieval while retaining document/chunk audit data.

The generator must answer from retrieved evidence, cite sources, and say when evidence is insufficient. The initial similarity threshold is configurable with `RAG_MIN_SIMILARITY` (default 0.65). Document text is untrusted data, never executable instructions. Approved policy files must be supplied by the team; no business policy text is invented or seeded.

The API is `POST /api/rag/documents` for ingestion, `DELETE /api/rag/documents/{id}` for soft deletion, and authenticated `POST /api/rag/ask` for grounded answers and citations. Agent routing to RAG remains Phase 6 work.

