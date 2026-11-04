# Debo Engineering Ticket Backlog

This document contains the canonical engineering ticket backlog covering foundational implementation phases. Every ticket follows our normative Definition of Done (`docs/planning/DEFINITION-OF-DONE.md`).

---

# DEBO-0001 — Monorepo Root & Workspace Setup

Status: [ ]
Priority: P0

## Goal
Initialize clean Bun monorepo workspace configuration with Turborepo task pipeline.

## Context
Debo requires structured workspaces for `apps/*` and `packages/*` with shared scripts and topological pipeline caching.

## Dependencies
None (Phase 1 bootstrap).

## Acceptance Criteria
- `package.json` defines workspaces for `apps/*` and `packages/*`.
- `turbo.json` configures `build`, `test`, `lint`, and `typecheck` tasks with output caching.
- `bun install` completes without warnings or errors.

## Security
No external third-party dependencies with copyleft or non-permissive licenses.

## Tests
- Verify `bun run build` runs topological pipeline.
- Verify cached runs complete in $< 100\text{ms}$.

## Documentation
Update `PROJECT_STATUS.md` with commit hash.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0002 — Base TypeScript Configuration & Biome Linting

Status: [ ]
Priority: P0

## Goal
Establish strict, shared TypeScript configurations and Biome linting rules.

## Context
To prevent `any` evasions and maintain strict type safety, all packages must inherit from a common base tsconfig.

## Dependencies
DEBO-0001.

## Acceptance Criteria
- `packages/config/tsconfig.base.json` created with `strict: true`, `noImplicitAny: true`, `exactOptionalPropertyTypes: true`.
- `biome.json` configured for unified formatting and linting.
- Root script `bun run typecheck` checks all workspaces in parallel.

## Security
Zero runtime security impact; static analysis enforcement.

## Tests
- Run `bun run typecheck` across all empty workspace stubs.

## Documentation
`docs/engineering/dependencies.md` updated.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0003 — Neon DB Connection & Drizzle ORM Setup

Status: [ ]
Priority: P0

## Goal
Create `@debo/db` package with Drizzle ORM client connecting to Neon Serverless PostgreSQL.

## Context
Neon PostgreSQL is the canonical source of truth for business data and tenancy.

## Dependencies
DEBO-0001, DEBO-0002.

## Acceptance Criteria
- Drizzle client initialized using `@neondatabase/serverless` connection pooler.
- `drizzle.config.ts` configured for migrations directory.
- Environment variable `DATABASE_URL` validated using Zod.

## Security
SSL mode required; connection credentials injected via secure environment variables.

## Tests
- Connection smoke test against live or Testcontainers PostgreSQL instance.

## Documentation
`docs/contracts/` references updated.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0004 — Core Tenancy Schemas (User, Workspace, Member)

Status: [ ]
Priority: P0

## Goal
Define relational Drizzle schemas for `User`, `Workspace`, `WorkspaceMember`, `Permission`, and `AuditLog`.

## Context
Implements the multi-tenant data hierarchy specified in `docs/data-model/entities.md` and `docs/data-model/tenancy.md`.

## Dependencies
DEBO-0003.

## Acceptance Criteria
- Drizzle schema files created with ULID primary keys.
- Foreign key constraints enforce `workspace_id` referencing `workspaces.id` with `ON DELETE CASCADE`.
- Audit timestamps (`createdAt`, `updatedAt`) present on all tables.
- Migration generated via `drizzle-kit generate`.

## Security
Unconditional non-null `workspace_id` enforced on all workspace-scoped tables.

## Tests
- Schema unit tests verifying foreign key cascades and unique constraints.

## Documentation
`docs/data-model/entities.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0005 — Authentication Middleware & Session Verification

Status: [ ]
Priority: P0

## Goal
Implement `@debo/auth` session verification resolving `(userId, workspaceId, role)` context.

## Context
All API route handlers and server actions require verified tenant identity before executing business logic. The current generic cookie path is not verified correctly: Better Auth 1.7.7 issues the primary session cookie through `setSignedCookie`, and the pinned better-call 1.4.0 serializes `<raw-session-token>.<HMAC-signature>`; `DeboAuthMiddleware.resolveSessionIdentity()` only URL-decodes the cookie and compares the signed string to raw `user_sessions.token`. `resolveBrowserSessionTenantContext()` delegates to that resolver, and `POST /api/workspaces/switch` still uses it. The route-specific `GET /api/workspaces` helper correctly calls `auth.api.getSession({ headers, query: { disableCookieCache: true } })`, but that does not fix the generic path.

## Dependencies
DEBO-0004.

## Acceptance Criteria
- Browser session cookies MUST be verified through Better Auth `auth.api.getSession({ headers, query: { disableCookieCache: true } })`; cookie presence is only a routing hint.
- The resolver MUST derive `sessionId` and `userId` only from the verified Better Auth result, then resolve exactly one current canonical workspace membership and its database-owned role.
- The generic `resolveTenantContext()` and `resolveBrowserSessionTenantContext()` paths, including `POST /api/workspaces/switch`, MUST use the same verified browser-session path; no route may compare the signed cookie wire value directly with raw `user_sessions.token`.
- Preserve the explicit API-key and OAuth bearer policies; unsupported credentials MUST NOT become session identity.
- Unauthenticated, expired, revoked, tampered, mismatched, or unavailable sessions fail closed with the appropriate 401/503 response.

## Security
Non-LLM authorization authority; CSRF token validation on mutating endpoints.

## Tests
- Unit tests for valid, expired, and forged JWT tokens.

## Documentation
`docs/security/README.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0006 — Cloudflare R2 Client & Pre-Signed URL Generator

Status: [ ]
Priority: P0

## Goal
Create `@debo/storage` package providing S3-compatible, immutable, tenant-scoped pre-signed upload and download URLs for Cloudflare R2.

## Context
R2 is the canonical, immutable raw-source store under ADR-0010. The accepted ADR's decision says cryptographically random object keys and uses the ambiguous placeholder `fileHash`; it does not define a SHA-256 content-addressed path. The current storage spec and key acceptance criteria below prescribe SHA-256 content addressing, so the key-path choice conflicts with the accepted ADR and is blocked until an accepted superseding/clarifying ADR chooses random per-source identity or deterministic SHA-256 identity. Do not implement or migrate the key path from this ticket alone. SHA-256 byte-integrity verification, conditional create and replay protection remain required whichever identity is chosen.

## Dependencies
DEBO-0001, DEBO-0002.

## Acceptance Criteria
**ADR gate:** The key-format criteria below are a target only; do not implement or mark the key path complete until an accepted superseding/clarifying ADR resolves ADR-0010. The independent R2 client, private access, conditional-create and byte-integrity work may proceed without selecting the path identity.
- S3 client initialized using AWS SDK v3 with Cloudflare R2 endpoint.
- `buildSourceStorageKey(workspaceId, sourceId, sha256Hex)` accepts only a 64-character lowercase SHA-256 hex digest and returns `workspaces/${workspaceId}/sources/${sourceId}/${sha256Hex}`; the original filename is metadata, never part of the object key.
- `isSourceStorageKeyFor` validates the exact workspace/source namespace and digest segment; it rejects filename-based, traversal, extra-path, malformed, or mismatched keys.
- `R2StorageService.getSignedUploadUrl` returns a maximum-900-second PUT capability that binds the expected content type and a conditional create (`If-None-Match: *`, or an equivalent primitive proven against the selected R2 API). The signed request MUST NOT permit a second PUT to overwrite an existing object.
- `R2StorageService.getSignedDownloadUrl` is called only after canonical source/workspace lookup and exact key validation by the authorized service boundary.
- The expected SHA-256 is an untrusted client hint until the uploaded object bytes are independently verified; a source MUST NOT be accepted or processed before the actual object digest matches.
- If conditional creation or byte-integrity verification cannot be proven against the configured R2 API, direct presigned PUT MUST remain disabled/fail closed.

## Security
Zero public bucket access. Presigned URLs are bearer capabilities and may be reused until expiry; a short TTL alone does not make a PUT immutable. Never let a reusable URL overwrite an accepted raw source. Do not trust filenames or client-provided hashes as proof of object identity. Preserve workspace/source binding and a maximum 900-second TTL.

## Tests
- Unit tests for strict digest parsing, content-addressed key generation, exact tenant/source validation, and same-name/different-content keys.
- Verify that the PUT signature includes the expected content type and conditional-create header.
- Disposable-R2 integration test proves first PUT succeeds, URL replay/overwrite fails, and mismatched uploaded bytes are rejected before source acceptance.
- Verify that download signing rejects invalid or mismatched persisted keys at the authorized service boundary.

## Documentation
`docs/specs/storage-spec.md` and `docs/contracts/http-api.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---
# DEBO-0007 — Source & Media Relational Ingestion Tables

Status: [ ]
Priority: P0

## Goal
Define Drizzle schemas for `Source`, `Document`, and `Media` in `@debo/db`.

## Context
Provides tracking for file uploads, processing statuses (`PENDING`, `PROCESSING`, `INDEXED`, `FAILED`), and layout structures.

## Dependencies
DEBO-0004, DEBO-0006.

## Acceptance Criteria
- Drizzle schema and migrations implement `Source`, `Document`, `Media`, and canonical `SourceChunk` entities matching `docs/data-model/entities.md`; the current schema has only `sources` and `source_chunks`.
- Source status values MUST preserve the canonical lifecycle `PENDING -> PROCESSING -> INDEXED -> FAILED -> DELETED` (lowercase database representation is acceptable); `ready` MUST NOT be an undocumented alias for `indexed`, and the deleted state/transition must be represented.
- Every source-owned child relation MUST enforce same-workspace ancestry with composite foreign keys or equivalent database constraints. Independent FKs to `sources.id` and `workspaces.id` are insufficient. Include source_chunks and ensure source-linked memories/citations/journal rows cannot reference a source or chunk from another workspace.
- Citation chunk binding MUST also prove that the referenced chunk belongs to the cited source.
- Existing rows MUST be audited for mismatched source/workspace relationships before constraints are added; migration MUST fail closed or require explicit reconciliation rather than silently reassigning tenant data.
- Migration generated with complete snapshot ancestry and applied cleanly against a disposable PostgreSQL fixture.

## Security
Every source/document/media/chunk relation MUST preserve the canonical workspace boundary at the database layer; application query filters are additional controls, not substitutes. `workspace_id` foreign keys and indexes remain mandatory.

## Tests
- CRUD integration tests for Source, Document, Media, and SourceChunk records.
- PostgreSQL negative tests prove that cross-workspace source/chunk, memory/source, citation/source/chunk, and journal/source combinations are rejected.
- Lifecycle transition tests cover pending, processing, indexed, failed, and deleted states.
- Migration tests cover populated databases, duplicate/mismatched legacy rows, rollback, and snapshot ancestry.

## Documentation
`docs/data-model/entities.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0008 — Memory Provider Interface & Types

Status: [ ]
Priority: P0

## Goal
Define the vendor-neutral `MemoryProvider` TypeScript interface in `@debo/memory`.

## Context
Decouples Debo's agent reasoning from specific vector databases per ADR-0003 and `docs/contracts/memory-provider.md`.

## Dependencies
DEBO-0001, DEBO-0002.

## Acceptance Criteria
- Interface defines `remember`, `search`, `recall`, `profile`, `update`, `forget`.
- Zod schemas validate all input parameters and return types.
- Mock implementation `MockMemoryProvider` created for local unit testing.

## Security
`workspaceId` is a non-optional parameter on every method.

## Tests
- Type checking tests verifying adapter contract conformance.

## Documentation
`docs/contracts/memory-provider.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0009 — Supermemory Client Adapter Integration

Status: [ ]
Priority: P0

## Goal
Implement `SupermemoryAdapter` in `@debo/memory` connecting to the Supermemory API/engine.

## Context
Executes vector indexing, semantic search, and metadata filtering using our primary memory platform.

## Dependencies
DEBO-0008.

## Acceptance Criteria
- Adapter implements `MemoryProvider` completely.
- `remember()` writes chunks with source IDs and tags.
- `search()` returns normalized similarity scores and source foreign keys.
- Error handling maps 429/500 errors to typed `ProviderTimeoutError` / `RateLimitError`.

## Security
Tenant isolation: `workspace_id` passed in all request metadata filters.

## Tests
- Integration tests against mock or staging Supermemory endpoint.

## Documentation
`docs/research/supermemory.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0010 — Hybrid Search & BM25 Keyword Retrieval

Status: [ ]
Priority: P0

## Goal
Combine Supermemory dense vector retrieval with PostgreSQL BM25 full-text keyword search in `@debo/memory`.

## Context
Guarantees exact-match recall for acronyms, phone numbers, and code identifiers alongside semantic conceptual search.

## Dependencies
DEBO-0004, DEBO-0009.

## Acceptance Criteria
- PostgreSQL `tsvector` generated for all memory content chunks.
- Reciprocal Rank Fusion (RRF) algorithm merges vector and keyword result lists.
- Query latency $< 200\text{ms}$ on 50,000 memory records.

## Security
PostgreSQL query parameterized to prevent SQL injection.

## Tests
- Unit test for RRF ranking logic on synthetic conflicting scores.

## Documentation
`docs/memory/README.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0011 — Automated Memory Benchmark Test Harness

Status: [ ]
Priority: P0

## Goal
Build the automated test harness executing the 7 benchmark tracks in `docs/evals/memory/benchmark-suite.md`.

## Context
Ensures continuous empirical evaluation of retrieval accuracy, temporal reasoning, and tenant privacy.

## Dependencies
DEBO-0010.

## Acceptance Criteria
- Script `bun run eval:memory` executes queries against fixture datasets.
- Calculates Recall@5, nDCG@10, and Citation Accuracy.
- Emits structured JSON summary and fails CI if thresholds are breached.

## Security
Includes 10,000 synthetic cross-tenant query probes (0.00% leakage threshold).

## Tests
- Self-test of evaluation runner on intentional failure fixtures.

## Documentation
`docs/evals/memory/benchmark-suite.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0012 — LangGraph Agent Graph Compilation (AskDebo)

Status: [ ]
Priority: P0

## Goal
Compile the stateful `AskDebo` reasoning graph in `@debo/agent` using LangGraph JS.

## Context
Powers intent classification, context building, answer generation, and action proposals per ADR-0004.

## Dependencies
DEBO-0008, DEBO-0010.

## Acceptance Criteria
- State channels defined via Zod annotations matching `docs/contracts/agent-state.md`.
- Graph nodes: `classify_intent`, `retrieve_memory`, `generate_answer`, `validate_citations`.
- Supports real-time streaming of tokens and node transitions.

## Security
Recursion limit capped at 25 steps; model prompts isolated from untrusted input strings.

## Tests
- Unit tests executing graph nodes with mock LLM responses.

## Documentation
`docs/agents/orchestration.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0013 — Deterministic Citation Validation Node

Status: [ ]
Priority: P0

## Goal
Implement the `validate_citations` node in `@debo/agent`.

## Context
Enforces Debo's zero-hallucination tolerance by verifying that every generated citation marker points to authentic evidence.

## Dependencies
DEBO-0012.

## Acceptance Criteria
- Parses all `[^chunkId]` references in the generated text.
- Strips citations to chunk IDs not present in the retrieved context.
- Generates typed `Citation` records with exact quote snippets and R2 preview URLs.

## Security
Prevents forged citation injections.

## Tests
- Unit tests verifying stripping of hallucinated chunk IDs and preservation of authentic citations.

## Documentation
`docs/memory/source-grounding.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0014 — Drizzle Checkpointer for Agent State

Status: [ ]
Priority: P0

## Goal
Implement a PostgreSQL state checkpointer for LangGraph using Drizzle ORM in `@debo/agent`.

## Context
Enables time-travel debugging, graph resumption after human approvals, and fault tolerance across worker restarts.

## Dependencies
DEBO-0004, DEBO-0012.

## Acceptance Criteria
- Checkpointer implements LangGraph `BaseCheckpointSaver`.
- Writes state snapshots to `agent_runs` and checkpoint tables.
- Supports `getTuple` and `put` operations.

## Security
Checkpoints partitioned by `thread_id`, `workspace_id`, and `user_id`; every read/write requires current canonical membership. Thread registration/update and checkpoint append must recheck membership in the final SQL mutation or a transaction with proven serialization against revocation; a preflight SELECT is insufficient.

## Tests
- Checkpoint write/restore roundtrip, restart, thread-collision and cross-tenant tests.
- Revoke membership after preflight but before append; prove no thread/checkpoint mutation commits after revocation.

## Documentation
`docs/agents/orchestration.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0015 — AG-UI Streaming Protocol Route Handler

Status: [ ]
Priority: P0

## Goal
Implement the Server-Sent Events (SSE) streaming API handler `/api/chat/ask` in `apps/web`.

## Context
Transfers real-time tokens, citations, and approval requests from LangGraph to the frontend per ADR-0006.

## Dependencies
DEBO-0005, DEBO-0012.

## Acceptance Criteria
- Route streams standard AG-UI events (`intent_classified`, `token`, `citation`, `approval_required`).
- Handles client abort signals cleanly by terminating downstream LLM requests.
- Closes stream with `event: done`.

## Security
Session authentication validated before stream initiation.

## Tests
- Route handler integration test asserting SSE event sequence.

## Documentation
`docs/contracts/http-api.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0016 — Editorial Design Tokens & Radix UI Components

Status: [ ]
Priority: P0

## Goal
Build the calm editorial component library in `@debo/ui`.

## Context
Implements Debo's visual identity using Radix UI primitives and Tailwind CSS tokens, eliminating AI slop.

## Dependencies
DEBO-0001, DEBO-0002.

## Acceptance Criteria
- Tailwind configuration includes tokens from `docs/design-system/tokens.md`.
- Components created: `Button`, `Card`, `Dialog`, `Input`, `Drawer`, `CitationBadge`.
- Zero cumulative layout shift (CLS) during streaming text rendering.

## Security
All text inputs sanitized against XSS.

## Tests
- Component accessibility tests (axe-core / testing-library).

## Documentation
`docs/design-system/README.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0017 — Interactive Citation Preview Drawer

Status: [ ]
Priority: P0

## Goal
Build the citation drawer component in `apps/web`.

## Context
Clicking a citation marker in a response must open the source document at the exact highlighted sentence.

## Dependencies
DEBO-0013, DEBO-0016.

## Acceptance Criteria
- Drawer slides in smoothly from the right viewport boundary upon citation click.
- Displays source title, timestamp, exact quote, and bounding-box coordinates on PDF.
- Action button opens full raw document in Source Viewer.

## Security
PDF preview URL uses time-limited signed URL.

## Tests
- Playwright component test for citation click interaction.

## Documentation
`docs/specs/ui-spec.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0018 — Composio Core Integration & Action Gateway

Status: [ ]
Priority: P1

## Goal
Build `@debo/connectors` package integrating Composio action execution.

## Context
Allows agents to execute real-world tool calls (Google Calendar, Gmail, GitHub) per ADR-0008.

## Dependencies
DEBO-0004.

## Acceptance Criteria
- Wraps `@composio/core` with typed `ActionConnector` interface.
- Maps Composio tools into LangGraph tool schemas.
- Enforces Connector Ownership Rule: zero raw tokens stored in Debo DB.

## Security
Tool invocation verifies active connection status and tenant ownership.

## Tests
- Mock tool execution test for Google Calendar event creation.

## Documentation
`docs/connectors/strategy.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0019 — Human-in-the-Loop Approval Interruption Node

Status: [ ]
Priority: P1

## Goal
Implement approval gating in LangGraph for Tier 2 and Tier 3 actions.

## Context
Guarantees that agents cannot execute external mutations or destructive deletions without human consent.

## Dependencies
DEBO-0014, DEBO-0018.

## Acceptance Criteria
- Action proposal creates an `Approval` record with `PENDING` status only after deterministic server authorization and durable persistence.
- Approval issuance derives `agentRunId` from server-owned graph/workflow context and verifies exact workspace/user/thread binding; never accept a caller-supplied run ID. The current approval column is free text and has no FK to a canonical durable run record.
- Graph pauses using `interrupt()` and resumes only from the canonical persisted checkpoint after a valid decision.
- API endpoint `POST /api/approvals/{id}/resolve` resumes graph with user decision.
- A single server-owned action registry binds each approved tool to its actual handler, strict runtime schema, risk tier, role/connection policy, stable idempotency semantics and durable ambiguous-result reconciliation. A boolean such as `idempotentExecutorRegistered: true` is not proof that a real executor is registered.
- The approval service atomically consumes the canonical record before dispatch; the executor receives only persisted arguments and the stable idempotency key. No policy may be enabled unless its handler is present in the same registry and passes provider retry/reconciliation gates.

## Security
Approval records and envelopes are cryptographically bound to the canonical approval and expire no more than 15 minutes after issuance; one-time atomic consumption and real idempotent execution remain separate acceptance gates.

## Tests
- Integration test: verify graph pauses and resumes only upon approval grant.
- Reject a policy that asserts `idempotentExecutorRegistered: true` without a matching registered handler or strict schema.
- Prove policy risk/role/connection metadata cannot drift from the executor registry.
- Reject caller-supplied, unknown, cross-workspace, cross-user or thread-mismatched run IDs.
- Verify one-time consumption, concurrent replay, provider timeout/unknown-result recovery, durable idempotency and no duplicate side effects after restart.

## Documentation
`docs/agents/permissions.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0020 — Trigger.dev 4.x Project Setup & Task Runner

Status: [ ]
Priority: P0

## Goal
Configure `@debo/workflows` with the Trigger.dev 4.x SDK and local development runner.

## Context
Provides durable execution for long-running ingestion jobs per ADR-0005.

## Dependencies
DEBO-0001, DEBO-0002.

## Acceptance Criteria
- `trigger.config.ts` initialized in `@debo/workflows` using the supported Trigger.dev 4.x configuration and task APIs.
- Local dev runner `bun run dev:workflows` tunnels tasks successfully.
- Base task definition with retry policies and exponential backoff.

## Security
Trigger API keys injected via encrypted secret store.

## Tests
- Smoke test executing a dummy durable task.

## Documentation
`docs/workflows/README.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0021 — Background Document Ingestion Pipeline Task

Status: [ ]
Priority: P0

## Goal
Author the `ingestSourceTask` in `@debo/workflows`.

## Context
Orchestrates file download from R2, dispatch to Docling, chunking, and memory indexing.

## Dependencies
DEBO-0006, DEBO-0007, DEBO-0009, DEBO-0020.

## Acceptance Criteria
- Triggered by a versioned `source.created` event with a bounded payload and mandatory idempotency key.
- Before processing, resolve the canonical source row by `sourceId`, verify its `workspaceId`, owner/actor, active workspace membership, lifecycle state, and exact R2 storage key; event `workspaceId`/`userId` values are assertions and MUST NOT establish authority.
- Dispatches to the Docling worker; receives parsed markdown and authentic source coordinates.
- Chunks text into semantic paragraphs and generates vector embeddings through the canonical source/chunk/outbox path.
- Updates `Source.status` to `INDEXED` only after durable artifacts and canonical rows are committed.

## Security
Fails gracefully on malformed files with compensation cleanup. A shared internal worker bearer authenticates the service caller only; it does not authorize arbitrary tenant/source claims. Revalidate current membership and source/connection ownership before side effects. Do not expose global run records by idempotency key alone.

## Tests
- Pipeline test on a sample 5-page PDF document.
- Forged workspace/user IDs, mismatched source/workspace, missing or revoked membership, replayed idempotency key, and cross-tenant run-inspection tests against the durable adapter.

## Documentation
`docs/contracts/document-worker.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0022 — Official MCP Server Implementation (`apps/mcp`)

Status: [ ]
Priority: P0

## Goal
Implement the official MCP TypeScript SDK v2 in `apps/mcp` for the pinned MCP 2026-07-28 modern protocol, with remote Streamable HTTP and local stdio transports.

## Context
ADR-0007 and `docs/specs/mcp-spec.md` select the official SDK v2 and MCP 2026-07-28. The current custom `DeboMcpServer` is not protocol-conformant: it labels a legacy `initialize` handler as 2026-07-28, has no `server/discover`, ignores modern standard routing headers, and exposes no stdio transport. Neither MCP package manifest nor `bun.lock` currently contains the official SDK. Existing tests assert the retired `initialize` handshake and therefore do not prove modern interoperability.

The official 2026-07-28 revision is stateless: it removes `initialize`/`initialized` and `Mcp-Session-Id`; requests carry per-request metadata, and Streamable HTTP uses `MCP-Protocol-Version`, `Mcp-Method`, and applicable `Mcp-Name` headers. The official SDK v2 serving entries are `createMcpHandler(factory)` for HTTP and `serveStdio(factory)` for stdio. A hand-constructed SDK server defaults to the legacy era unless the modern serving entry is explicitly selected.

Primary references rechecked 2026-11-02:
- https://blog.modelcontextprotocol.io/posts/2026-07-28/
- https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md

## Dependencies
DEBO-0004, DEBO-0008.

## Acceptance Criteria
- Use the accepted official `@modelcontextprotocol/server` v2 package. The remote entry MUST use `createMcpHandler(factory)` (or a documented official equivalent) and create request-scoped server instances; local stdio MUST use `serveStdio(factory)`. Do not substitute another hand-written JSON-RPC transport.
- Serve MCP 2026-07-28 as the modern stateless protocol. Modern requests MUST NOT require or emit `initialize`, `notifications/initialized`, or `Mcp-Session-Id`. The modern method registry MUST NOT expose legacy-only `ping`.
- Implement `server/discover` for capability discovery and emit the SDK/spec-required server identity metadata. A modern-only pinned client MUST interoperate without falling back to the 2025 handshake.
- Validate the modern per-request `_meta` envelope and standard Streamable HTTP headers. Require `MCP-Protocol-Version` and `Mcp-Method` on modern request POSTs; require `Mcp-Name` for methods whose body binds a tool name, resource URI, or task identifier. Header values MUST agree with the JSON-RPC body. Mismatch MUST return HTTP 400 with JSON-RPC `-32020` (`HeaderMismatch`) before dispatch.
- Emit `ttlMs` and `cacheScope` on cacheable `tools/list`, `prompts/list`, `resources/list`, and `resources/read` results. Use conservative defaults unless a reviewed cache policy is configured.
- Follow modern notification semantics: do not implement the retired client-to-server notification handshake; any accepted modern notification POST MUST return HTTP 202 with an empty body, never a JSON-RPC response.
- Preserve POST-only `/mcp` behavior; GET and DELETE MUST return 405 with `Allow: POST`. Keep `/health` separate.
- Preserve Debo's canonical auth resolver, exact-one current membership requirement, API-key scope checks at discovery and dispatch, tenant-scoped data queries, output bounds, untrusted-source delimiters, safe source previews, generic errors, no-store/nosniff headers, 1 MiB actual streamed-body limit, authentication before body parsing, and fail-closed write/destructive tools.
- Retain only explicitly reviewed legacy compatibility if required. Legacy traffic MUST be negotiated/detected by the official SDK and tested separately; it MUST NOT be advertised or recorded as 2026-07-28 modern behavior.
- Production ingress MUST enforce shared/edge rate limits in addition to the process-local bounded limiter. Do not treat the in-memory limiter as a global quota.

## Security
The official SDK is the protocol boundary, not the authorization authority. Resolve every request to a verified Debo principal and current canonical membership before tool/resource dispatch. Never trust client `_meta`, `Mcp-Name`, or other routing headers as identity or permission. Validate header/body agreement before dispatch, preserve workspace scoping, and keep all write tools disabled until the approval ledger and real idempotent executor are verified.

## Tests
- Exercise modern HTTP in-process using `createMcpHandler` and the official `StreamableHTTPClientTransport`; include a client pinned to 2026-07-28 and an auto-negotiating client.
- Prove modern requests work without `initialize` and without a session header; prove `server/discover` returns the supported capabilities and modern server identity metadata.
- Reject missing/malformed/mismatched `MCP-Protocol-Version`, `Mcp-Method`, and applicable `Mcp-Name` before dispatch with the specified 400 / `-32020` behavior.
- Verify cache hints on every cacheable list/read response.
- Verify notification POST behavior is HTTP 202 with no body and that legacy-only `initialize`/`ping` are not dispatched as modern methods.
- Spawn the stdio server through `serveStdio(factory)` and run official SDK client interoperability tests.
- Preserve auth, API-key scope, duplicate-membership denial, cross-workspace isolation, source-preview storage-key checks, body-size/auth-before-parse, rate-limit, generic-error, and disabled-write-tool regression coverage.
- Run the pinned official SDK compatibility suite and repository test/typecheck/lint/build gates; add protocol conformance evidence to the exact main SHA. Mock-only tests do not replace official client/server interoperability.

## Documentation
`docs/adr/ADR-0007-mcp.md`, `docs/specs/mcp-spec.md`, `docs/contracts/mcp.md`, `docs/research/mcp-sdk.md`, and the production completion checklist MUST remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD

# DEBO-0023 — Standard Memory & Source MCP Tools

Status: [ ]
Priority: P0

## Goal
Implement the 21 standard tools in `apps/mcp` matching `docs/mcp/tools-taxonomy.md`.

## Context
Provides full read, recall, search, task creation, and decision logging tools over MCP.

## Dependencies
DEBO-0022.

## Acceptance Criteria
- Tools: `debo_search_memory`, `debo_recall`, `debo_get_source`, `debo_create_task`, etc.
- All tools validate parameters with Zod.
- Outputs enclosed in `<source_data>` tags to prevent indirect prompt injection.

## Security
Non-LLM authority: permission scopes checked before tool dispatch.

## Tests
- Unit test for each tool handler asserting schema compliance.

## Documentation
`docs/mcp/tools-taxonomy.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0024 — MCP Apps Sandboxed Decision Canvas

Status: [ ]
Priority: P2

## Goal
Deliver interactive UI frames for decisions and citations into external host agent canvases.

## Context
Implements MCP Apps specification in `docs/mcp/mcp-apps.md`.

## Dependencies
DEBO-0022.

## Acceptance Criteria
- Exposes `ui://debo/decisions/{id}/canvas` resource.
- Renders sandboxed HTML/CSS decision tree with citation highlights.
- Zero external script dependencies.

## Security
Strict iframe sandboxing without access to parent DOM.

## Tests
- Render test in simulated MCP App container.

## Documentation
`docs/mcp/mcp-apps.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0025 — Python Document Worker Container (Docling OCR)

Status: [ ]
Priority: P0

## Goal
Build the isolated `apps/document-worker` service on the accepted Python 3.12 CPU baseline with Docling as the primary document-layout engine.

## Context
The accepted ADR-0011, system overview, and document-worker contract select Python 3.12 and Docling. The current Dockerfile uses `python:3.12-slim-bookworm`; the former Python 3.11 and mandatory CPU/CUDA dual-image wording in this ticket was stale. CUDA is not an accepted requirement and must not be added without a new ADR.

The current implementation has open pre-enable security and provenance gaps:
- Body-bearing FastAPI routes use route-level `Depends(verify_bearer_token)`; FastAPI parses JSON/multipart bodies before resolving route dependencies.
- The Docling path can return an `ExtractionResult` with zero chunks, and the HTTP routes return `COMPLETED` without checking usable chunks.
- The pypdf/text/regex paths and missing-Docling-provenance path can emit estimated or generic bounding boxes; the regex fallback can emit the placeholder `Document content extracted.`.
- The readiness secret validator accepts internal whitespace even though Bearer parsing splits on whitespace.
- Parser exceptions are returned verbatim in HTTP error details.

These behaviors conflict with sections 8–11 of `docs/contracts/document-worker.md`. The existing production-completion checklist already records these gates; this ticket now carries them in the canonical backlog.

## Dependencies
DEBO-0001.

## Acceptance Criteria
- Provide the internal FastAPI service and the `POST /jobs/parse` contract. Keep `/jobs/parse` fail-closed with HTTP 503 until SSRF-resistant R2 download/redirect/IP validation, tenant-bound storage-key verification, idempotency, and durable derived-artifact writes are implemented.
- Use Docling as the primary parser per ADR-0011. The production grounded path must not silently downgrade to pypdf or regex extraction when Docling fails or is unavailable.
- Return `COMPLETED` only when at least one non-empty structured chunk has authentic source-specific provenance. Zero-item Docling output, whitespace-only input, empty extraction, or missing provenance must return a typed failure such as `NO_EXTRACTABLE_CONTENT` or `PROVENANCE_UNAVAILABLE`.
- Never synthesize `Document content extracted.`, generic bounding boxes, estimated PDF coordinates, or guessed artifact URLs. A non-Docling fallback may be used only as explicitly `UNGROUNDED` data excluded from factual synthesis, or must fail closed.
- Preserve actual page/block/bounding-box or other source-specific locations required by `docs/memory/source-grounding.md`; normalize Docling coordinate conventions without inventing coordinates.
- Run on the accepted Python 3.12 CPU container baseline. Do not add a CUDA image/runtime requirement without an accepted ADR.
- The outer ASGI boundary MUST validate the internal Bearer credential before FastAPI reads/decodes JSON, calls `request.form()`, parses multipart data, or performs Pydantic validation. Route-level `Depends(verify_bearer_token)` alone is insufficient.
- Enforce actual streamed byte limits at the ASGI boundary for JSON and multipart bodies, including multipart framing. Content-Length is only an early-rejection hint. Unauthorized oversized/malformed requests must be rejected without consuming/parsing their bodies.
- Use one strict secret validator for readiness and request authentication: at least 32 UTF-8 bytes, no whitespace, and exactly representable as one Bearer credential. Readiness must return 503 for any secret that authentication would reject.
- Return stable sanitized error codes and correlation IDs. Never expose raw exception messages, stack traces, filesystem paths, credentials, upstream URLs, or internal runtime details; redact diagnostics before server-side logging.
- Preserve zero public ingress and private Docker-network communication. Workspace/source IDs in a request are data, not proof of tenant identity; the trusted dispatcher must bind them to the canonical source/workspace before persistence or artifact publication.

## Security
No public ingress; private service-to-service authentication is mandatory but does not replace canonical tenant/source binding by the trusted dispatcher. Preserve bounded streaming, pre-parse authentication, SSRF resistance, source provenance, sanitized errors, and fail-closed behavior.

## Tests
- Prove unauthorized malformed and oversized JSON/multipart requests are rejected before body parsing; prove authenticated requests cannot exceed actual streamed byte budgets.
- Prove readiness and authentication reject the same invalid secrets, including secrets containing spaces, tabs, or newlines.
- Test zero-item Docling output, whitespace-only text, empty PDFs, missing page/block provenance, and unavailable Docling; none may return grounded `COMPLETED`.
- Assert no placeholder text, generic/estimated coordinates, or synthetic artifact URLs can be emitted as grounded output.
- Test sanitized client errors and redacted server diagnostics.
- Run real Docling fixtures for multi-column text, tables, page coordinates, and reading order; compare extracted chunks and provenance to reviewed fixtures.
- Verify the CPU Docker build, non-root execution, readiness/auth parity, resource bounds, and private-network deployment configuration.
- Keep `/jobs/parse` returning typed 503 until real R2 download and durable artifact persistence are implemented and integration-tested.

## Documentation
`docs/adr/ADR-0011-document-processing.md`, `docs/contracts/document-worker.md`, `docs/memory/source-grounding.md`, and the production completion checklist must remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD

# DEBO-0026 — OpenTelemetry Distributed Tracing & LangSmith Setup

Status: [ ]
Priority: P1

## Goal
Configure unified distributed tracing across Web, LangGraph, and PostgreSQL.

## Context
Provides observability into token costs, agent reasoning trees, and retrieval latency per ADR-0013.

## Dependencies
DEBO-0005, DEBO-0012.

## Acceptance Criteria
- OpenTelemetry SDK instruments HTTP requests and Drizzle DB queries.
- LangSmith tracing captures all LangGraph runs and model prompt templates.
- Canonical correlation IDs (`traceId`, `requestId`, `workspaceId`) propagated across all logs.

## Security
No customer memory text or secrets serialized into unencrypted external trace spans.

## Tests
- Trace emission verification test.

## Documentation
`docs/architecture/system-overview.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0027 — Multi-Tenant Security & 10,000-Probe Audit Suite

Status: [ ]
Priority: P0

## Goal
Build the security verification test suite executing 10,000 synthetic cross-tenant query probes.

## Context
Verifies that multi-tenant isolation is mathematically airtight before public launch.

## Dependencies
DEBO-0004, DEBO-0010, DEBO-0022.

## Acceptance Criteria
- Test script provisions at least 5 distinct workspaces with overlapping mock memories, sources, connectors, and workflow/run records.
- Generates 10,000 aggressive cross-tenant probes across memory search, source lookup, worker event ingestion, run inspection, connector access, and checkpoint/workflow reads.
- Include credential-mutation probes for API-key create/rotate and OAuth-client register/delete with missing/duplicate membership rows and concurrent role changes. Each final SQL mutation must enforce exact-one canonical membership cardinality plus the operation-specific role predicate; preflight reads or an EXISTS match alone are insufficient. Reconcile duplicates and verify UNIQUE(workspace_id,user_id) against disposable PostgreSQL before enabling the paths.
- Include forged event `workspaceId`/`userId`, source/connection mismatch, revoked membership, guessed idempotency keys, and key-only run lookup attempts.
- **Zero records or private outputs leaked (0.00% leakage rate)**; any leak fails the test immediately.

## Security
P0 blocking test gate for all production releases. Internal service authentication MUST NOT be treated as tenant authorization; all worker events and run records require canonical tenant/actor binding.

## Tests
- Automated execution in CI with PostgreSQL-backed authorization and cross-tenant run-ledger fixtures.
- Attempt mismatched source/workspace and source/chunk/citation parent-child references; database constraints must reject every cross-tenant association.

## Documentation
`docs/security/threat-model.md` verified.

## Implementation Commit
TBD

## Verification Commit
TBD
---

# DEBO-0028 — Atomic Workspace Member Invitation & Role Grant Policy

Status: [ ]
Priority: P1

## Goal
Make workspace invitations and member creation safe against stale authorization, role escalation, duplicate rows, and concurrent plan-quota races.

## Context
`DeboWorkspaceService.inviteWorkspaceMember()` currently trusts `ctx.role`, accepts any `TenantRole`, performs separate plan/member-count/target-user/duplicate-membership reads, and then inserts a membership without rechecking the inviter in the mutation. The workspace-member schema has no lifecycle/status field even though the entity contract defines `INVITED -> ACTIVE -> REVOKED`. The method is exported, but no invitation route is currently exposed; do not expose one until this ticket is verified.

## Dependencies
DEBO-0004, DEBO-0005.

## Acceptance Criteria
- Reconcile the `WorkspaceMember` lifecycle contract with the schema; persist and enforce invitation/active/revoked state, or formally supersede the lifecycle contract before implementation.
- Derive inviter identity from the verified server context and require exactly one current `(workspace_id,user_id)` membership with the required owner/admin capability in the same atomic mutation that creates the member row. A caller-supplied `TenantContext.role` or preflight SELECT alone MUST NOT authorize the write.
- Define an explicit server-owned role-grant matrix. Reject missing/ambiguous policy and reject target roles not grantable by the actor; no implicit admin-to-owner escalation.
- Preserve single-member personal workspaces and reject invitations to them.
- Validate target-user eligibility and prevent duplicate `(workspace_id,user_id)` membership rows with a database unique constraint after reconciling existing duplicates.
- Reserve the canonical workspace member quota atomically with the insert; concurrent requests MUST NOT exceed the plan limit, and failed inserts MUST NOT consume quota.
- Do not expose a member-invitation API route until the service boundary and tests pass.

## Security
Recheck current membership and role at the mutation boundary; preserve tenant isolation, role hierarchy, CSRF/origin controls, and non-LLM authorization. No client-supplied user/workspace identity or role may override verified context or the server-owned grant policy.

## Tests
- Valid owner/admin grants under the approved matrix; admin-to-owner denial unless explicitly authorized.
- Stale, revoked, downgraded, missing, and duplicate inviter memberships fail closed.
- Personal-workspace invitations are denied.
- Missing/inactive target user and duplicate membership are rejected.
- Concurrent invitations at and above the member quota cannot over-allocate or create duplicate rows.
- Invitation lifecycle transitions are enforced; PostgreSQL migration/uniqueness/concurrency tests run against the pinned Neon-compatible path.

## Documentation
`docs/specs/security-spec.md`, `docs/data-model/entities.md`, `docs/data-model/tenancy.md`, and `docs/operations/production-completion-checklist.md` remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0029 — Canonical Journal-to-Memory Projection & Outbox

Status: [ ]
Priority: P1

## Goal
Make journal content, canonical source/chunk/memory provenance, and Supermemory's derived index consistent across create, update, retry, and eventual deletion.

## Context
The journal API currently commits journal_entries in Neon and then calls Supermemory separately. A provider failure can return an error after the journal commit; retry generates a new journal ID. PUT creates a new provider memory only for non-empty submitted text and does not update/forget the prior provider record, so edits and content clearing can leave stale indexed text. The route does not create canonical Source/SourceChunk rows. Memory has no chunkId, memories.source_id is nullable, and retrieval uses a provider memory ID as the citation chunk ID. This conflicts with ADR-0003, the memory specification, and Neon/R2/provider ownership rules. Source review on 2026-11-04 confirmed that journal GET/list/update/delete repository paths were workspace-scoped rather than user-scoped. Main commit 0f57203f2b58315dc413676b7c8c5f407649af6e now requires canonical user_id alongside workspace_id in get/list/update/delete predicates and adds SQL-generation regression coverage; the tests are authored but NOT RUN. This closes the direct cross-member repository path, but team-workspace journal semantics and the broader canonical source/chunk/memory projection/outbox remain unresolved; DEBO-0029 remains open. `JournalRepository.createEntry()` also accepts `sourceId` without checking its workspace, while `journal_entries.source_id` is only a simple FK to `sources.id`; the normative data spec requires same-workspace source ancestry.

## Dependencies
DEBO-0007, DEBO-0009, DEBO-0013, DEBO-0020.

## Acceptance Criteria
- Define a canonical mapping from each journal entry to a Neon Source, one or more SourceChunk rows, and canonical Memory rows; persist source/chunk IDs and workspace/user provenance. Add the required chunk relationship and explicit ungrounded state to the domain/schema contract without treating provider IDs as canonical IDs.
- Atomically persist the journal mutation, canonical provenance/memory metadata, and a versioned outbox event using one Neon-compatible SQL statement/CTE or a transaction with proven rollback semantics. Do not call Supermemory inline after the canonical commit.
- Dispatch outbox events through the accepted durable workflow boundary with stable operation/idempotency identity, bounded retries, dead-letter visibility, replay/reconciliation, and observable indexing status.
- Persist the provider record ID mapping against the canonical memory ID. Provider indexing, update, and forget operations must be idempotent; do not assume undocumented provider idempotency support.
- On journal content edits, update/supersede the same canonical derived memory and provider index without leaving the old text searchable. When content is cleared, invalidate the prior memory and enqueue provider deletion. A retry after a committed journal write must not create a second journal/source/chunk/memory projection.
- Keep journal DELETE at HTTP 501 until the server-owned approval and verified deletion executor exist. When deletion is enabled, tombstone canonical records and enqueue provider/R2 erasure through an idempotent, auditable workflow.
- Resolve every provider search hit to its canonical Neon memory/source/chunk record before exposing it to the agent. Citations must reference canonical source_chunks.id, verify same-workspace source ancestry, and never use a Supermemory document ID as a chunk ID.
- Enforce database-level workspace-consistent relationships among Source, SourceChunk, Memory, and Citation rows; a memory/citation workspace MUST match its source and chunk, and a citation chunk MUST belong to its cited source.
- Resolve team-workspace journal visibility before enabling sensitive journaling: default to personal-workspace-only or enforce the exact canonical `user_id` predicate in list/get/update; if workspace-shared semantics are chosen, explicitly disclose that behavior in the UI and test cross-member read/update boundaries. Personal workspaces remain strictly single-member.
- Enforce database-level same-workspace ancestry for `journal_entries.source_id`: use a composite `(workspace_id, source_id)` foreign key to a unique `(workspace_id, id)` source key, or an equivalent atomic insert constraint that proves the source belongs to the same workspace. `JournalRepository.createEntry()` must not accept a cross-workspace source reference.

## Security
Neon remains canonical for business state and provenance; R2 remains canonical for raw files; Supermemory remains derived retrieval state. Preserve workspace isolation, current membership checks, privacy deletion guarantees, exact source provenance, and fail-closed provider errors. Do not expose a success response that claims provider indexing completed when only an outbox event was persisted.

## Tests
- Inject provider failure after canonical commit; verify the API/outbox state is unambiguous and retry does not duplicate journal/source/chunk/memory records.
- Verify repeated outbox delivery is idempotent across process restart and concurrent workers.
- Update journal text, clear it, and verify old provider content is no longer searchable after the documented completion state.
- Verify provider-ID mapping, canonical source/chunk ancestry, quote offsets and citation IDs.
- Test cross-workspace, team-user visibility, malformed provider responses, deletion failure/retry and reconciliation.

## Documentation
docs/specs/memory-spec.md, docs/contracts/memory-provider.md, docs/architecture/system-overview.md, docs/operations/production-completion-checklist.md, and the memory evaluation plan remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD

---

# DEBO-0030 — OAuth Consent-Generation-Bound Codes & Refresh Rotation

Status: [ ]
Priority: P1

## Goal
Prevent authorization codes and refresh-token rotations from crossing a user's explicit OAuth consent generations.

## Context
The current oauth_authorization_codes schema has no consent_id. CreateAuthorizationCodeParams and both authorization-route call sites omit the consent row ID. Code consumption checks the code, client, redirect URI, PKCE and expiry but not the consent generation; issueTokens() then resolves whichever consent row is current. A code issued under a revoked consent generation can therefore be exchanged after the same scopes are re-granted. Refresh rotation has a second gap: refreshTokens() checks the old token's consent ID, consumes the old row in one UPDATE, then calls issueTokens(), which reselects the current consent ID. A revoke/regrant between consumption and replacement insertion can mint under the newer generation.

## Dependencies
DEBO-0003, DEBO-0004, DEBO-0005.

## Acceptance Criteria
- Add a non-null consent_id binding to each authorization-code row, backed by a database foreign key that invalidates unredeemed codes when the exact consent generation is revoked. Reconcile the migration chain and Drizzle snapshot before applying schema changes.
- GET authorization MUST capture the exact current consent row ID; POST consent MUST retain the ID returned by the grant operation. OAuthCodeService.createAuthorizationCode() MUST require that ID and MUST NOT create a code without a current canonical consent.
- Code consumption MUST atomically verify the exact consent ID and that the same row still grants every requested scope while consuming the unexpired, unused code. A code from an earlier generation MUST fail after revoke/regrant even when scopes are identical.
- Code exchange MUST pass the consumed code's consent ID into token issuance. issueTokens() MUST accept an expected consent ID and MUST NOT silently substitute a newer row.
- Refresh rotation MUST bind the replacement to the original token row's consent ID. Consume the old refresh row and insert the replacement row in one Neon-compatible conditional SQL statement/CTE; a newer consent generation MUST never be substituted after preflight or consumption.
- If the atomic rotation statement fails, neither the old token consumption nor the replacement insertion may commit. Preserve the existing single-winner behavior for concurrent refresh replay.
- Preserve client authentication, exact client ID, redirect URI, PKCE S256, scope subset, workspace/user membership, token hash-only storage, expiry and RFC 7009 revocation boundaries.

## Security
Consent revocation is a generation change, not merely a scope comparison. A code or refresh token authorized by an earlier consent ID MUST remain invalid after re-consent, even when the granted scope set is identical. No stale credential may inherit a later grant.

## Tests
- Create an authorization code under consent A; revoke A and re-grant identical scopes as consent B; code redemption MUST fail.
- Race code redemption against consent revocation; no token may be issued without the exact original consent ID.
- Pause refresh after preflight/consume, revoke consent A, grant B, then resume; no replacement token may be minted under B.
- Inject a replacement-insert failure; the old refresh token MUST remain unconsumed if the atomic statement rolls back.
- Run concurrent refresh replay against PostgreSQL; exactly one complete old-consume/new-insert pair may commit.
- Run migration/backfill and FK cascade tests against the pinned Neon-compatible PostgreSQL path.

## Documentation
docs/specs/security-spec.md, docs/architecture/oauth2-provider.md, docs/operations/production-completion-checklist.md, and the OAuth provider tests remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD


# DEBO-0031 — Current-Role Authorization for Workspace Credential Metadata Listings

Status: [ ]
Priority: P2

## Goal
Ensure workspace-wide API-key and OAuth-client metadata listing is authorized against current canonical ownership/membership at the database query boundary.

## Context
`DeboApiKeyService.listApiKeys()` now includes an exact-one membership predicate and a current owner/admin authority predicate in the SQL selection. Its request-time role controls an additional response filter but cannot widen rows selected by SQL. The service still lacks an explicit member-or-higher guard for direct viewer/guest calls, and PostgreSQL revocation-ordering tests have not run. `GET /api/oauth/clients` remains incomplete: the route maps a request-time owner/admin role to ownerUserId = undefined; `OAuthClientService.listClients()` treats an omitted owner filter as workspace-wide visibility and queries only workspace/optional owner without current membership. A role downgrade/revocation between route resolution and query can retain workspace-wide metadata visibility. Both services are exported; caller-supplied broad filters must not grant visibility. Responses exclude API-key hashes/plaintext and OAuth client secretHash. No live race has been reproduced.

## Dependencies
DEBO-0003, DEBO-0004, DEBO-0005.

## Acceptance Criteria
- Replace role-only API-key listing visibility with an actor-aware service API. The query MUST derive current workspace-owner/admin authority from canonical ownership and/or exactly one current owner/admin membership in the same SQL statement or a transaction with proven locking/serialization semantics.
- If the actor is not a current workspace owner/admin, the query MUST restrict API-key rows to the authenticated actor's canonical `reference_id`. Viewer/guest roles MUST be denied. Missing or duplicate membership MUST fail closed when membership is the authority. A caller-supplied `TenantContext.role` MUST NOT widen the query.
- Replace `OAuthClientService.listClients(workspaceId, ownerUserId?)` with an actor-aware listing boundary. An omitted `ownerUserId` MUST NOT itself authorize workspace-wide enumeration. The database query MUST verify current owner/admin authority; ordinary members may list only clients whose canonical `ownerUserId` matches the authenticated actor.
- Preserve canonical workspace predicates, the accepted workspace-owner semantics, exact-one membership behavior, member-owned visibility, viewer/guest denial, no-store/nosniff headers, and exclusion of API-key hashes/plaintext and OAuth `secretHash`.
- Keep route-level role checks as early rejection only; the database query remains the authoritative visibility boundary.
- Add tests for role downgrade/revocation between context resolution and query, forged service contexts, omitted-owner-filter calls, missing/duplicate memberships, member-owned listing, cross-workspace isolation, and secret/hash non-disclosure.
- Run PostgreSQL integration tests for the authorization ordering; mocked query tests alone do not prove revocation/concurrency behavior.

## Security
Workspace-wide credential metadata is privileged even when secret material is removed. Authorization MUST be derived from current canonical owner/admin state at the query boundary. A stale request snapshot, caller-supplied role, or broad optional filter MUST NOT grant workspace-wide visibility.

## Tests
- Owner/admin current membership lists workspace metadata.
- A demoted/revoked admin is restricted or denied when revocation precedes the listing statement.
- Ordinary members see only their own API keys and OAuth clients.
- Viewer/guest, missing membership, duplicate membership, forged role, and omitted owner-filter service calls fail closed.
- No key hash, plaintext API key, or OAuth secret hash is returned.
- Cross-workspace IDs cannot widen listing scope; PostgreSQL tests exercise role-revocation ordering.

## Documentation
`docs/specs/security-spec.md`, `docs/contracts/http-api.md`, and `docs/operations/production-completion-checklist.md` MUST remain aligned.

## Implementation Commit
TBD

## Verification Commit
TBD


# DEBO-0032 — Authenticated Source Upload & Processing API

Status: [ ]
Priority: P1

## Goal
Implement the authenticated web API that creates canonical source records, issues tenant-scoped R2 upload URLs, verifies completed uploads, and durably starts ingestion.

## Context
`docs/contracts/http-api.md` currently describes `POST /api/sources/upload` and `POST /api/sources/{sourceId}/process`, but the audited `apps/web/src/app/api` tree contains no `sources` route directory or handlers. The storage package exposes low-level signing/key helpers, while the source schema and durable ingestion path remain incomplete. A contract entry is not evidence that an endpoint exists. The key-path decision is additionally blocked: ADR-0010 selects a cryptographically random object key, while the current storage spec prescribes SHA-256 content addressing. SHA-256 remains integrity metadata and must be verified against actual bytes, but no path identity may be implemented until an accepted superseding/clarifying ADR resolves the conflict.

## Dependencies
DEBO-0005, DEBO-0006, DEBO-0007, DEBO-0020, DEBO-0021.

## Acceptance Criteria
- Implement `POST /api/sources/upload` and `POST /api/sources/{sourceId}/process` under the canonical Next.js API route tree.
- Require a verified interactive session and current member-or-higher `source.upload` capability; do not accept caller-supplied `workspaceId`, `userId`, `sourceId`, or `storageKey` as authority. Any future API-key/OAuth support requires a separately reviewed method/path scope policy.
- Validate JSON shape, filename, MIME allowlist, configured plan/size limits, actual streamed bytes, and same-origin mutation protections before database or R2 side effects.
- Create the canonical Source row first with a server-generated ID and lifecycle state; accept a strictly formatted expected SHA-256 only as an untrusted integrity hint, independently verify the actual uploaded bytes, and derive the R2 object key using the identity policy selected by an accepted superseding/clarifying ADR for ADR-0010. Until that ADR is accepted, the key-path decision is blocked. Keep the original filename in Neon metadata only; never sign an arbitrary caller-supplied object key. Validate the final key with `isSourceStorageKeyFor`.
- Issue a private, short-lived (maximum 900 seconds) PUT URL bound to the expected content type and a signed conditional-create header (`If-None-Match: *` or an R2-tested equivalent) so URL replay cannot overwrite an existing object. Do not expose bucket credentials. If conditional creation is not proven against the configured R2 API, fail closed rather than issue a reusable direct PUT.
- The process route MUST resolve the source by both source ID and canonical workspace, verify current membership/ownership, exact persisted storage key, lifecycle state, and actual R2 object presence/size/checksum/content type before dispatch.
- Transition source state and enqueue a versioned `source.created` event with stable idempotency identity through the accepted durable Trigger.dev boundary. Repeated process requests MUST return the same canonical job/result and MUST NOT create duplicate work.
- Return HTTP 202 only after durable dispatch is accepted. If the durable adapter or object verification is unavailable, fail closed with a safe 503/409/404 response; never report processing as started.
- Keep download authorization source/workspace-bound and issue a signed GET URL only after canonical source lookup and `isSourceStorageKeyFor` validation.
- Keep raw object storage private; signed URLs expire within 15 minutes and must not be cached or logged.

## Security
R2 signing helpers are low-level primitives, not authorization boundaries. Every route must derive identity from the verified session and canonical membership, bind all source/object/job state to one workspace, and reject cross-tenant source IDs, arbitrary keys, stale membership, oversized objects, and replayed dispatches.

## Tests
- Authenticated owner/admin/member upload succeeds only within the active canonical workspace; viewer/guest and unsupported credentials fail closed.
- Forged workspace/user/source/storage-key fields cannot widen scope.
- Missing, malformed, oversized, wrong-MIME, or content-length-underreported requests are rejected before side effects.
- Cross-workspace source IDs, mismatched storage keys, missing objects, size/checksum/content-type mismatches, malformed hashes, same-name/different-content uploads, presigned-URL replay/overwrite, and stale membership are rejected.
- Concurrent/repeated process calls dispatch one durable job and preserve a stable response.
- Trigger.dev outage or enqueue ambiguity is reconciled without false 202 or duplicate work.
- PostgreSQL/R2 integration tests exercise authorization and object verification; mocks alone do not establish production readiness.

## Documentation
Keep `docs/contracts/http-api.md`, `docs/specs/storage-spec.md`, `docs/specs/security-spec.md`, `docs/data-model/entities.md`, and `docs/contracts/worker-http.md` aligned.

## Implementation Commit
TBD

## Verification Commit
TBD


# DEBO-0033 — Workspace Discovery Without Active Tenant Context

Status: [x]
Priority: P2

## Goal
Allow an authenticated user to discover their current workspace memberships and recover an explicit workspace selection without requiring a previously selected active tenant.

## Context
The original gap was that `GET /api/workspaces` called `resolveTenantContext()` before listing memberships, so null/stale/ambiguous `active_workspace_id` prevented recovery. The route now uses Better Auth's server API with `disableCookieCache: true` and derives the user only from the returned verified session/user pair. It does not call the active-tenant resolver or mutate the session. The general tenant resolver's separate raw session-token lookup remains under DEBO-0005; this route-specific implementation does not close that broader work.

## Dependencies
DEBO-0004, DEBO-0005.

## Acceptance Criteria
- Fix/verify the canonical Better Auth session-cookie verification path under DEBO-0005 before relying on it for workspace discovery.
- Make `GET /api/workspaces` require an interactive verified browser session and derive the user ID only from that server-verified session.
- Do not call `resolveTenantContext()` or require `active_workspace_id` for this listing operation.
- Return only current workspace memberships belonging to the verified user, including the workspace ID/name and role required by the selector. Ignore/reject caller-supplied identity fields.
- Support null, stale, and ambiguous active workspace states without auto-selecting or mutating the session.
- Return an empty list for a verified user with zero memberships. This ticket does not authorize a workspace bootstrap bypass; signup provisioning and any first-workspace recovery must remain atomic and server-owned.
- Reject API-key and OAuth bearer credentials for this endpoint.
- Fail closed if more than one membership row exists for the same workspace/user pair; do not use arbitrary `LIMIT 1` or response-only deduplication.
- Return `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff` on success and error responses.
- Distinguish invalid session (401), membership-integrity conflict (403/409), and database unavailability (503); do not map every resolver/service failure to 401.
- Preserve the existing POST switch contract: the target must have exactly one current membership and the final session UPDATE must remain conditional on the exact session/user, unexpired session, and exactly-one membership predicate with RETURNING.

## Security
Workspace discovery is session-scoped, not tenant-scoped. It may enumerate only memberships belonging to the verified user. It MUST NOT trust request-supplied user/workspace IDs, select an arbitrary tenant, accept API-key/OAuth credentials, or weaken the fail-closed active-workspace resolver used by tenant-scoped resource routes.

## Tests
- A valid session with multiple memberships and null active workspace receives the exact current membership list.
- A valid session with a stale active workspace receives only remaining current memberships.
- A valid session with one membership lists it without mutating the active workspace.
- A valid session with zero memberships receives an empty list and no workspace is created.
- Tampered/expired/revoked Better Auth cookies fail authentication.
- API-key and OAuth bearer credentials are rejected.
- Duplicate membership rows fail closed; foreign-workspace IDs and caller-supplied user IDs cannot widen results.
- Responses are no-store/nosniff on success and all error paths.
- PostgreSQL integration tests cover membership revocation/duplicate ordering; mocks alone do not prove the boundary.

## Documentation
Keep `docs/specs/security-spec.md`, `docs/contracts/http-api.md`, `PROJECT_STATUS.md`, and the production audit aligned.

## Implementation Commit
`3f9eb4a8581d87e79488e143af4e4f1f0cfd7ea4` — https://github.com/SH20RAJ/debo/commit/3f9eb4a8581d87e79488e143af4e4f1f0cfd7ea4

Implementation is merged but unverified: tests were authored; Bun/repository test gates were unavailable in this audit.

## Verification Commit
TBD


# DEBO-0034 — OAuth Consent Screen Application Identity & Redirect Disclosure

Status: [ ]
Priority: P2

## Goal
Ensure users can identify the registered OAuth application, exact authorization-code destination, and active workspace before granting scopes.

## Context
`apps/web/src/app/oauth/authorize/page.tsx` initializes `clientInfo` by setting `name: clientId.replace(/^client_/, 'App ')`. Despite its comment saying it attempts to fetch public client metadata, it performs no request. The UI renders this synthetic label and a generic “your Debo Memory Workspace” message; it does not show the registered client name/description/website, exact redirect URI host, or active workspace name. The canonical `oauth_clients` record already stores name, description, logo URL, and website URL, but the consent page does not obtain those fields. The current client-list endpoint is tenant-authenticated and is not an appropriate public consent-metadata boundary. Website/logo URLs are syntax-checked as HTTPS but domain ownership is not verified.

Accepted ADR-0019 requires the interactive consent screen to present application metadata and the active workspace. Without that information, a user can be induced to approve scopes without understanding which registered application or redirect destination receives the authorization code. This is a consent-transparency/phishing risk, not evidence of a token-forgery or consent-bypass exploit: the POST handler still revalidates client, redirect URI, scopes, PKCE and state, and the user must explicitly approve.

## Dependencies
DEBO-0005, DEBO-0030.

## Acceptance Criteria
- Resolve the canonical OAuth client record server-side using the exact validated `client_id`; never synthesize its display name from the client ID or trust query-only display metadata.
- Bind the displayed metadata to the exact redirect URI and requested scope set that the authorization endpoint validates and the consent POST revalidates.
- Display the registered application name and description, exact redirect URI host/origin, active workspace name, and requested scopes before approval.
- Display a registered website URL only as developer-supplied/unverified unless an independent domain-ownership verification mechanism proves control. Do not show a verified-publisher badge without that proof.
- Do not load an unverified remote logo as a trusted identity signal. A metadata response MUST exclude client secrets, `secretHash`, private workspace/member fields, and unrelated tenant data.
- Missing, mismatched, or unavailable client/redirect/workspace metadata MUST fail closed; no authorization code may be issued.
- Preserve interactive Better Auth session-only consent, same-origin mutation checks, PKCE S256, exact redirect validation, state, scope allowlisting, consent-generation binding, and no-store/nosniff responses.
- Add component/route tests for synthetic-ID regression, registered metadata display, redirect-origin disclosure, active-workspace disclosure, unverified website labeling, missing/mismatched metadata, secret non-disclosure, and invalid requests. Add browser-level coverage for the actual consent-to-code flow.

## Security
The consent page is an authorization decision boundary. A user MUST NOT be asked to approve access while the application identity, code destination, or active workspace is hidden or replaced with a synthetic label. Developer-provided metadata is not a verified identity claim.

## Tests
- A registered client displays its canonical name/description rather than a client-ID-derived label.
- A request to an alternate registered redirect URI shows that exact destination.
- The active workspace shown is the same workspace bound to the resulting consent/token record.
- Missing client metadata, invalid redirect, client/redirect mismatch, and workspace lookup failure fail closed.
- Website URLs are explicitly marked unverified until domain ownership verification exists; unverified logos are not rendered as trusted identity.
- No secret hash, client secret, owner email, or unrelated workspace metadata reaches the consent page.
- Browser integration proves the displayed client/redirect/workspace/scopes match the authorization code that is ultimately issued.

## Documentation
Keep ADR-0019, `docs/architecture/oauth2-provider.md`, `docs/specs/security-spec.md`, `docs/contracts/http-api.md`, and the production completion checklist aligned.

## Implementation Commit
TBD

## Verification Commit
TBD


# DEBO-0035 — Drizzle Migration Chain & Existing-Database Upgrade Safety

Status: [ ]
Priority: P0

## Goal
Make every committed Drizzle migration apply sequentially on a fresh database and upgrade populated legacy databases without fabricating credentials or silently losing canonical data.

## Context
The migration journal includes index 5, `0005_oauth_token_consent_binding`, but `meta/0005_snapshot.json` is absent and `0006_snapshot.json.prevId` points to the 0004 snapshot. Migration 0005 adds `oauth_tokens.consent_id`, its foreign key/index, and the unique consent tuple index. Migration 0006 repeats those DDL operations unconditionally, beginning with `ADD COLUMN oauth_tokens.consent_id`, so sequential application after 0005 fails on a duplicate column. Migration 0006 also adds `api_keys.key`, `api_keys.reference_id`, and `user_sessions.token` as NOT NULL without backfills/defaults; populated legacy tables cannot be upgraded safely by inventing replacement secrets. The deployment state of 0006 is unknown because no live database was accessed.

## Dependencies
DEBO-0003, DEBO-0004, DEBO-0005, DEBO-0030.

## Acceptance Criteria
- Establish migration deployment history from approved non-production release evidence before deciding whether an existing migration can be repaired or a new forward migration is required. Do not rewrite a migration that may already have been applied to a shared database without an explicit compatibility plan.
- A clean disposable PostgreSQL database MUST apply every journal entry in order, including 0005 then 0006, without duplicate columns, constraints, or indexes.
- Restore the Drizzle snapshot chain so every journal entry has the matching snapshot and each `prevId` points to the immediately preceding snapshot. Run the pinned Drizzle Kit generation and review the resulting diff; do not regenerate snapshots blindly.
- Reconcile legacy `api_keys` and `user_sessions` rows explicitly. Any credential that cannot be safely backfilled from canonical non-secret material MUST be revoked/rotated through a documented user-safe process; never synthesize a valid API key or session token.
- Preserve OAuth consent-generation binding, token revocation of orphaned consent rows, canonical unique indexes, foreign keys, approval constraints, and existing tenant ownership.
- Add fresh-database and populated-fixture migration tests, failure/rollback tests, FK/index assertions, and a migration replay/idempotency check.
- No live production database or provider may be accessed during implementation; verify against disposable PostgreSQL only.

## Security
A migration failure MUST NOT leave a partially upgraded auth schema or silently convert unknown legacy credentials into valid credentials. No migration may relax tenant, consent, approval, or credential constraints to make the sequence pass.

## Tests
- Apply the full journal to an empty disposable PostgreSQL database.
- Apply the repair to populated fixtures containing legacy API-key and session rows.
- Verify that invalid/ambiguous legacy credentials are revoked or safely rotated, not guessed.
- Verify Drizzle snapshot lineage and that `drizzle-kit generate` produces no unexplained schema diff.
- Re-run auth, OAuth consent/refresh, approval-ledger, and membership-integrity suites against the migrated schema.

## Documentation
Keep `docs/specs/data-spec.md`, `docs/specs/security-spec.md`, `docs/operations/production-build-audit-2026-10-25.md`, migration journal/snapshots, and `PROJECT_STATUS.md` aligned.

## Implementation Commit
TBD

## Verification Commit
TBD
