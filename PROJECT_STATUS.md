# Debo Project Status Dashboard

## Additional audit override — action execution fail-closed (2026-10-25)

- Current `main` HEAD: `73d73da1af6806355cde03df8814f1e4e71689a7`. Candidate branch: `audit/action-executor-no-fake-success-2026-10-25`; source-code head `b9113d28abf56a00df5cbad4ac52356896698641` contains the executor and regression-test changes. At final verification before this documentation refresh, branch HEAD was `bce2c262e4215120b9b0dd20c06a2f58bd172a13` and GitHub compare reported 31 commits ahead / 2 behind `main`. This is a dated snapshot; report/status documentation commits being written now will advance the branch. The candidate is based on approval-hardening ref `25dd31bc143aab83bcf606c5c6346c57637e7f9f` and remains unmerged.
- Other candidate refs rechecked: approval hardening `25dd31bc143aab83bcf606c5c6346c57637e7f9f`; privacy fail-closed `dd349ec754bd87bb9056fc052281226b4677b9ac`; memory-provider hardening `160278e8110ff3e14c4ed241654b2f327baae6ef`.
- Source audit found three related action-path failures: `ActionExecutor` fabricated success when no handler was registered; caller-supplied `riskTier` could downgrade a destructive tool; and the supervisor synthesized success without checking the executor result.
- Candidate code commits: `4f92a6813851c93af639ac07ff492be3e8402830` binds approval verification to the pending approval ID; `a816f979a5d3efe40ec30c915ccf4806ec9c4a93` requires a registered handler and resolves risk without trusting caller fields; `b46c7ad742f26be94dd0e0d10074eacc77d4508e` makes supervisor failures explicit; `b5e04e20342d93a0289332d5fd91d32a6ce00dde` adds regression coverage; `b9113d28abf56a00df5cbad4ac52356896698641` formats the risk policy; security-spec alignment is in `4bdeac13eac37d60fa7c1c94b9899167f0525759`.
- Updated audit report commit: `deec449cca7dd8ba3ba5b1364b289e86667b33aa`.
- Candidate tests cover attempted risk-tier downgrade, missing action handlers, supervisor false-success behavior, and approval-ID binding. Static source assertions passed while preparing the patch. Tests have **not** been executed.
- Environment recheck: Node.js `v22.16.0`, Git `2.47.3`, and global `tsc` are present; Bun is absent; Git cannot resolve `github.com`; no repository checkout or dependency installation is available locally. GitHub Actions returned zero runs for the inspected candidate head, and commit `b9113d28abf56a00df5cbad4ac52356896698641` has no status checks.
- Remaining blockers include a server-owned approval issuance/UI flow, durable idempotent action execution, durable tenant-bound LangGraph checkpointing, genuine model-backed reasoning, complete multi-store privacy export/erasure, and deployment smoke tests.
- **Readiness remains NOT VERIFIED.** Do not merge this candidate until relevant tests, typecheck, lint, build, and deployment checks pass.


## Current audit override — 2026-10-25 (latest source re-audit)

The phase ledger and earlier verification counts below are historical records, not proof that the current main branch is production-ready.

### Current repository evidence
- Application-code HEAD audited before the status-only correction: `373aac4c1b7d2470055d5b3f5d65712341be7be4` (`fix(ci): make test:python robust across local venvs and standard python environments`). The subsequent main commit changes status documentation only, not application code.
- GitHub Actions workflow-runs endpoint returned `total_count: 0`; no run was available to validate the current head.
- This execution environment has Node.js and Git, but no Bun executable. A shallow clone attempt failed because the environment could not resolve `github.com`. Therefore no build, typecheck, lint, or test result is claimed for this run.
- Source inspection found a critical approval-gate gap in `apps/web/src/app/api/agent/ui-actions/route.ts`: destructive approval accepts a token by prefix/length only, and an unimplemented sensitive action can fall through to a generic `completed` response.
- Source inspection found a second approval gap in `packages/agent/src/graph.ts`: `resumeWithApproval()` accepts a caller-supplied approval ID without invoking the HMAC verifier and returns a synthesized “executed successfully” message. The current test uses a fabricated approval string, so it does not prove cryptographic approval.
- These findings conflict with `AGENTS.md`, `docs/specs/security-spec.md`, and the human-approval invariants in the agent safety module. They are open production blockers pending a tested fix.

### Historical baseline (not freshly verified)
Earlier records claim 198 TypeScript tests, 7 Python tests, 16 package typechecks, and a successful Next.js build. Those results were not reproduced against the current head in this audit and must not be treated as current CI evidence.

**Current readiness: NOT VERIFIED — production use is blocked until approval verification is enforced, regression tests pass, all build gates run successfully, and deployment smoke tests are completed.**

### Candidate approval-gate remediation — unverified branch only
- Branch: `audit/approval-gate-hardening-2026-10-25`.
- Candidate code commits: `c2715c9` (user/risk binding), `7be3676` (graph approval verification and real-executor requirement), `d8feb60` (UI route fail-closed verification), `1a5231a` (UI regression tests), `ff6d3cc` (cleanup), and `363111d` (agent regression tests).
- The candidate closes the token-prefix acceptance path and removes synthetic success from approval resumption. It also deliberately returns HTTP 501 where no sensitive-action executor exists.
- Static source assertions passed, but the new tests and all build gates remain unexecuted. These commits are **not merged to main** and must not be counted as completed or verified until Bun tests, typecheck, lint, build, and deployment smoke tests pass.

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
- **Current readiness**: **NOT VERIFIED — the feature inventory and historical phase ledger are not production evidence. Approval-gate bypasses were found in the audited application-code revision; no current-head CI run, complete build/test gates, or deployment smoke tests are available. See the current audit override above.**


## Follow-up security audit — approval parameter canonicalization (2026-10-25)

- Candidate branch: `audit/approval-gate-hardening-2026-10-25`; remains unmerged and unverified.
- Source commit: `cc57e0b24aab4e70eef8175e0bf454816abf945b`. Regression test commit: `97189563cdd0ade4e0f5759e4b2ead52442db682`.
- Finding: `hashParameters()` sorted only top-level keys and copied them into a normal object. A JSON `__proto__` property can be lost during assignment, making a parameter object hash the same as an object without that key. Nested object key ordering was also not canonicalized.
- Candidate fix: recursively sort object keys and use null-prototype objects so `__proto__` remains ordinary parameter data. Added a regression test for nested-key order and for rejecting a signed approval when the parameters contain a `__proto__` key not present at signing time.
- Verification: source assertions confirm the recursive canonicalizer and regression test are present. **The test has not executed**; Bun is absent, repository DNS/clone access is blocked, and the candidate has no reported CI run/status. Typecheck, lint, full tests, build, and smoke tests remain unverified.
- Other approval blockers remain: there is no verified server-owned approval issuance/UI flow, no production sensitive-action executor with enforced idempotency, and the default graph checkpointer is in-memory. The branch was already 2 commits behind `main` before this follow-up; it must be synchronized and reviewed after executable checks are restored.

**Readiness remains NOT VERIFIED. Do not merge this branch until the new regression test and all relevant security/build gates pass.**


## Follow-up audit — UI action evidence and provider failure truthfulness (2026-10-25)

- Candidate route commit: `8f263d8881f516009e93985907564f6fd313e166`. Regression tests: `09a2d405e4178a241562d7a30d28310ecec0bd99`.
- Finding: `inspect_citation` returned `verified: true` and confidence `1.0` using only caller-supplied quote fields, without resolving a canonical source. Memory search errors were caught and converted into a successful empty result set, which could mislead the UI into presenting a provider outage as “no memories found.”
- Candidate fix: citation inspection returns HTTP 501 until a canonical source resolver exists; memory search failures return HTTP 503 with `MEMORY_PROVIDER_UNAVAILABLE`. Regression tests cover both behaviors.
- Verification: static source assertions confirm the fabricated verification fields are removed and the error paths/tests are present. Tests have **not** run because Bun is unavailable. No current-head CI run/status has been observed; typecheck, lint, full tests, build, and smoke tests remain unverified.
- This candidate branch also contains approval-token hardening and the parameter-hash canonicalization fix. It is still 2 commits behind `main` and must be synchronized after executable verification is available.

**Readiness remains NOT VERIFIED. Keep the branch unmerged.**
