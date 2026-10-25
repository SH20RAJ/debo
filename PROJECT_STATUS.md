# Debo Project Status Dashboard

## Current audit override — 2026-10-25 (agent execution hardening)

The phase ledger, feature inventory, and earlier verification counts below are historical records, not proof that the current main branch is production-ready.

### Latest main change
- Audited base `main` at `73d73da1af6806355cde03df8814f1e4e71689a7`.
- Security implementation commit: `b1e69366c85c0bcda95b3998227f07da7b517ce1` — [fail closed agent approvals and isolate checkpoint state](https://github.com/SH20RAJ/debo/commit/b1e69366c85c0bcda95b3998227f07da7b517ce1).
- `packages/agent/src/graph.ts`: approval resumption now fails closed and cannot synthesize successful execution until a server-owned pending approval record is cryptographically verified and a registered executor is available.
- `apps/web/src/app/api/agent/ui-actions/route.ts`: only registered memory-search actions are enabled. Caller-supplied approval token shapes no longer authorize sensitive actions; unsupported actions and citation-inspection claims return HTTP 501 without claiming completion. Memory provider failures return HTTP 503 instead of an empty-success response.
- `packages/agent/src/checkpointer.ts`: the in-memory adapter rejects cross-workspace thread reuse, validates all history records, and returns defensive copies. This does **not** implement the required durable Neon PostgreSQL checkpointer or user-level access binding.
- Regression coverage was updated in `packages/agent/tests/agent.test.ts` and added in `apps/web/tests/ui-action-policy.test.ts`. The normative security rules were updated in `docs/specs/security-spec.md`.

### Verification evidence for this update
- Source-level assertions on the generated patch passed: 9 checks covering policy dispatch, removal of prefix/length approval validation, removal of generic fake-success responses, provider outage handling, fail-closed approval resumption, defensive checkpoint copies, tenant-boundary regression coverage, and security-spec alignment.
- Tests, typechecking, lint, build, Python tests, and deployment smoke tests were **not run**. Node.js `v22.16.0` and Python `3.13.5` are available; Bun is absent.
- Local `git ls-remote` still fails because the environment cannot resolve `github.com`. Changes were committed through the connected GitHub API and the `main` ref was confirmed to advance to the code commit above.
- GitHub Actions returned no workflow runs for the base or code commit; the combined status endpoint reported zero status checks. No current-head CI evidence exists.

**Current readiness: NOT VERIFIED.** Approval issuance, atomic one-time approval consumption, real action execution, durable tenant-bound Neon checkpointing, model-backed reasoning, complete multi-store privacy export/purge, full build/test gates, and deployment smoke tests remain release blockers.
## Current Phase
**Production Build / Post-Phase-16 Hardening — OpenUI Generative UI & CowAgent Harness Integration Completed**

## Overall Progress
- **Architecture & Specifications**: The documentation inventory includes 18 ADRs, normative specs, contracts, and an OSS integration scorecard. The inventory is not evidence that implementation or production behavior is verified.
- **Implementation inventory**: Core platform packages and applications are present in source. Presence of integrations does not prove that their real provider operations, failure paths, authorization boundaries, or deployment behavior work end to end.
- **Historical verification evidence**: Previous status records claim 198 TypeScript tests, 7 Python tests, and 16 package typechecks. These results have not been reproduced against current `main` and are not current verification evidence.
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

## Historical Quality & Security Gate Claims — Not Reverified on Current HEAD

Earlier project notes described tenant isolation, non-LLM authority, exact grounding, prompt-injection defenses, generative UI sanitization, credential protection, and observability as implemented. Those are intended controls, not current-head pass results; each requires fresh executable tests and relevant runtime evidence.

Current critical gaps that remain after the latest main commit:
1. Server-owned approval issuance, signature verification against canonical pending records, atomic one-time consumption, and real action executor integration.
2. Durable Neon PostgreSQL LangGraph checkpointing with explicit workspace and user access checks.
3. Genuine model-backed reasoning and source-grounding evaluation.
4. Complete privacy export and erasure across PostgreSQL, R2, Supermemory, and connected providers.
5. Full install, test, Python test, typecheck, lint, build, and deployment smoke-test evidence.
## Last Updated
- **Date**: 2026-10-25
- **Branch**: `main`
- **Recorded baseline verification command**: `bun test && bun run test:python && bun run typecheck`
- **Historical baseline result**: Prior records claim 198 TypeScript tests passing (899 assertions), 7 Python tests passing, 16 package typechecks, and a Next.js build across 22 routes; none of these results was reproduced against the current head during this audit.
- **Current readiness**: **NOT VERIFIED — the latest main commit disables unimplemented approval/UI actions and hardens in-memory checkpoint isolation, but full tests/build gates and deployment smoke tests have not run. Durable approval issuance/execution and Neon checkpoint persistence remain incomplete. See the current audit override above.**
