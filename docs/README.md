# Debo Documentation Map & Architectural Navigator

Welcome to the definitive documentation index for the Debo platform. 
Every major architectural decision, interface contract, threat model, and product specification is indexed below.

---

## 1. Navigable Knowledge Index

### Foundational Architecture & Philosophy
- **[System Overview & Boundaries](architecture/system-overview.md)** — Core monorepo topology, deployable targets, and network boundaries.
- **[Vendor Lock-in & Portability Policy](architecture/vendor-lock-in.md)** — Abstraction layers and zero-vendor-capture guarantees.
- **[Specs vs ADRs vs Plans Distinction](architecture/adr-spec-plan-distinction.md)** — Conceptual taxonomy of documentation artifacts.
- **[Master Agent Operating Constitution](../AGENTS.md)** — Non-negotiable rules for human and AI coding agents.

### Architecture Decision Records (ADRs)
- **[ADR Index & Lifecycle](adr/README.md)** — Historical context and justifications for 18 accepted decisions and 1 proposed decision:
  - [ADR-0001: Repository Strategy](adr/ADR-0001-repository-strategy.md) (Bun Workspaces + Turborepo)
  - [ADR-0002: Language Strategy](adr/ADR-0002-language-strategy.md) (TypeScript Primary + Python Worker)
  - [ADR-0003: Memory Engine](adr/ADR-0003-memory-engine.md) (Supermemory Core + `MemoryProvider` Abstraction)
  - [ADR-0004: Agent Runtime](adr/ADR-0004-agent-runtime.md) (LangGraph JS Cyclic Graphs)
  - [ADR-0005: Workflow Runtime](adr/ADR-0005-workflow-runtime.md) (Trigger.dev 4.x Durable Execution)
  - [ADR-0006: Agent UI Layer](adr/ADR-0006-agent-ui.md) (AG-UI Protocol + Editorial Design)
  - [ADR-0007: Model Context Protocol](adr/ADR-0007-mcp.md) (Official TypeScript SDK at `mcp.debo.life`)
  - [ADR-0008: External Connectors](adr/ADR-0008-connectors.md) (Composio Actions + Nango Sync)
  - [ADR-0009: Database](adr/ADR-0009-database.md) (Neon Serverless PostgreSQL + Drizzle ORM)
  - [ADR-0010: Storage](adr/ADR-0010-storage.md) (Cloudflare R2 Immutable Storage)
  - [ADR-0011: Document Processing](adr/ADR-0011-document-processing.md) (Docling Layout & Table Parsing)
  - [ADR-0012: Deployment Topology](adr/ADR-0012-deployment.md) (Vercel Web + Cloudflare Edge + VPS Workers)
  - [ADR-0013: Observability](adr/ADR-0013-observability.md) (OpenTelemetry + LangSmith + Sentry)
  - [ADR-0014: Security Architecture](adr/ADR-0014-security.md) (Deterministic Non-LLM Authority)
  - [ADR-0015: Multi-Tenancy Hierarchy](adr/ADR-0015-multi-tenancy.md) (User -> Workspace -> Membership)
  - [ADR-0016: Identity & Auth Migration](adr/ADR-0016-better-auth-migration.md) (Better Auth + Drizzle Adapter + API Key Plugin)
  - [ADR-0017: Billing Plans & Quotas](adr/ADR-0017-billing-plans-and-quotas.md) (Plan Tiers & Feature Gating)
  - [ADR-0018: Bounded Generative UI and Agent-Harness Patterns](adr/ADR-0018-openui-and-agent-harness.md) (`proposed`; OpenUI remains opt-in pending validation)
  - [ADR-0019: Login with Debo OAuth 2.0 & OIDC Provider](adr/ADR-0019-oauth2-provider.md) (`accepted`; OAuth 2.0, PKCE and OIDC)

### Technology Research & Scorecards
- **[Research Methodology & Protocol](research/README.md)** — Primary evidence hierarchy and 20 evaluation vectors.
- **[Comparative Technology Scorecard](research/scorecard.md)** — Evidence-based comparative assessments.
- **Evaluated Candidates**: [Supermemory](research/supermemory.md), [Mem0](research/mem0.md), [Hindsight](research/hindsight.md), [Graphiti](research/graphiti.md), [LangGraph](research/langgraph.md), [Composio](research/composio.md), [Trigger.dev](research/trigger-dev.md), [Inngest](research/inngest.md), [Docling](research/docling.md), [Stagehand](research/stagehand.md), [CopilotKit](research/copilotkit.md), [assistant-ui](research/assistant-ui.md), [AG-UI](research/ag-ui.md), [MCP SDK](research/mcp-sdk.md), [LLM Providers & Routing](research/llm-providers.md).

### Memory Subsystem & Evaluation
- **[Memory Architecture Overview](memory/README.md)** — Semantic, episodic, declarative, and temporal memory graphs.
- **[Source Grounding & Attribution](memory/source-grounding.md)** — Non-negotiable citation invariants and uncertainty markers.
- **[Memory Lifecycle Specification](memory/lifecycle.md)** — State machine: `CAPTURED` -> `ACTIVE` -> `SUPERSEDED` -> `DELETED`.
- **[Provider Abstraction Contract](memory/provider-abstraction.md)** — Core `MemoryProvider` TypeScript interface.
- **[Memory Evaluation Plan](memory/evaluation-plan.md)** — Hypotheses validation and decision matrix.
- **[Memory Benchmark Suite](evals/memory/benchmark-suite.md)** — 7 benchmark tracks and mathematical scoring formulas.
- **[Test Dataset Structure](evals/memory/test-dataset-structure.md)** — JSON schema for synthetic evaluation fixtures.

### Agents, MCP & Skills
- **[Agent Intelligence Overview](agents/README.md)** — LangGraph cyclic graph reasoning and state models.
- **[Graph Orchestration & Checkpointing](agents/orchestration.md)** — Nodes, reducers, and resumption semantics.
- **[Agent Permissions & Approval Gates](agents/permissions.md)** — Deterministic Risk Tiers and human interrupt gates.
- **[Agent Memory Access Policy](agents/memory-policy.md)** — Capability scopes (`agent.read.memory`, `agent.write.tasks`, etc.).
- **[Dynamic Model Routing](agents/model-routing.md)** — Task-to-model cost and latency optimization.
- **[MCP Server Architecture](mcp/README.md)** — Dual transports, discovery, and rate limits.
- **[MCP Tools Taxonomy](mcp/tools-taxonomy.md)** — 21 standard Debo MCP tools design contracts.
- **[MCP Security & Threat Model](mcp/security.md)** — Indirect injection, confused deputy, and SSRF defenses.
- **[MCP Apps & Interactive Canvases](mcp/mcp-apps.md)** — Delivering sandboxed UI frames into host agents.
- **[Portable Skills Architecture](skills/README.md)** — Skills vs. MCP distinction and catalog.
- **[Skill File Specification](skills/specification.md)** — YAML frontmatter format for `SKILL.md`.

### Connectors & Workflows
- **[Connectors Strategy](connectors/strategy.md)** — Composio (Actions) vs. Nango (Sync) vs. Airbyte.
- **[Credential Handling Rule](connectors/credential-handling.md)** — Prohibiting plaintext third-party tokens in Debo tables.
- **[Durable Workflows Overview](workflows/README.md)** — Trigger.dev 4.x background task architecture.
- **[Application Event Catalog](workflows/event-model.md)** — Typed event definitions (`source.*`, `memory.*`, `workflow.*`).

### Data Model & Multi-Tenancy
- **[Data Persistence Overview](data-model/README.md)** — Relational authority and ULID identifier standards.
- **[Domain Entity Specifications](data-model/entities.md)** — Complete schemas for all 24 platform entities.
- **[Tenancy & Isolation Model](data-model/tenancy.md)** — Personal vs. Team workspaces and RBAC matrix.
- **[Immutable Audit Event Model](data-model/audit-log.md)** — Append-only audit logging and retention rules.

### Security, Privacy & Operations
- **[Master Security Policy](../SECURITY.md)** — Coordinated vulnerability disclosure and reporting contacts.
- **[Security Architecture Overview](security/README.md)** — Zero-trust access invariants.
- **[System Threat Model (STRIDE)](security/threat-model.md)** — Threat vectors and mitigations.
- **[Secret Management Protocol](security/secrets.md)** — Hygiene rules across Local, CI, Vercel, and VPS tiers.
- **[Privacy Architecture & Governance](privacy/README.md)** — Data retention, export, and provider exposure rules.
- **[Privacy Compliance Status Matrix](privacy/compliance-matrix.md)** — Real status tracking (planned / implemented / verified).
- **[Disaster Recovery & Backup Runbook](operations/disaster-recovery.md)** — RTO/RPO targets and full system reconstruction.
- **[Local Developer Environment](operations/local-dev.md)** — Tooling prerequisites and quickstart commands.

### Infrastructure & Deployment
- **[Infrastructure Architecture Overview](infrastructure/README.md)** — Multi-tier topology.
- **[VPS Hardening & Capacity Profiles](infrastructure/vps.md)** — Compute profiles (Development, Small Prod, Growth).
- **[Domain & DNS Architecture](infrastructure/domains-dns.md)** — Hostname routing, TLS 1.3, and access controls.
- **[Cloudflare & Zero-Trust Tunnel](infrastructure/cloudflare.md)** — Ingress routing, R2 bucket configurations.
- **[Docker & Container Policy](infrastructure/docker.md)** — When and when not to use Docker.

### Product & Design System
- **[Minimum Viable Product (MVP)](product/mvp.md)** — The core verification loop.
- **[Feature Priority Matrix](product/priority.md)** — P0, P1, P2, P3 classification based on user value and risk.
- **[Application Routes Specification](product/routes.md)** — Complete route tree, data needs, and states.
- **[Editorial Design System](design-system/README.md)** — Visual identity and Impeccable Design principles.
- **[Design Tokens & Typography](design-system/tokens.md)** — CSS variables, Albert Sans, JetBrains Mono, breakpoints.
- **[Design Agent Guidelines](ai/design-agent-guidelines.md)** — Eliminating AI slop and UI self-critique checklists.
- **[Context Loading Protocol](ai/context-loading.md)** — Documentation subset map for coding agents.

### Contracts & Testing
- **[System Contracts Index](contracts/README.md)** — Type-safe boundary definitions.
- **[HTTP API Contract](contracts/http-api.md)** — Web client REST and streaming routes.
- **[MCP Contract](contracts/mcp.md)** — JSON schemas for MCP tools.
- **[Memory Provider Contract](contracts/memory-provider.md)** — TypeScript interface for vector backends.
- **[Connector Provider Contract](contracts/connector-provider.md)** — Action connector interface.
- **[Document Worker Contract (TS ↔ Python)](contracts/document-worker.md)** — Job contract for Docling OCR.
- **[Agent State Contract](contracts/agent-state.md)** — LangGraph state annotations and channels.
- **[Testing Strategy & Quality Gates](testing/README.md)** — Multi-layer testing pyramid and blocking gates.
- **[Contract Testing Strategy](testing/contracts.md)** — Schema fuzzing and mock harnesses.

### Engineering Standards & Governance
- **[Error Handling & Resilience](engineering/error-handling.md)** — Typed errors, retries, and compensation.
- **[Change Management Protocol](engineering/change-management.md)** — Proposal to research to ADR to verification.
- **[Dependencies Registry](engineering/dependencies.md)** — Approved dependencies and licensing review.
- **[Open Source & Supply Chain Policy](oss/README.md)** — Permitted licenses and patching guidelines.

### Planning & Tickets
- **[Engineering Roadmap](planning/ROADMAP.md)** — Phases 0 through 16 overview.
- **[Phases & Exit Criteria](planning/PHASES.md)** — Deliverables and rollback strategies.
- **[Dependency Graph](planning/DEPENDENCIES.md)** — Inter-subsystem prerequisite tree.
- **[Definition of Done](planning/DEFINITION-OF-DONE.md)** — Mandatory standards for ticket completion.
- **[Changelog of Decisions](planning/CHANGELOG-OF-DECISIONS.md)** — Immutable ledger of accepted decisions.
- **[Ticket Backlog](planning/BACKLOG.md)** — DEBO-0001 through DEBO-0034 detailed tickets.
- **[Project Status Dashboard](../PROJECT_STATUS.md)** — Live phase tracking and milestone ledger.


## Documentation Quality

The Phase 0 documentation reconciliation record is maintained in [documentation-audit.md](audits/documentation-audit.md).
