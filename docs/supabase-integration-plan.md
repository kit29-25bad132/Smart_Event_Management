# Supabase PostgreSQL Integration Readiness Plan

## Scope and decision

This document records the readiness review for a future Supabase PostgreSQL
integration. It does not connect to Supabase, create a project, change the
schema, add Supabase credentials, alter application behavior, or implement
Phase 6.

The recommended first integration is **Supabase PostgreSQL as the backend's
managed PostgreSQL provider**. The frontend should continue to call FastAPI;
it should not receive a database URL, a service-role key, or direct database
access. The existing FastAPI authentication and authorization model remains
the application boundary unless a separate decision approves Supabase Auth.

## Current repository baseline

| Area | Current implementation | Readiness assessment |
|---|---|---|
| Application database | `DATABASE_URL` is read by `backend/app/core/config.py` and passed to a synchronous SQLAlchemy engine | Portable to PostgreSQL providers, but production SSL and pool settings are not explicit |
| Engine/pool | `create_engine(..., pool_pre_ping=True, pool_size=5, max_overflow=10)` in `backend/app/db/session.py` | Reasonable persistent-backend starting point; size must be checked against the chosen Supabase connection mode and deployment replica count |
| Sessions | `SessionLocal` with `autoflush=False`, `expire_on_commit=False`; `get_db()` closes each request session | Appropriate request-scoped pattern; service functions own commits and rollbacks |
| Migrations | Alembic chain `0001_initial_schema` → `0002_knowledge_rag` → `0003_application_persistence` → `0004_avatar_text` | Linear and reviewable; current head is `0004_avatar_text` |
| PostgreSQL driver | `psycopg[binary]` with SQLAlchemy 2.x | Suitable for direct or session-mode PostgreSQL connections |
| Vector support | `pgvector` Python package; `knowledge_chunks.embedding` is `Vector(1536)` | Requires the Supabase `vector` extension and an approved embedding model/dimension |
| Application health | `/api/ready` executes `SELECT 1` through the application engine | Useful deployment smoke check, but it does not verify migrations or vector availability |
| Test database | `TEST_DATABASE_URL` is read by the integration suite, not by `Settings` | Safely separated from application configuration; keep it local/ephemeral and never point it at Supabase |

The existing database design and test-isolation documents remain the detailed
references for domain rules and local execution:

- [database design](database/database-design.md)
- [database decisions](database/database-decisions.md)
- [database constraints and indexes](database/constraints-and-indexes.md)
- [PostgreSQL validation guide](backend/phase2-wsl-validation.md)
- [testing guide](backend/testing.md)

## SQLAlchemy engine, pooling, and session findings

The current synchronous engine is a good fit for the long-lived FastAPI
process used by this repository. `pool_pre_ping=True` helps recover stale
connections, and the request dependency closes sessions reliably. No
application code uses `create_all()`, which keeps schema ownership with
Alembic.

Before connecting to Supabase, the following decisions and changes are
required in a later implementation session:

1. Make TLS explicit for non-local databases. The production database URL or
   SQLAlchemy `connect_args` must require SSL, and certificate verification
   requirements must be agreed with the hosting environment.
2. Make pool values configurable rather than hard-coded. The effective
   connection budget is approximately `(pool_size + max_overflow) × backend
   replicas`, in addition to Supabase's server-side pool limits.
3. Add an explicit connection timeout and decide whether `pool_recycle` is
   needed for the selected hosting/network path.
4. Select the connection mode from the deployment topology:
   - a persistent backend with compatible IPv6/IPv4 access can use the direct
     connection;
   - an IPv4-only persistent backend should use Supabase shared pooler
     session mode;
   - transaction mode should be reserved for a deployment that has explicitly
     configured psycopg/SQLAlchemy for its limitations, including disabling
     prepared statements where required.
5. Keep Alembic migrations on a direct database connection. Do not run schema
   migrations through a transaction pooler.

Supabase documents direct connections for persistent backends and migrations,
shared pooler session mode for IPv4-only persistent backends, and transaction
mode for short-lived/serverless traffic. Its shared transaction pooler does
not support prepared statements or session state that outlives a transaction.
See [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)
and [pooling and limits](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits).

The registration and RAG services use transaction-scoped PostgreSQL features:
row locks, `pg_advisory_xact_lock`, and normal transactional commits. These
are compatible with PostgreSQL, but the advisory lock must remain transaction
scoped if a pooler is ever used. No session-level advisory lock, temporary
table, `LISTEN/NOTIFY`, or persistent cursor should be introduced without
revisiting the connection-mode decision.

## Alembic and migration compatibility review

The migration chain is linear and uses PostgreSQL-native types appropriately.
The following items require verification before any managed database is
considered ready:

| Revision | Review finding | Supabase action required |
|---|---|---|
| `0001_initial_schema` | Creates PostgreSQL enums, UUID columns, foreign keys, unique constraints, a functional lower-email index, and event/registration indexes. | Rehearse on a disposable PostgreSQL-compatible database and confirm the migration role can create types, tables, indexes, and constraints. |
| `0002_knowledge_rag` | Executes `CREATE EXTENSION IF NOT EXISTS vector` and creates `Vector(1536)` storage. | Enable/verify the `vector` extension with the approved Supabase role before migration. Confirm the extension schema is on the connection `search_path`, or make the type schema explicit in a separately approved migration change. Do not assume the local pgvector image and Supabase extension schema behave identically. |
| `0003_application_persistence` | Adds profile fields and application tables with foreign keys, uniqueness, and restrictive/cascading delete behavior. | Verify the intended retention behavior for saved events, feedback, notifications, tickets, and attendance before production use. |
| `0004_avatar_text` | Widens `users.avatar_url` from `varchar(2000)` to `text`. | Safe PostgreSQL type change; rehearse on a clone and confirm any existing data/constraints before applying remotely. |

Additional migration observations:

- The migrations currently target the default schema. A future decision must
  state whether application tables remain in `public` or move to a dedicated
  schema; do not mix schemas implicitly.
- The extension is enabled by an application migration. Managed-extension
  privileges should be verified first. If Supabase policy requires extension
  enablement outside the migration role, treat extension enablement as a
  controlled prerequisite and make the migration idempotent against that
  state.
- The vector dimension is coupled to `text-embedding-3-small` in
  `backend/app/rag/providers.py`. Changing embedding providers or dimensions
  requires an explicit data/versioning plan; it is not a connection-only
  change.
- No vector similarity index is currently created. The existing design
  correctly leaves HNSW/IVFFlat selection pending measurement. Do not add one
  as part of the database connection work.
- Downgrading `0002_knowledge_rag` removes its tables but intentionally does
  not drop the shared `vector` extension. That is safer for a managed database;
  extension lifecycle should not be coupled to one application revision.

Supabase's current documentation identifies the PostgreSQL extension name as
`vector`, supports enabling it through the Extensions page or SQL, and shows
vector columns under the `extensions` schema in examples. See the [Supabase
pgvector guide](https://supabase.com/docs/guides/database/extensions/pgvector).

### Migration ownership

The repository currently uses Alembic, not a `supabase/migrations` directory.
The next session must choose one authoritative migration history:

- **Recommended for this backend:** keep Alembic as the application schema
  source of truth and run it from controlled CI/operations using a direct
  connection; or
- adopt Supabase CLI migrations as the authoritative history only after an
  approved conversion/bridge plan.

Do not maintain independent Alembic and Supabase CLI histories for the same
tables. Supabase warns that changing a remote schema directly bypasses
migration history and can make later pushes fail. See [Supabase database
migrations](https://supabase.com/docs/guides/deployment/database-migrations).

## Environment variables and secret management

Committed examples are appropriately placeholder-only. Current backend
settings include `DATABASE_URL`, `JWT_SECRET_KEY`, Turnstile settings, agent
provider settings, RAG provider settings, and CORS origins. Optional provider
values are represented as `SecretStr`; the database URL itself is a normal
string and must never be printed or included in exception/report artifacts.

Required future controls:

- Store `DATABASE_URL`, its password, and the migration credential only in the
  deployment secret manager or an untracked local environment file.
- Use separate credentials for local, test, staging, and production. Do not
  reuse a Supabase database password in CI logs or local examples.
- Percent-encode reserved characters in database usernames/passwords when
  constructing URLs; prefer copying the provider-generated connection string
  and injecting it through secrets.
- Keep `TEST_DATABASE_URL` local/ephemeral. The integration suite intentionally
  rejects non-loopback hosts and the application database target.
- Keep JWT, Turnstile, RAG, and database secrets separate. The frontend may
  receive only public browser configuration such as a Turnstile site key.
- Prefer a least-privileged runtime database role and a separate migration
  role. The runtime role should not have DDL privileges after schema rollout.
- Do not introduce a Supabase `service_role` key into the frontend. If the
  Data API or Supabase client is ever introduced, design and verify RLS before
  exposing any table; the current architecture does not use that API.

## Automated test database isolation

The isolation guard in `backend/tests/test_integration_postgres.py` is a strong
local safety control. It requires `postgresql+psycopg`, `127.0.0.1:5434`, a
non-production-like database name, and a target distinct from the configured
application URL. Tests use unique records, transaction/savepoint fixtures,
and explicit cleanup for concurrency tests; they do not create or drop a
database.

That guard is intentionally incompatible with Supabase and should remain so.
The future CI/staging plan must instead provide a separate disposable local or
ephemeral PostgreSQL service for automated integration tests. Do not weaken the
guard just to run tests against a shared managed database. Add any broader
host support only with an explicit isolation proof, separate credentials, and
an environment-level opt-in.

Before a Supabase rollout, verify:

- migration tests run against a disposable local PostgreSQL/pgvector service;
- application tests never inherit `DATABASE_URL` when `TEST_DATABASE_URL` is
  missing or unsafe;
- staging smoke tests use staging-only data and credentials, not the test
  suite's destructive or rollback assumptions;
- production migrations are a controlled, one-at-a-time operation with a
  backup/rollback decision, not part of ordinary pytest execution.

## Proposed environment architecture

| Environment | Database | Connection owner | Migration policy | Data policy |
|---|---|---|---|---|
| Local development | Project Docker PostgreSQL 16 with pgvector; current configurable host port `5435` | Developer `.env` | Developer runs Alembic locally after reviewing the target | Disposable/sample data only |
| Automated tests | Separate project Docker PostgreSQL 16 with pgvector; current configurable host port `5434` | Test process only | Apply `alembic upgrade head` to the isolated test database before the run | Unique test records, rollback/cleanup; never Supabase |
| Staging | Separate Supabase project | Staging secret manager | CI/approved operator runs the authoritative migration history using direct access | Synthetic or explicitly approved staging data |
| Production | Separate Supabase project | Production secret manager | One controlled deployment path; direct connection for migrations, staged verification, and recorded migration revision | Real data, backups/PITR and an approved recovery procedure |

In every environment, the browser talks to the FastAPI service. Only the
backend reaches PostgreSQL. Local and test ports remain configurable through
the existing Compose variables; the managed environments should use provider
connection strings rather than committed host/port assumptions.

## Supabase connectivity and security risks

1. **Wrong connection mode:** transaction pooling can fail with prepared
   statements or session-dependent behavior. Prefer direct/session mode for
   the current persistent synchronous backend until measured otherwise.
2. **Missing TLS:** the current connection configuration does not enforce SSL.
   A production Supabase URL must require encrypted transport and the chosen
   certificate-verification policy.
3. **Pool exhaustion:** the local pool allows up to 15 connections per backend
   process before replica multiplication. Set a documented global budget and
   observe connection usage.
4. **Extension privilege/schema mismatch:** `vector` enablement and the
   unqualified `Vector(1536)` type need a non-production rehearsal.
5. **Migration drift:** direct Dashboard edits or a second migration system
   can desynchronize history. Keep one owner and prohibit unrecorded remote
   schema changes.
6. **Authorization boundary confusion:** Supabase PostgreSQL does not replace
   the current FastAPI RBAC. Never expose the database to the browser or treat
   RLS as implemented until policies are designed and tested.
7. **Secret leakage:** complete connection strings can appear in logs,
   tracebacks, CI output, screenshots, or copied Alembic commands. Redact host
   metadata and never log passwords, tokens, or URLs containing credentials.
8. **Network/IP mismatch:** Supabase direct connectivity may require IPv6 or
   an IPv4 add-on; the shared pooler is the IPv4 fallback. Confirm the hosting
   network before choosing the URL.
9. **RAG data residency and provider coupling:** knowledge documents are stored
   as content plus embeddings and may be sent to external providers. Provider,
   retention, residency, deletion, and dimension decisions remain prerequisites
   for production RAG data.

## Checklist for the next development session

### Decisions and prerequisites

- [ ] Confirm that the scope is database hosting only; do not add Supabase
      Auth, Data API, Storage, or Realtime without a separate design decision.
- [ ] Approve staging and production project ownership, region, retention,
      backup/PITR, network access, and data classification.
- [ ] Select the single migration authority: retain Alembic or approve a
      deliberate Supabase CLI migration bridge.
- [ ] Choose the runtime connection mode from the actual backend deployment
      network and replica model.
- [ ] Define runtime and migration roles, privileges, and secret-manager
      locations.

### Non-production rehearsal

- [ ] Confirm the worktree and branch before any change; preserve `main`.
- [ ] Start only the project-local PostgreSQL/pgvector services and verify
      database isolation.
- [ ] Run `alembic history`, `alembic heads`, and `alembic current`; confirm
      the expected head is `0004_avatar_text`.
- [ ] Run `alembic upgrade head` and downgrade/upgrade rehearsal only against a
      disposable local database.
- [ ] Verify `vector` is installed, its schema is resolvable, and a
      `Vector(1536)` column can be created and queried.
- [ ] Run the full backend suite with a distinct local `TEST_DATABASE_URL`.
- [ ] Add a migration smoke test for the managed-provider connection options
      without using a real Supabase credential.

### Staging integration

- [ ] Create or use the approved staging project without production data.
- [ ] Enable/verify `vector` through the approved Supabase mechanism.
- [ ] Store the staging URL and secrets out of Git and CI output.
- [ ] Apply the authoritative migrations through the direct migration path;
      record the applied revision and extension/schema facts.
- [ ] Start the backend with staging-only configuration and verify `/api/health`,
      `/api/ready`, OpenAPI, authentication, registration capacity locking,
      cancellation, ticket/attendance, and RAG failure behavior.
- [ ] Inspect pool usage, transaction duration, lock waits, migration logs,
      and redaction behavior.
- [ ] Validate backup/recovery and the rollback decision before production.

### Production gate

- [ ] Obtain owner/security approval for project, region, credentials,
      network, backups, RLS/Data API posture, and migration window.
- [ ] Confirm no test, local, or staging URL is present in production secrets.
- [ ] Apply migrations once through the approved operator/CI path and verify
      Alembic revision, extension, indexes, and readiness.
- [ ] Deploy the backend with a bounded pool budget and explicit TLS.
- [ ] Run read-only and one controlled write smoke test, then monitor errors,
      pool saturation, lock waits, and application latency.
- [ ] Record the connection mode, migration revision, and recovery outcome;
      do not commit credentials or connection strings.

## Documentation consistency findings

This plan avoids copying the existing setup and architecture documents. A
later documentation cleanup should address these specific stale references:

- `docs/backend/database-setup.md` still names only `0001_initial_schema`
  instead of the current migration head.
- `docs/backend/phase2-wsl-validation.md` and portions of
  `docs/TEAMMATE_SETUP_MANUAL.md` describe the historical 18-test/`0001`
  baseline; the current repository has later migrations and a larger test
  suite. Historical audit reports should remain labeled historical rather than
  silently rewritten.
- `docs/database/database-decisions.md` and
  `docs/architecture/architecture-decisions.md` correctly leave provider,
  vector-index, hosting, and retention decisions pending; the next session
  should update those decisions only after owner approval.

## Review conclusion

The repository is PostgreSQL-compatible and structurally ready for a controlled
Supabase evaluation, but it is not yet production-ready for a Supabase cutover
without the connectivity, extension, migration-ownership, TLS, role, pool,
backup, and staging checks above. No Supabase connection or database change was
made during this review.
