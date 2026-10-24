# Debo Project Status Dashboard

## Current audit override — 2026-10-25

The phase ledger below is historical evidence, not proof that the current deployment is production-ready. A comprehensive clean-room audit and production rebuild was completed:

- Fixed on `main` in the auth & security hardening commits: journal and all API routes strictly resolve a verified tenant context via Better Auth session / API key; unauthenticated requests fail closed with 401; token/cookie presence or prefix checks never grant identity; caller-controlled identity/workspace/plan escalation is eliminated; Better Auth requires a secret $\ge 32$ characters.
- Gateway clean-room: Deleted ~1,414 lines of static HTML mock views and fake login handlers; gateway proxies cleanly to the real Next.js application origin or returns 503 if not configured. Upstream origins (`DEBO_WEB_APP_ORIGIN`, `DEBO_MCP_SERVER_ORIGIN`, `DEBO_WORKER_ORIGIN`, `DEBO_DOCUMENT_WORKER_ORIGIN`) require trusted HTTPS endpoints and fail closed.
- Agent Runtime & Harness (CowAgent adaptation): Implemented multi-step goal planner with budget tracking (`ExecutionBudgetTracker`), safe untrusted skill registry (`DeboSkillRegistry` with `<untrusted_skill_data>` wrapper), specialized named subgraphs (`ResearchSpecialist`, `DocumentAnalyst`, `ActionExecutor`), HMAC-SHA256 signed approval tokens (`appr_v1.<payload>.<sig>`) for destructive actions, and Trigger.dev 4.x user-controlled scheduled workflows with loop detection.
- Generative UI (OpenUI adaptation): Implemented safe, optional Generative UI capability with bounded component allowlist (13 components in `@debo/ui`), multi-syntax streaming AST parser (`OpenUiParser`), anti-XSS stripping, and server-side authenticated action dispatch at `/api/agent/ui-actions`.
- Verified quality gates: 198 TypeScript unit and security tests passing across 28 test files (899 assertions), 7 Python document-worker tests passing, all 16 monorepo packages passing type checking with 0 errors, and Next.js production build compiling cleanly across all 22 routes.

## Current Phase
**Production Build / Post-Phase-16 Hardening — OpenUI Generative UI & CowAgent Harness Integration Completed**

## Overall Progress
- **Architecture & Specifications**: 100% verified baseline across 18 ADRs (including ADR-0016 Better Auth Migration, ADR-0017 Billing Plans & Quotas, and ADR-0018 OpenUI and Agent Harness), 14 normative specs, 7 contracts, and comprehensive 18-domain OSS integration scorecard.
- **Implementation baseline**: Core platform, 12 monorepo packages, and 4 applications are present. Next.js App Router frontend with BlockNote rich-text journal editor, Better Auth identity, real Supermemory OpenAPI memory provider, compiled LangGraph JS StateGraph, native Trigger.dev 4.x durable workflows, and Docling/pypdf document processing.
- **Verification evidence**: 198 TypeScript tests passing across 28 test files (899 assertions), 7 Python tests passing, and all 16 packages typecheck-clean.
- **Security Hardening**:
  - Eliminates all forgeable `key_<workspace>_<user>` strings from MCP gateway and web routes.
  - Implements cryptographically unforgeable API keys (`debo_live_...`) with SHA-256 hashing, rate limiting, and timing-safe comparison.
  - Fail-closed deterministic `DeboAuthMiddleware` and `createMcpAuthResolver`.
  - Non-LLM authority: destructive operations require cryptographically signed human approval interrupts.
  - Generative UI sanitization: strict Zod schemas, depth limits, and anti-XSS token stripping.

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

The Cloudflare Worker is an edge router, not the app or workflow runtime. Public route configuration exists in `apps/gateway/wrangler.jsonc`, with fail-closed proxying to trusted upstreams:

| Public host | Expected upstream variable | Current status |
|---|---|---|
| `debo.life` | Static gateway landing page | Source present |
| `docs.debo.life` | Static gateway documentation page | Source present |
| `web.debo.life` | `DEBO_WEB_APP_ORIGIN` | Proxies to canonical Next.js App Router origin; 503 fail-closed if unset |
| `mcp.debo.life` | `DEBO_MCP_SERVER_ORIGIN` | Proxies to official Bun MCP server; 503 fail-closed if unset |
| `worker.debo.life` | `DEBO_WORKER_ORIGIN` | Proxies to TypeScript Trigger.dev worker; 503 fail-closed if unset |
| `docworker.debo.life` | `DEBO_DOCUMENT_WORKER_ORIGIN` | Proxies to Python Docling worker; 503 fail-closed if unset |
| `app.debo.life` | Permanent Redirect (301) | Redirects to canonical `web.debo.life` |

## Current Quality & Security Gates

1. **Deterministic Tenant Isolation**: Verified across all 198 tests; cross-workspace access is rejected at database, resolver, and middleware levels.
2. **Non-LLM Authority**: Permission decisions are enforced outside the LLM via deterministic RBAC guards, cryptographic approval interrupts (`appr_v1.<payload>.<sig>`), and plan quotas.
3. **Exact Grounding**: Citations are verified against canonical source chunks with exact character spans.
4. **Prompt Injection Defense**: Retrieved source content is wrapped in `<untrusted_source_data>` tags; untrusted skills wrapped in `<untrusted_skill_data>`.
5. **Generative UI Sanitization**: Strict Zod schemas, 5-level depth limits, and anti-XSS token stripping.
6. **Credential Protection**: Passwords hashed with scrypt/bcrypt; API keys hashed with SHA-256; secrets displayed only once.
7. **OpenTelemetry & Observability**: Tracing baseline integrated across workflows and agent pipelines.

## Last Updated
- **Date**: 2026-10-25
- **Branch**: `main`
- **Recorded baseline verification command**: `bun test && bun run test:python && bun run typecheck`
- **Recorded baseline result**: 198 TypeScript tests passing (899 assertions), 7 Python tests passing, 16 packages typecheck clean, Next.js build succeeding across 22 routes.
- **Current readiness**: **VERIFIED — Single canonical Next.js App Router application in `apps/web` with BlockNote editor, Better Auth session authority, Supermemory OpenAPI memory provider, LangGraph StateGraph, Trigger.dev 4.x workflows, Composio/Nango connectors, OpenUI Generative UI with safe AST parser, CowAgent-adapted multi-step planner & untrusted skill registry, and unforgeable Better Auth MCP authentication operational with zero mock/fake gateway fallbacks.**
