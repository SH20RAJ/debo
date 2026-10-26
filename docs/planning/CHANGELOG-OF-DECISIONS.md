## 2026-10-26 — First-party API key management boundary (reviewed base 2e3d68bd21383832318de7565113951b6a7c4f57)

- Hardened API-key creation, update, rotation, listing and revocation HTTP boundaries with streamed JSON limits, strict field/type validation, bounded values, no-store/nosniff response headers and sanitized error mapping.
- Malformed rotation requests now fail before the service is called; existing role checks and tenant-scoped service operations are preserved.
- Regression tests were authored but not run because Bun is unavailable and local GitHub DNS fails. This is source-level hardening only; readiness remains NOT VERIFIED. The implementation commit is the cohesive main-branch commit titled “fix(security): harden first-party API key management boundary”.

## 2026-10-26 — Supervisor checkpoint bypass correction (reviewed base `22429e296c3a17bdc6eb5e2d8ce28b56ba900fb9`)

- The supervisor graph bypassed the shared production checkpoint resolver and constructed an in-memory checkpointer directly. The shared resolver also accepted an arbitrary adapter based only on its public durability marker.
- Implementation commit: [`c8462b6316745b160c6999e074e457572f849787`](https://github.com/SH20RAJ/debo/commit/c8462b6316745b160c6999e074e457572f849787).
- Both graph constructors now use the resolver; production construction remains disabled until a real Neon-backed native LangGraph saver and restart/concurrency/tenant-isolation evidence exist.
- Regression tests were added but not executed. No readiness score changed; see `PROJECT_STATUS.md` and the production audit report for environment and CI evidence.

## 2026-10-26 — Approval audit append-only guard and expiry authorization (reviewed base `896c22e40193b74a8b67db333b30d3038a8901a8`)

- Implementation commit: [`ea3f8224011fedae65e836436ab515188f02e73f`](https://github.com/SH20RAJ/debo/commit/ea3f8224011fedae65e836436ab515188f02e73f).
- Added a database trigger guard against ordinary direct UPDATE/DELETE/TRUNCATE of `tool_approval_events`, retaining nested FK cascades for explicit tenant erasure. A privileged database owner can still alter/disable triggers; least-privilege DB role separation remains open.
- Closed a contract gap by rechecking the operation's required role during lazy expiry transitions.
- Regression assertions were authored but not run. PostgreSQL integration, migration, build gates and deployment remain unverified; no readiness score changed.

## 2026-10-26 — Approval lifecycle SQL primitives (reviewed base `b5b4e05c88491b2b2bf3021f45961c52019f1f06`)

- Added server-only approval issuance, decision, lazy expiry and atomic consumption primitives to `@debo/agent`, using one PostgreSQL statement for each state transition and corresponding event append to remain compatible with the existing Neon HTTP driver.
- No ADR status changed: the service is groundwork only, not connected to a route/graph/executor, and no production action policy is enabled. External writes remain disabled pending idempotent execution and reconciliation.
- Verification remains blocked by missing Bun, unresolved local GitHub DNS, and disabled GitHub Actions. See the current entry in `PROJECT_STATUS.md` and the production audit report.

# Changelog of Architectural Decisions

This ledger records all formal architectural decisions, status transitions, and structural milestones chronologically.

---

## 2026-10-04 — Phase 0 Clean-Room Baseline Established (`f724e9e32223ea31961142c0df044b4022084031`)

### Clean-Room Reset Executed
- **Action**: Complete removal of legacy application code, obsolete configurations, and deprecated frameworks (Mastra, CopilotKit-only bindings, unstructured API routes).
- **Audit**: Verified working tree clean of legacy implementation code; repository baseline established.

### Architecture Decision Records Formally Accepted
- **ADR-0001 (Repository Strategy)**: Accepted Bun Workspaces + Turborepo monorepo architecture.
- **ADR-0002 (Language Strategy)**: Accepted TypeScript as primary platform language; Python isolated to `apps/document-worker`.
- **ADR-0003 (Memory Engine)**: Accepted Supermemory core wrapped behind `MemoryProvider` contract.
- **ADR-0004 (Agent Runtime)**: Accepted LangGraph JS as compiled cyclic state graph engine.
- **ADR-0005 (Workflow Runtime)**: Accepted Trigger.dev v3 for durable execution and background pipelines.
- **ADR-0006 (Agent UI)**: Accepted AG-UI protocol with custom calm editorial Radix/Tailwind components.
- **ADR-0007 (MCP)**: Accepted official Model Context Protocol TypeScript SDK at `mcp.debo.life`.
- **ADR-0008 (Connectors)**: Accepted Composio for agent actions and Nango for data sync.
- **ADR-0009 (Database)**: Accepted Neon Serverless PostgreSQL with Drizzle ORM.
- **ADR-0010 (Storage)**: Accepted Cloudflare R2 for zero-egress immutable object storage.
- **ADR-0011 (Document Processing)**: Accepted Docling for high-fidelity OCR, table extraction, and bounding boxes.
- **ADR-0012 (Deployment)**: Accepted hybrid deployment (Vercel Web + Cloudflare Edge + VPS Workers).
- **ADR-0013 (Observability)**: Accepted OpenTelemetry + LangSmith + Sentry.
- **ADR-0014 (Security)**: Accepted Deterministic Zero-Trust RBAC/ABAC with Non-LLM Authority invariant.
- **ADR-0015 (Multi-Tenancy)**: Accepted User -> Workspace -> Membership tenant hierarchy.

### Documentation & Skills Baseline
- Installed foundational agent skills: `impeccable` (impeccable design system) and `improve-codebase-architecture`.
- Established master rulebook `AGENTS.md` and normative specifications in `docs/specs/*`.
