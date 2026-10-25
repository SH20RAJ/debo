# Debo System Architecture

This directory defines the high-level system architecture, operational boundaries, vendor lock-in mitigations, and architectural philosophies governing Debo.

---

## Architecture Documents Index

1. **[System Overview & Boundaries](./system-overview.md)**
   - Monorepo structure, deployable applications, shared internal packages, network boundaries, synchronous vs asynchronous flows, and failure isolation.
2. **[Vendor Lock-in & Portability Policy](./vendor-lock-in.md)**
   - Strict abstraction layers, migration strategies, and fallback paths for Memory, Workflows, Database, Connectors, LLM inference, and Storage.
3. **[Architecture vs Specification vs Plan](./adr-spec-plan-distinction.md)**
   - Formal separation between ADRs (Why), Specifications (What), Plans (How/When), Tickets (Units of Work), and Status Ledgers (What Is Verified).

4. **[Generative UI Architecture](generative-ui.md)**
   - OpenUI Lang streaming integration, trust boundaries, closed component allowlist in `@debo/ui`, AST streaming grammar, AG-UI protocol integration, server-side action dispatch, human approval gate, and deterministic fallback.
5. **[Agent Harness Architecture](agent-harness.md)**
   - LangGraph JS cyclic state machine (`plan` -> `retrieve` -> `reason` -> `validate` -> `respond`), skill manifest registry (`SKILL.md`), multi-layer memory lifecycle, Trigger.dev 4.x durable workflows, non-LLM policy gates, approval interrupts, and OpenTelemetry tracing.
6. **[OAuth 2.0 & OpenID Connect Architecture](oauth2-provider.md)**
   - Sovereign OAuth 2.0 and OIDC provider engine ("Login with Debo"), PKCE (RFC 7636 S256), multi-tenant client registration, single-use authorization codes, JWT ID tokens, UserInfo endpoint, and edge routing on `https://auth.debo.life/`.

---

## Core Architectural Invariants

1. **Minimal Deployables**: Debo is not a sprawling microservice architecture. It operates with 4 core services (`debo-web`, `debo-mcp`, `debo-worker`, `debo-document-worker`).
2. **Single Source of Business Truth**: Neon PostgreSQL is the sole canonical authority for business state, users, workspaces, permissions, and audit logs.
3. **Immutable Source Preservation**: Raw files are preserved unaltered in Cloudflare R2; vector and memory graphs are derived acceleration structures.
4. **Deterministic Security**: The Large Language Model is an untrusted reasoning engine, never an authority for permissions or security decisions.
5. **Zero Hallucination Tolerance**: Every assertion rendered to users or emitted over MCP must be verifiable through source citations pointing back to immutable records.
