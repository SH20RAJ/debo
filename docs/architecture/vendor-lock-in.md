# Vendor Lock-in & Portability Policy

Debo is built on the fundamental principle that user context, personal memories, and application code must never be held hostage by a third-party platform. We maintain strict abstraction boundaries, open data formats, and documented migration procedures for every major external dependency.

**Evidence boundary:** this matrix describes target portability intent, not proof that every abstraction or provider integration is implemented. The current-status qualifications below take precedence over aspirational migration claims.

---

## 1. Vendor Portability Matrix

| Subsystem | Primary Provider | Abstraction Layer | Vendor-Specific Logic | Data Export Format | Fallback / Replacement Provider | Migration Complexity |
|---|---|---|---|---|---|---|
| **Memory Engine** | Supermemory | `@debo/memory` (`MemoryProvider` interface) | Underlying vector index, proprietary decay/ranking scoring. | Standard JSON (chunks, embeddings, citations, metadata). | Mem0, Qdrant + pgvector, self-hosted SQLite vector. | **Not verified**: a Neon `memories` schema exists, but the current adapter writes directly to Supermemory; canonical write/outbox/replay integration is incomplete. |
| **Action Connectors** | Composio / Nango | `@debo/connectors` (custom adapters; process-local registry) | Composio cloud routing and provider-specific account identifiers. | Intended connection metadata in Neon; tokens managed by provider vaults. | Nango, native API client SDKs. | **Not verified**: no connections table is exported by `@debo/db`; per-user ownership and provider-ID mapping remain incomplete. |
| **Durable Workflows** | Trigger.dev 4.x | `@debo/workflows` (custom wrapper) | Trigger task declaration wrapper (`task({ ... })`). | Trigger.dev-owned run state is the target; the current Debo step cache is process-local. | Inngest, BullMQ + Redis, Hatchet. | **Not verified**: durable task registration and cross-restart step idempotency are not established. |
| **Primary Database** | Neon PostgreSQL | `@debo/db` (Drizzle ORM) | Neon serverless branching API. | Standard SQL dump (`pg_dump`), standard relational tables. | Supabase, AWS RDS, self-hosted PostgreSQL VPS. | **Very Low**: Standard PostgreSQL dialect with zero proprietary extensions. |
| **Raw Storage** | Cloudflare R2 | `@debo/storage` | Cloudflare account credentials. | Standard S3 objects (byte-for-byte original files). | AWS S3, Google Cloud Storage, MinIO (self-hosted). | **Zero**: Uses standard AWS S3 SDK v3 protocol. |
| **LLM Inference** | Not integrated | None (`packages/ai` / `@debo/ai` absent from the current workspace; `reasonNode` is deterministic excerpt assembly) | Candidate provider endpoints only. | No model-backed request/response path established. | NVIDIA NIM, Anthropic, OpenAI, DeepSeek, vLLM / Ollama remain candidates. | **Not implemented**: no provider router or model-backed reasoning path. |
| **Observability** | LangSmith / OpenTelemetry / Sentry (target) | Partial configuration/custom hooks; end-to-end pipeline unverified. | LangSmith project tags and exporter configuration. | OTLP spans are the target export format. | Grafana Tempo, Honeycomb, Datadog. | **Not verified**: trace propagation and error capture across web, agent, worker and MCP have not passed integration gates. |
| **Authentication** | Better Auth | `@debo/auth` (Drizzle adapter) | Self-hosted Better Auth and custom session resolution. | Auth records reside in Neon. | Auth.js, Lucia, Supabase Auth. | **Not verified**: the current resolver queries raw session tokens; plaintext-token storage and adapter compatibility remain open security gates. |

---

## 2. In-Depth Subsystem Portability Protocols

### A. Memory Engine Portability
- **The Abstraction**: All memory operations pass through the `MemoryProvider` contract (`docs/contracts/memory-provider.md`):
  ```typescript
  export interface MemoryProvider {
    remember(params: RememberParams): Promise<MemoryRecord>;
    search(params: SearchParams): Promise<SearchResult[]>;
    recall(params: RecallParams): Promise<RecallResult>;
    forget(params: ForgetParams): Promise<void>;
    update(params: UpdateParams): Promise<MemoryRecord>;
  }
  ```
- **Target portability, not a current guarantee**: a `memories` table exists in the Drizzle schema, but `SupermemoryAdapter` currently writes and searches the provider directly. A canonical Neon write path, transactional outbox, and replayable provider-rebuild job are not established. A replacement provider therefore cannot yet be proven to reconstruct all memory state from Neon.

### B. Action Connectors Portability
- **The Abstraction**: Agents never import `@composio/core` directly into their reasoning nodes. Instead, agents request actions through `@debo/connectors`:
  ```typescript
  export interface ActionConnector {
    name: string;
    execute(action: string, params: Record<string, unknown>): Promise<ActionResult>;
  }
  ```
- **Target portability, not a current guarantee**: the current registry is a process-local `Map`, does not check `userId` on connection lookup, and the Composio adapter receives Debo's internal connection ID instead of the stored provider `externalAccountId`. Durable canonical connection records, per-user authorization, and provider-ID mapping are prerequisites before claiming seamless migration.

### C. Workflow Engine Portability
- **The Abstraction**: Workflow payloads and step logics are organized as pure async functions in `@debo/workflows`.
- **Target portability, not a current guarantee**: Trigger.dev is the accepted workflow target, but the current wrapper uses a process-local `runStep` cache. Durable retry/replay across worker restarts and production task registration have not been verified.

### D. LLM Model Portability
- **Current status**: no `packages/ai` or `@debo/ai` workspace is present. ADR-0001 lists it as a target package, but current source does not establish the package or a unified model router. `reasonNode` performs deterministic exact-excerpt assembly, not model-backed inference. Provider portability is aspirational until the package/ADR inventory is reconciled and a real model-backed path passes evaluation and production gates.
