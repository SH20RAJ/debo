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
   - Debo-owned opt-in renderer and trust boundaries. OpenUI Lang remains a proposed, feature-flagged evaluation under ADR-0018; no official OpenUI package is installed, and generated UI is never an authorization boundary.
5. **[Agent Harness Architecture](agent-harness.md)**
   - Target LangGraph/AG-UI/Trigger.dev boundaries, skill manifests and non-LLM policy gates. Native durable Neon checkpointing, production Trigger.dev execution, model-backed reasoning and end-to-end tracing remain unverified; production graph construction currently fails closed.
6. **[OAuth 2.0 & OpenID Connect Architecture](oauth2-provider.md)**
   - Sovereign OAuth 2.0 and OIDC provider engine ("Login with Debo"), PKCE (RFC 7636 S256), multi-tenant client registration, single-use authorization codes, JWT ID tokens, UserInfo endpoint, and edge routing on `https://auth.debo.life/`.

---

## Core Architectural Invariants

1. **Minimal Deployables**: Debo has five application targets: `apps/gateway`, `apps/web`, `apps/mcp`, `apps/worker`, and `apps/document-worker`. The gateway renders the public documentation portal; there is no separate `apps/docs` deployable.
2. **Single Source of Business Truth**: Neon PostgreSQL is the sole canonical authority for business state, users, workspaces, permissions, and audit logs.
3. **Immutable Source Preservation**: Raw files are preserved unaltered in Cloudflare R2; vector and memory graphs are derived acceleration structures.
4. **Deterministic Security**: The Large Language Model is an untrusted reasoning engine, never an authority for permissions or security decisions.
5. **Evidence-Grounded Output**: Factual assertions MUST be grounded in canonical source records and evaluated with versioned citation/retrieval benchmarks. Unsupported-claim and citation-error rates MUST be measured; zero hallucinations are not guaranteed or claimed.
