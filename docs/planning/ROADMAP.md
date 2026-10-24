# Debo Engineering Roadmap (Historical Phases 0–16 + Current Hardening)

This document preserves the original phase sequence as historical planning context. It is not a live implementation or deployment status source. Use [PROJECT_STATUS.md](../../PROJECT_STATUS.md) for the current ledger and require fresh build, security and deployment evidence before trusting a phase as verified.

The repository now contains application code and multiple implementation paths; therefore the historical “zero application code” statement below must not be used as a current description.

---

## Roadmap Phases Overview

```text
Phase 0  ── Clean-Room Documentation & Architecture (historical baseline)
   │
Phase 1  ── Monorepo Tooling & Repository Bootstrap
   │
Phase 2  ── Identity, Tenancy & Deterministic Auth
   │
Phase 3  ── Source Ingestion & Cloudflare R2 Storage
   │
Phase 4  ── Memory Engine Integration & Grounding Evals
   │
Phase 5  ── LangGraph Agent Orchestration
   │
Phase 6  ── AG-UI Protocol & Editorial Presentation
   │
Phase 7  ── External Connectors (Composio / Nango)
   │
Phase 8  ── Durable Workflows (Trigger.dev 4.x)
   │
Phase 9  ── Model Context Protocol (MCP) Server
   │
Phase 10 ── MCP Apps & Interactive Host Frames
   │
Phase 11 ── Portable Agent Skills Publishing
   │
Phase 12 ── Document Processing Worker (Python + Docling)
   │
Phase 13 ── Browser Automation Fallback (Stagehand)
   │
Phase 14 ── Security Hardening & Observability (LangSmith / OTel)
   │
Phase 15 ── Beta Release (Closed Community)
   │
Phase 16 ── Public Launch
```

---

## Phase Schedule & Focus

- **Phase 0 — Clean-Room Documentation (historical milestone)**:
  - Original deliverable: architecture, research scorecards, ADRs, specs, data models, and backlog.
  - Historical statement only: "zero application code written" described the initial clean-room stage, not the current repository. Confirm present-day implementation from source and tests.
- **Phase 1 — Repository Bootstrap**:
  - Deliverable: Bun workspaces, Turborepo setup, TypeScript project configs, Biome linter, initial GitHub CI.
- **Phase 2 — Identity & Tenancy**:
  - Deliverable: Better Auth integration with Drizzle adapter and @better-auth/api-key plugin, `User`, `Workspace`, and `WorkspaceMember` Drizzle schemas in Neon PostgreSQL.
- **Phase 3 — Source Ingestion**:
  - Deliverable: Cloudflare R2 client in `@debo/storage`, pre-signed URL upload endpoint, and `Source` entity tracking.
- **Phase 4 — Memory Subsystem**:
  - Deliverable: `@debo/memory` provider layer, Supermemory integration, hybrid vector search, and evaluation benchmark runner.
- **Phase 5 — Agent Runtime**:
  - Deliverable: LangGraph compiled state graph (`AskDebo`), citation validation node, checkpointing in PostgreSQL.
- **Phase 6 — Agent UI**:
  - Deliverable: AG-UI streaming protocol handlers in Next.js, editorial component library in `@debo/ui`.
- **Phase 7 — Connectors**:
  - Deliverable: `@debo/connectors`, Composio action integration, Google Calendar and Gmail tools with approval gates.
- **Phase 8 — Durable Workflows**:
  - Deliverable: Trigger.dev 4.x integration, background file ingestion and embedding pipeline.
- **Phase 9 — Model Context Protocol**:
  - Deliverable: `apps/mcp` standalone server, stdio & SSE transports, 21 standard Debo MCP tools.
- **Phase 10 — MCP Apps**:
  - Deliverable: Sandboxed UI resource frames for decision trees and source citations in Claude Desktop.
- **Phase 11 — Skills**:
  - Deliverable: `skills/` validated and published to the open skills directory (`skills.sh`).
- **Phase 12 — Document Worker**:
  - Deliverable: `apps/document-worker` Python container, Docling layout parser, table extraction.
- **Phase 13 — Browser Automation**:
  - Deliverable: Stagehand fallback browser agent running in isolated container.
- **Phase 14 — Security Hardening & Observability**:
  - Deliverable: OpenTelemetry tracing, LangSmith tracing, Sentry integration, 10,000-probe privacy audit.
- **Phase 15 — Closed Beta**:
  - Deliverable: Invitation-only deployment to 100 power users; performance and latency tuning.
- **Phase 16 — Public Launch**:
  - Deliverable: Production deployment at `app.debo.life` and open-source release announcement.


## Current follow-up work (research added 2026-10-25)

- Treat the current repository/security audit and production-build reproducibility as release blockers before adding features.
- [OpenUI research](../research/openui.md), [CowAgent research](../research/cowagent.md), and the [OSS integration scorecard](../research/oss-integration-scorecard.md) describe candidates and acceptance gates; no package installation or runtime integration is implied by those documents.
- [Generative UI architecture](../architecture/generative-ui.md), [agent harness architecture](../architecture/agent-harness.md), and [ADR-0018](../adr/ADR-0018-openui-and-agent-harness.md) describe a proposed direction pending compatibility, license, security and build validation.
- Keep LangGraph JS as the primary agent runtime unless ADR-0004 is formally reconsidered with evidence. Do not add overlapping agent/workflow/telemetry packages just to maximize the dependency count.
