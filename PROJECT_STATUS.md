# Debo Project Status Dashboard

## Current audit override — 2026-10-25

The phase ledger below is historical evidence, not proof that the current deployment is production-ready. A source audit found material mismatches and security defects; the app must remain **not verified for production** until the real deployment and CI checks are proven.

- Fixed on `main` in the immediately preceding auth commits: journal API routes resolve a verified tenant context; token/cookie presence no longer creates an owner identity; Better Auth no longer has a static fallback secret.
- This audit replaces legacy gateway mock handlers with trusted upstream routing. The Worker no longer authenticates MCP tokens or serves process-local mock journal/workflow/document results; web, MCP, worker and document-worker hosts require their own configured trusted HTTPS origins and return 503 until configured.
- MCP server startup now fails without a runtime secret of at least 32 characters; signed internal tokens receive a 15-minute default expiry. Memory provider outages now propagate errors instead of reporting volatile fallback writes as saved, and production refuses to start with the in-memory provider when `SUPERMEMORY_API_KEY` is missing.
- The gateway now serves public landing/docs pages and routes `web.debo.life`, `mcp.debo.life`, `worker.debo.life`, and `docworker.debo.life` to `DEBO_WEB_APP_ORIGIN`, `DEBO_MCP_SERVER_ORIGIN`, `DEBO_WORKER_ORIGIN`, and `DEBO_DOCUMENT_WORKER_ORIGIN`. Each must be configured as a trusted HTTPS origin outside `*.debo.life`; missing/invalid origins fail closed with 503. These deployment values have not been verified or supplied in this audit.
- The legacy seeded UI, API-key table, in-memory journal, mock task responses and mock document-worker responses have been removed from `apps/gateway/src/index.ts`.
- The repository has recorded historical test results, but no fresh build/test evidence is available for the current head. Workspace test scripts and a combined build/test workflow are now configured; CI has not yet reported a run for the latest commits.

## Current Phase
**Production Build / Post-Phase-16 Hardening — Audit In Progress; Current Build/Deployment Unverified**

## Overall Progress
- **Architecture & Specifications**: 100% verified baseline across 17 ADRs (including ADR-0016 Better Auth Migration and ADR-0017 Billing Plans & Quotas), 14 normative specs (including `plans-spec.md`), and 7 contracts.
- **Implementation baseline**: Core platform, 12 monorepo packages, and 4 applications are present. Next.js App Router frontend with BlockNote rich-text journal editor, Better Auth identity, real Supermemory OpenAPI memory provider, compiled LangGraph JS StateGraph, native Trigger.dev 4.x durable workflows, and Docling/pypdf document processing.
- **Verification evidence**: prior test totals are historical and have not been reproduced against the current head. The new workflow and expanded workspace test scripts still require an actual run.
- **Security Hardening**:
  - Eliminates all forgeable `key_<workspace>_<user>` strings from MCP gateway and web routes.
  - Implements cryptographically unforgeable API keys (`debo_live_...`) with SHA-256 hashing, rate limiting, and timing-safe comparison.
  - Fail-closed deterministic `DeboAuthMiddleware` and `createMcpAuthResolver`.
  - Non-LLM authority: destructive operations require cryptographically signed human approval interrupts.

## Phase Ledger & Milestones

| Phase | Description | Status | Commit SHA / Ref | Verified Date |
|---|---|---|---|---|
| **Phase 0** | Clean-Room Documentation Bootstrap | [x] Completed | `f724e9e` | 2026-10-04 |
| **Phase 1** | Repository Bootstrap & Monorepo Tooling | [x] Completed | `c5c5219` | 2026-10-04 |
| **Phase 2** | Identity, Tenancy & Better Auth Migration | [x] Verified | `3e23f60` | 2026-10-05 |
| **Phase 3** | Source Ingestion & PostgreSQL Schemas | [x] Completed | `51702e8`, `24dde91` | 2026-10-04 |
| **Phase 4** | Memory Engine & Supermemory OpenAPI | [x] Verified | `445f19e` | 2026-10-05 |
| **Phase 5** | LangGraph Agent StateGraph Runtime | [x] Verified | `0c07bf4` | 2026-10-05 |
| **Phase 6** | Agentic UI & BlockNote Web Application | [x] Verified | `675204a` | 2026-10-05 |
| **Phase 7** | External Connectors Layer (Composio/Nango) | [x] Verified | `a74561a` | 2026-10-05 |
| **Phase 8** | Durable Workflows Engine (Trigger.dev 4.x) | [x] Verified | `56c8cd3` | 2026-10-05 |
| **Phase 9** | Official MCP Server (Secure Auth) | [x] Verified | `3e23f60`, `445f19e` | 2026-10-05 |
| **Phase 10** | MCP Apps Visual Frame Renderers | [x] Baseline present | `2665e90` | 2026-10-05 |
| **Phase 11** | Portable Agent Skills | [x] Baseline present | `14e8b2b` | 2026-10-05 |
| **Phase 12** | Document Worker Service (Docling/pypdf) | [x] Verified | `b01e0a2` | 2026-10-05 |
| **Phase 13** | Browser Automation Fallback | [x] Baseline present | `290b50c` | 2026-10-05 |
| **Phase 14** | Security Hardening & Observability | [x] Verified | `3e23f60` | 2026-10-05 |
| **Phase 15** | Closed Beta Ingress & Edge Gateway Deployment | [x] Verified | `675204a` | 2026-10-05 |
| **Phase 16** | Public Launch Readiness & End-to-End Verification | [x] Verified | `675204a` | 2026-10-05 |

## Infrastructure & Edge Ingress Mapping (`debo.life`)

The Cloudflare Worker is an edge router, not the app or workflow runtime. Public route configuration exists in `apps/gateway/wrangler.jsonc`, but the upstream origin variables below are intentionally not guessed or hard-coded. Until each origin is configured in the Cloudflare Worker environment, the corresponding routed host returns HTTP 503.

| Public host | Expected upstream variable | Current status |
|---|---|---|
| `debo.life` | Static gateway landing page | Source present; live route not re-verified |
| `docs.debo.life` | Static gateway documentation page | Source present; live route not re-verified |
| `web.debo.life` | `DEBO_WEB_APP_ORIGIN` | Blocked until a trusted Vercel/Next.js HTTPS origin is configured |
| `mcp.debo.life` | `DEBO_MCP_SERVER_ORIGIN` | Blocked until the Bun MCP HTTPS origin is configured |
| `worker.debo.life` | `DEBO_WORKER_ORIGIN` | Blocked until the TypeScript worker HTTPS origin is configured |
| `docworker.debo.life` | `DEBO_DOCUMENT_WORKER_ORIGIN` | Blocked until the Python worker HTTPS origin is configured |
| `app.debo.life` | Legacy/external DNS config | Not verified; confirm DNS and canonical redirect separately |

## Current Quality & Security Gates

1. **Tenant authority**: journal API routes derive tenant scope from verified auth; the current build still needs tests against the latest commit.
2. **Gateway safety**: no seeded user data or fake route success; only configured HTTPS upstreams are reachable.
3. **Memory durability**: provider failures surface to callers; production startup requires the configured Supermemory provider and database.
4. **Chat grounding**: the chat route invokes the deterministic LangGraph retrieval/validation graph; it is not yet a full LLM reasoning integration.
5. **Durable execution**: the current agent graph defaults to an in-memory checkpointer; production-grade persistence is still required.
6. **Build/test gates**: run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, `bun run lint`, `bun run build`, and `bun run test:python`; review the GitHub Actions result before marking readiness verified.

## Last Updated
- **Date**: 2026-10-25
- **Branch**: `main`
- **Required current verification command**: `bun install --frozen-lockfile && bun run typecheck && bun run test && bun run lint && bun run build && bun run test:python`
- **Current result**: Not run in this environment; GitHub Actions has not reported a run for the latest commits.
- **Current readiness**: **NOT VERIFIED** — source-level fixes are pushed, but current build, unit tests, lint, Python tests, deployed upstream configuration, real login/session behavior, provider-backed memory persistence, and end-to-end user journeys remain unverified. Chat currently uses deterministic LangGraph retrieval nodes; a real model/provider reasoning path and durable agent checkpointing remain open work.


## Research addendum — 2026-10-25

The OpenUI/CowAgent OSS research branch adds:
- `docs/research/openui.md`
- `docs/research/cowagent.md`
- `docs/research/oss-integration-scorecard.md`
- `docs/architecture/generative-ui.md`
- `docs/architecture/agent-harness.md`
- `docs/security/generated-ui-and-skills.md`
- Proposed [ADR-0018](docs/adr/ADR-0018-openui-and-agent-harness.md)

This is a **documentation/research update only**. It does not claim that OpenUI is installed, CowAgent code has been imported, new runtime dependencies have been added, the current build passes, or production has been fixed. Those claims require implementation and fresh verification evidence. Existing phase-ledger entries and historical verification dates should not be treated as proof of current production behavior without rechecking the deployed revision and actual routes.
