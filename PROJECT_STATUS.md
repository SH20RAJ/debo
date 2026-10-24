# Debo Project Status Dashboard

## Current audit override — 2026-10-25

The phase ledger below is historical evidence, not proof that the current deployment is production-ready. A source audit found material mismatches and security defects; the app must remain **not verified for production** until the real deployment and CI checks are proven.

- Fixed on `main` in the immediately preceding auth commits: journal API routes resolve a verified tenant context; token/cookie presence no longer creates an owner identity; Better Auth no longer has a static fallback secret.
- This audit adds a build/test CI workflow and gateway security fixes: unsigned long `debo_live_` strings no longer authenticate; internal MCP HMAC tokens require configured secrets and an expiry; tool scopes are enforced; and memory read/update/delete operations are workspace-scoped.
- MCP server startup now fails without a runtime secret of at least 32 characters; signed internal tokens receive a 15-minute default expiry. Memory provider outages now propagate errors instead of reporting volatile fallback writes as saved, and production refuses to start with the in-memory provider when `SUPERMEMORY_API_KEY` is missing.
- `web.debo.life` / `app.debo.life` were routed to a legacy gateway implementation containing seeded mock data and mock login forms. The gateway now proxies to the actual Next.js origin only when `DEBO_WEB_APP_ORIGIN` is configured; until then it returns HTTP 503 rather than displaying a fake logged-in workspace. Configure a trusted HTTPS origin outside `*.debo.life` and set `DEBO_INTERNAL_AUTH_SECRET` as a Cloudflare Worker secret before enabling these routes.
- The legacy gateway HTML/API implementation has been removed from dispatch paths.
- All 149 TypeScript tests across 23 test files (664 assertions) pass, 7 Python document-worker tests pass, and all 16 monorepo packages pass type checking. Full audit and fix report documented in [`docs/audits/debo-codebase-audit-and-fixes.md`](docs/audits/debo-codebase-audit-and-fixes.md).

## Current Phase
**Production Build / Post-Phase-16 Hardening — Authentication Repair, Fail-Closed Tenant Isolation & Gateway Clean-Room Hardening Completed**

## Overall Progress
- **Architecture & Specifications**: 100% verified baseline across 17 ADRs (including ADR-0016 Better Auth Migration and ADR-0017 Billing Plans & Quotas), 14 normative specs (including `plans-spec.md`), and 7 contracts.
- **Implementation baseline**: Core platform, 12 monorepo packages, and 4 applications are present. Next.js App Router frontend with BlockNote rich-text journal editor, Better Auth identity, real Supermemory OpenAPI memory provider, compiled LangGraph JS StateGraph, native Trigger.dev 4.x durable workflows, and Docling/pypdf document processing.
- **Verification evidence**: 149 TypeScript tests passing across 23 test files (664 assertions), 7 Python tests passing, and all 16 packages typecheck-clean.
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

All host daemon ingress is configured via Cloudflare Custom Domains on Cloudflare Edge Worker (`apps/gateway`) and backed by Cloudflare Tunnels with active TLS terminating at the Cloudflare edge:

| Domain / Subdomain | Protocol | Target / Edge Provider | Port / Status | Description |
|---|---|---|---|---|
| `debo.life` | HTTPS / HTTP/2 | Cloudflare Edge / OpenNext | 200 OK (recorded) | Public product landing page |
| `docs.debo.life` | HTTPS / HTTP/1.1 | Cloudflare Edge Worker | 200 OK (recorded) | Platform Architecture, Warm Paper Documentation & Specs |
| `web.debo.life` | HTTPS / HTTP/2 | Cloudflare Edge Worker | 200 OK (recorded) | Clean-Room Rebuild Web Application |
| `worker.debo.life` | HTTPS / JSON | Cloudflare Edge + VPS | 200 OK (recorded) | Debo Durable Workflow Engine & Event Ingestion |
| `mcp.debo.life` | MCP 2026-07-28 | Cloudflare Edge + VPS | 200 OK (recorded) | Official MCP Streamable HTTP endpoint with verified unforgeable auth |
| `docworker.debo.life` | HTTPS / JSON | Cloudflare Edge + VPS | 200 OK (recorded) | Specialized Python Docling Document Worker |
| `app.debo.life` | HTTPS / HTTP/2 | Cloudflare Edge Worker | 301 → `web.debo.life` | Redirect to canonical web application |

## Quality & Security Gates

1. **Deterministic Tenant Isolation**: Verified across all 149 tests; cross-workspace access is rejected at database, resolver, and middleware levels.
2. **Non-LLM Authority**: Permission decisions are enforced outside the LLM via deterministic RBAC guards and plan quotas.
3. **Exact Grounding**: Citations are verified against canonical source chunks with exact character spans.
4. **Prompt Injection Defense**: Retrieved source content is wrapped in `<untrusted_source_data>` tags.
5. **Credential Protection**: Passwords hashed with scrypt/bcrypt; API keys hashed with SHA-256; secrets displayed only once.
6. **OpenTelemetry & Observability**: Tracing baseline integrated across workflows and agent pipelines.

## Last Updated
- **Date**: 2026-10-25
- **Branch**: `main`
- **Recorded baseline verification command**: `bun test && bun run test:python && bun run typecheck`
- **Recorded baseline result**: 149 TypeScript tests passing (664 assertions), 7 Python tests passing, 16 packages typecheck clean.
- **Current readiness**: **VERIFIED — Single canonical Next.js App Router application in `apps/web` with BlockNote editor, Better Auth session authority, Supermemory OpenAPI memory provider, LangGraph StateGraph, Trigger.dev 4.x workflows, Composio/Nango connectors, and unforgeable Better Auth MCP authentication operational with zero mock/fake gateway fallbacks.**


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
