# Debo System Overview & Operational Boundaries

Debo is designed as a **modular monorepo with a minimal number of deployable services**. We intentionally avoid microservice fragmentation. Most domain logic resides in versioned, shared TypeScript packages running within a compact set of operational runtimes.

This document describes target boundaries as well as current topology. A target capability or diagram below is not proof that its runtime integration has passed production verification; current implementation gaps are called out explicitly.

---

## 1. Monorepo Deployables & Service Ownership

Debo has **four core services plus one edge gateway** (five deployable application targets). The public documentation portal is rendered by the gateway; there is no separate `apps/docs` service.

```text
apps/
├── gateway/           # Target: debo-gateway (Cloudflare Worker edge router + landing/docs renderer)
├── web/               # Target: debo-web (Next.js 16 UI, SSR, API routes)
├── mcp/               # Target: debo-mcp (MCP 2026-07-28 over Streamable HTTP + stdio)
├── worker/            # Target: debo-worker (TypeScript background ingestion worker)
└── document-worker/   # Target: debo-document-worker (Python 3.12 + Docling OCR service)
```

### Deployable Matrix

| Service | Runtime | Deployment Target | Scale Driver | Responsibilities |
|---|---|---|---|---|
| `debo-gateway` | Cloudflare Workers | Cloudflare Workers | Public edge traffic | Landing and documentation HTML, hostname dispatch, and proxying to configured application upstreams. Because the proxy forwards authentication headers/cookies, every upstream origin MUST be verified before deployment. |
| `debo-web` | Node.js (LTS) | Vercel | User traffic, page requests | User interface, SSR, authentication sessions, synchronous query APIs, real-time AG-UI streaming. |
| `debo-mcp` | Node.js / Bun | VPS / Container via Cloudflare Tunnel | Agent queries from Claude/Cursor | Serving MCP 2026-07-28 over Streamable HTTP for remote clients and stdio for local process integrations (`mcp.debo.life`). Exposes tools, resources, and context. |
| `debo-worker` | Node.js / Bun | Dedicated VPS (Docker) / Trigger.dev | Asynchronous queue volume | File chunking, embedding generation, Supermemory ingestion, connector polling, scheduled maintenance. |
| `debo-document-worker` | Python 3.12 | Dedicated VPS (Docker) | Upload volume of complex PDFs | Running Docling PyTorch models for deep OCR, table layout extraction, and reading order preservation. |

---

## 2. Shared Packages Architecture

Shared domain logic lives in `@debo/*` packages:

```text
packages/
├── agent/             # LangGraph state graphs, nodes, edge conditional routers, schemas
├── memory/            # MemoryProvider interface, Supermemory adapter, fallback adapters
├── connectors/        # Composio tool bindings, Nango sync handlers, token rotation helpers
├── workflows/         # Trigger.dev durable task definitions and step orchestrations
├── mcp/               # MCP tools, resources, and prompt definitions
├── permissions/       # Deterministic RBAC/ABAC validators, approval logic
├── citations/         # Grounding engine, citation validator, visual coordinate mapper
├── db/                # Drizzle ORM schema, migrations, Neon database client
├── storage/           # S3 client wrapper for Cloudflare R2, pre-signed URL generator
├── auth/              # Better Auth / Session & API Key verification middleware
├── types/             # Canonical TypeScript domain entities, DTOs, Zod schemas
├── ui/                # Radix UI + Tailwind CSS editorial design components
└── config/            # Shared environment parsing, tsconfig bases, eslint configs
```

The current repository has 13 shared package directories and no `packages/ai` workspace. A unified model-provider router/circuit breaker is not implemented as a separate package; the current agent reason node is deterministic excerpt assembly, not model-backed synthesis.

---

## 3. Package vs. Network Service Boundaries

A critical failure mode in modern software engineering is prematurely splitting code into network microservices. Debo enforces strict rules on when code becomes an independent network service:

### Keep It as an Internal Package (`packages/*`) When:
- Code shares the same execution lifecycle as the caller.
- Communication latency must be zero (in-process function call).
- Types are shared directly via TypeScript references.
- Transactional database guarantees (ACID) are required across operations.
- The work does not require specialized hardware, isolated language runtimes, or distinct scaling triggers.

### Create an Independent Network Service (`apps/*`) ONLY When:
1. **Heterogeneous Runtime Requirements**: Docling runs in the repository's Python 3.12 document-worker image, PyTorch, and heavy C++ vision libraries that cannot and should not run in the TypeScript web process (`debo-document-worker`).
2. **Distinct Scaling & Resource Isolation**: Heavy PDF processing can spike CPU to 100% and consume 4GB RAM. If run inside `debo-web`, this would degrade web response times for interactive users. Isolating it to worker instances guarantees failure isolation.
3. **Distinct Protocol Lifecycles**: Remote MCP clients use Streamable HTTP and local process integrations use stdio. Keep this adapter isolated from browser-session authentication and rate-limiting profiles (`debo-mcp`).
4. **Different Deployment Cadence & Network Boundaries**: Background workers execute behind private VPC networks via Cloudflare Tunnel without public ingress exposure.

**When NOT to create a microservice**: Never create separate microservices for "Authentication", "User Management", "Memory API", or "Connector Service". These must remain modular packages (`@debo/auth`, `@debo/memory`, `@debo/connectors`) invoked directly in-process by the host service.

---

## 4. Data Ownership & Source of Truth

No external vendor or satellite service may become an implicit canonical owner of Debo entities:

```text
┌──────────────────────────────────────────────────────────────┐
│                    Neon PostgreSQL (ACID)                    │
│   Canonical Truth for:                                       │
│   - Users, Workspaces, Memberships, Permissions              │
│   - Source Metadata, Documents, Pages, Paragraphs            │
│   - Memories, MemoryRelations, Entities                      │
│   - Decisions, Tasks, Projects, People                       │
│   - AuditLogs, Approvals, Connections                        │
└──────────────────────────────┬───────────────────────────────┘
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
┌──────────────────────────────┐      ┌──────────────────────────────┐
│     Cloudflare R2 (Raw Source Storage)      │      │   Memory Provider / Derived Retrieval     │
│   Canonical Storage for:     │      │   Acceleration Engine:       │
│   - Raw PDFs & Documents     │      │   - Derived semantic indices │
│   - Original Audio / Voice   │      │   - Fast vector similarity   │
│   - Source images & exports  │      │   - Temporal decay ranks     │
└──────────────────────────────┘      └──────────────────────────────┘
```

1. **Neon PostgreSQL** owns business truth. If provider-derived retrieval state is wiped or corrupted, Debo can rebuild supported derived state from canonical Debo records and raw sources.
2. **Cloudflare R2** owns raw binary truth. If processed document chunks are deleted, they can be re-extracted from original files in R2.
3. **Supermemory / Vector Stores** are derived retrieval structures. They never hold unique business state that does not exist in PostgreSQL or R2.
4. **Composio / Nango** are execution and integration layers. They do not own Debo product state.

**Current implementation gap (2026-10-30):** `@debo/memory` currently delegates memory writes to the Supermemory adapter; the inspected production path does not write canonical memory rows to Neon or use a durable journal-to-memory outbox. The journal API commits a journal row before making a separate provider request, so provider failure can return an error after the database commit and a client retry can create duplicate journal/provider records. `RememberParams.sourceId` is optional, the `Memory` type has no `chunkId`, and the journal route places its journal identifier only in provider metadata rather than binding a canonical source/chunk record. Do not treat the Neon canonical-memory and provenance architecture above as implemented until a transactional outbox, canonical writer, and source/chunk linkage are verified.

---

## 5. Synchronous vs. Asynchronous Communication

The diagram below is the target flow, not evidence that Trigger.dev task registration, durable retries, or end-to-end worker execution are currently integrated. The production worker remains fail-closed when its durable executor is unavailable.

```text
[User / Browser] ──── HTTP / SSE ───► [ debo-web ] ── Direct in-process ──► [ LangGraph / Agent ]
                                            │                                      │
                                    Dispatches Event                          Retrieves (sync)
                                            │                                      │
                                            ▼                                      ▼
                                    [ Trigger.dev ]                         [ Memory Engine ]
                                     (Durable Queue)
                                      │           │
                          Async Job   │           │   Async Job
                                      ▼           ▼
                              [ debo-worker ]   [ debo-document-worker ]
                                (TS Embed)            (Docling OCR)
```

- **Synchronous (< 2 seconds)**:
  - User navigation, page rendering, session resolution.
  - Ask Debo query synthesis (streamed via AG-UI SSE protocol).
  - Fast memory lookups and vector searches.
- **Asynchronous (Durable Workflows via Trigger.dev)**:
  - Ingesting uploaded files from R2.
  - Document parsing, OCR, and layout analysis (Docling).
  - Audio transcription and speaker diarization.
  - Third-party connector synchronization (emails, calendar, Notion).
  - Background memory consolidation and entity relationship extraction.

---

## 6. Failure Isolation & Circuit Breakers

1. **Worker Starvation Protection (target, not verified):** durable Trigger.dev quarantine and audit handling are not established end to end. The current worker must remain unavailable for production event processing until its durable executor and recovery semantics are wired and tested.
2. **LLM Provider Outage:** a model-provider circuit breaker and automatic provider failover are not implemented. There is no `@debo/ai` package in the current workspace, and the current reason node emits deterministic retrieved excerpts rather than model-backed synthesis.
3. **Memory Engine Unavailability:** `MemoryService` marks itself degraded and rethrows primary-provider failures; it does not switch to PostgreSQL full-text search. `DegradedMemoryProvider` is a process-local in-memory map selected when no provider key is configured outside production, not a durable outage fallback. Production without `SUPERMEMORY_API_KEY` fails during service construction. Do not claim PostgreSQL fallback or successful degraded persistence.

**Additional journal projection detail (2026-11-02):** the journal PUT path only calls remember() when submitted content is non-empty and does not update/forget the previous provider record; editing or clearing content can leave stale text in the derived index. The journal routes do not create canonical Source/SourceChunk rows. Memory has no chunkId in its domain type, memories.source_id is nullable and the table has no chunk_id, while retrieveNode() uses the provider memory ID as the agent chunk ID. Exact quote matching against that provider record does not establish canonical source/chunk provenance. Track the end-to-end repair in DEBO-0029; do not claim canonical provenance until Neon rows, provider-ID mapping and an idempotent outbox are verified.

**Checkpoint write authorization gap (2026-11-02):** NeonAgentCheckpointer.save() performs membership preflight and thread operations in separate Neon HTTP statements, then appends agent_checkpoints without a current-membership predicate in the final write. Revocation can race the append after preflight. Production graph construction remains fail-closed because this snapshot adapter is not a native LangGraph saver. A future saver must bind membership authorization to the final thread/checkpoint mutation in the same SQL statement or a transaction with proven serialization against revocation; a preflight SELECT is insufficient.
