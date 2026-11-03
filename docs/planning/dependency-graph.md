# Debo Implementation Dependency Graph

This graph is a derived view of the **canonical ticket backlog** in `docs/planning/BACKLOG.md`. Ticket IDs, titles, and prerequisite edges below are copied from each ticket's `## Dependencies` section. The backlog is authoritative; this file is not a second task registry and carries no implementation or verification status.

**Edge direction:** prerequisite → dependent. A downstream task must not be treated as ready merely because its node appears in the graph; the prerequisite ticket must meet the Definition of Done.

```mermaid
graph TD
classDef foundation fill:#1e293b,stroke:#475569,stroke-width:2px,color:#f8fafc;
classDef data fill:#0f766e,stroke:#14b8a6,stroke-width:2px,color:#f0fdfa;
classDef memory fill:#4338ca,stroke:#6366f1,stroke-width:2px,color:#e0e7ff;
classDef agent fill:#7e22ce,stroke:#a855f7,stroke-width:2px,color:#faf5ff;
classDef surface fill:#b45309,stroke:#f59e0b,stroke-width:2px,color:#fef3c7;
classDef platform fill:#155e75,stroke:#0891b2,stroke-width:2px,color:#ecfeff;
classDef connectors fill:#854d0e,stroke:#eab308,stroke-width:2px,color:#fefce8;
classDef security fill:#991b1b,stroke:#ef4444,stroke-width:2px,color:#fef2f2;
    D0001["DEBO-0001: Monorepo Root & Workspace Setup"]:::foundation
    D0002["DEBO-0002: Base TypeScript Configuration & Biome Linting"]:::foundation
    D0003["DEBO-0003: Neon DB Connection & Drizzle ORM Setup"]:::data
    D0004["DEBO-0004: Core Tenancy Schemas (User, Workspace, Member)"]:::data
    D0005["DEBO-0005: Authentication Middleware & Session Verification"]:::platform
    D0006["DEBO-0006: Cloudflare R2 Client & Pre-Signed URL Generator"]:::platform
    D0007["DEBO-0007: Source & Media Relational Ingestion Tables"]:::data
    D0008["DEBO-0008: Memory Provider Interface & Types"]:::memory
    D0009["DEBO-0009: Supermemory Client Adapter Integration"]:::memory
    D0010["DEBO-0010: Hybrid Search & BM25 Keyword Retrieval"]:::memory
    D0011["DEBO-0011: Automated Memory Benchmark Test Harness"]:::memory
    D0012["DEBO-0012: LangGraph Agent Graph Compilation (AskDebo)"]:::agent
    D0013["DEBO-0013: Deterministic Citation Validation Node"]:::agent
    D0014["DEBO-0014: Drizzle Checkpointer for Agent State"]:::agent
    D0015["DEBO-0015: AG-UI Streaming Protocol Route Handler"]:::surface
    D0016["DEBO-0016: Editorial Design Tokens & Radix UI Components"]:::surface
    D0017["DEBO-0017: Interactive Citation Preview Drawer"]:::surface
    D0018["DEBO-0018: Composio Core Integration & Action Gateway"]:::connectors
    D0019["DEBO-0019: Human-in-the-Loop Approval Interruption Node"]:::agent
    D0020["DEBO-0020: Trigger.dev 4.x Project Setup & Task Runner"]:::platform
    D0021["DEBO-0021: Background Document Ingestion Pipeline Task"]:::platform
    D0022["DEBO-0022: Official MCP Server Implementation (apps/mcp)"]:::surface
    D0023["DEBO-0023: Standard Memory & Source MCP Tools"]:::surface
    D0024["DEBO-0024: MCP Apps Sandboxed Decision Canvas"]:::surface
    D0025["DEBO-0025: Python Document Worker Container (Docling OCR)"]:::platform
    D0026["DEBO-0026: OpenTelemetry Distributed Tracing & LangSmith Setup"]:::platform
    D0027["DEBO-0027: Multi-Tenant Security & 10,000-Probe Audit Suite"]:::security
    D0028["DEBO-0028: Atomic Workspace Member Invitation & Role Grant Policy"]:::security
    D0029["DEBO-0029: Canonical Journal-to-Memory Projection & Outbox"]:::memory
    D0030["DEBO-0030: OAuth Consent-Generation-Bound Codes & Refresh Rotation"]:::security
    D0031["DEBO-0031: Current-Role Credential Metadata Listing Authorization"]:::security
    D0032["DEBO-0032: Authenticated Source Upload & Processing API"]:::platform
    D0033["DEBO-0033: Workspace Discovery Without Active Tenant Context"]:::security
    D0034["DEBO-0034: OAuth Consent Screen Application Identity & Redirect Disclosure"]:::security
    D0001 --> D0002
    D0001 --> D0003
    D0002 --> D0003
    D0003 --> D0004
    D0004 --> D0005
    D0001 --> D0006
    D0002 --> D0006
    D0004 --> D0007
    D0006 --> D0007
    D0001 --> D0008
    D0002 --> D0008
    D0008 --> D0009
    D0004 --> D0010
    D0009 --> D0010
    D0010 --> D0011
    D0008 --> D0012
    D0010 --> D0012
    D0012 --> D0013
    D0004 --> D0014
    D0012 --> D0014
    D0005 --> D0015
    D0012 --> D0015
    D0001 --> D0016
    D0002 --> D0016
    D0013 --> D0017
    D0016 --> D0017
    D0004 --> D0018
    D0014 --> D0019
    D0018 --> D0019
    D0001 --> D0020
    D0002 --> D0020
    D0006 --> D0021
    D0007 --> D0021
    D0009 --> D0021
    D0020 --> D0021
    D0004 --> D0022
    D0008 --> D0022
    D0022 --> D0023
    D0022 --> D0024
    D0001 --> D0025
    D0005 --> D0026
    D0012 --> D0026
    D0004 --> D0027
    D0010 --> D0027
    D0022 --> D0027
    D0004 --> D0028
    D0005 --> D0028
    D0007 --> D0029
    D0009 --> D0029
    D0013 --> D0029
    D0020 --> D0029
    D0003 --> D0030
    D0004 --> D0030
    D0005 --> D0030
    D0003 --> D0031
    D0004 --> D0031
    D0005 --> D0031
    D0005 --> D0032
    D0006 --> D0032
    D0007 --> D0032
    D0020 --> D0032
    D0021 --> D0032
    D0004 --> D0033
    D0005 --> D0033
    D0005 --> D0034
    D0030 --> D0034
```

## Canonical ticket mapping

| Ticket | Canonical title | Prerequisites from BACKLOG.md |
|---|---|---|
| DEBO-0001 | Monorepo Root & Workspace Setup | None |
| DEBO-0002 | Base TypeScript Configuration & Biome Linting | DEBO-0001 |
| DEBO-0003 | Neon DB Connection & Drizzle ORM Setup | DEBO-0001, DEBO-0002 |
| DEBO-0004 | Core Tenancy Schemas (User, Workspace, Member) | DEBO-0003 |
| DEBO-0005 | Authentication Middleware & Session Verification | DEBO-0004 |
| DEBO-0006 | Cloudflare R2 Client & Pre-Signed URL Generator | DEBO-0001, DEBO-0002 |
| DEBO-0007 | Source & Media Relational Ingestion Tables | DEBO-0004, DEBO-0006 |
| DEBO-0008 | Memory Provider Interface & Types | DEBO-0001, DEBO-0002 |
| DEBO-0009 | Supermemory Client Adapter Integration | DEBO-0008 |
| DEBO-0010 | Hybrid Search & BM25 Keyword Retrieval | DEBO-0004, DEBO-0009 |
| DEBO-0011 | Automated Memory Benchmark Test Harness | DEBO-0010 |
| DEBO-0012 | LangGraph Agent Graph Compilation (AskDebo) | DEBO-0008, DEBO-0010 |
| DEBO-0013 | Deterministic Citation Validation Node | DEBO-0012 |
| DEBO-0014 | Drizzle Checkpointer for Agent State | DEBO-0004, DEBO-0012 |
| DEBO-0015 | AG-UI Streaming Protocol Route Handler | DEBO-0005, DEBO-0012 |
| DEBO-0016 | Editorial Design Tokens & Radix UI Components | DEBO-0001, DEBO-0002 |
| DEBO-0017 | Interactive Citation Preview Drawer | DEBO-0013, DEBO-0016 |
| DEBO-0018 | Composio Core Integration & Action Gateway | DEBO-0004 |
| DEBO-0019 | Human-in-the-Loop Approval Interruption Node | DEBO-0014, DEBO-0018 |
| DEBO-0020 | Trigger.dev 4.x Project Setup & Task Runner | DEBO-0001, DEBO-0002 |
| DEBO-0021 | Background Document Ingestion Pipeline Task | DEBO-0006, DEBO-0007, DEBO-0009, DEBO-0020 |
| DEBO-0022 | Official MCP Server Implementation (apps/mcp) | DEBO-0004, DEBO-0008 |
| DEBO-0023 | Standard Memory & Source MCP Tools | DEBO-0022 |
| DEBO-0024 | MCP Apps Sandboxed Decision Canvas | DEBO-0022 |
| DEBO-0025 | Python Document Worker Container (Docling OCR) | DEBO-0001 |
| DEBO-0026 | OpenTelemetry Distributed Tracing & LangSmith Setup | DEBO-0005, DEBO-0012 |
| DEBO-0027 | Multi-Tenant Security & 10,000-Probe Audit Suite | DEBO-0004, DEBO-0010, DEBO-0022 |
| DEBO-0028 | Atomic Workspace Member Invitation & Role Grant Policy | DEBO-0004, DEBO-0005 |
| DEBO-0029 | Canonical Journal-to-Memory Projection & Outbox | DEBO-0007, DEBO-0009, DEBO-0013, DEBO-0020 |
| DEBO-0030 | OAuth Consent-Generation-Bound Codes & Refresh Rotation | DEBO-0003, DEBO-0004, DEBO-0005 |
| DEBO-0031 | Current-Role Authorization for Workspace Credential Metadata Listings | DEBO-0003, DEBO-0004, DEBO-0005 |
| DEBO-0032 | Authenticated Source Upload & Processing API | DEBO-0005, DEBO-0006, DEBO-0007, DEBO-0020, DEBO-0021 |
| DEBO-0033 | Workspace Discovery Without Active Tenant Context | DEBO-0004, DEBO-0005 |
| DEBO-0034 | OAuth Consent Screen Application Identity & Redirect Disclosure | DEBO-0005, DEBO-0030 |

## Reconciliation rules

1. `docs/planning/BACKLOG.md` is the canonical engineering ticket registry.
2. Update this graph only from the dependency declarations in the corresponding backlog tickets; do not invent or silently infer edges.
3. Keep `docs/planning/TASKS.yaml` non-authoritative until its legacy IDs, dependencies, statuses, and verification evidence are fully reconciled.
4. A graph node or dependency edge is not evidence that work is implemented, tested, or verified. Use `PROJECT_STATUS.md`, the production completion checklist, and exact-SHA CI evidence for status.
5. If a backlog ticket is added, removed, renamed, or has its prerequisites changed, update this derived graph in the same documentation change and validate that every referenced ID exists exactly once.
