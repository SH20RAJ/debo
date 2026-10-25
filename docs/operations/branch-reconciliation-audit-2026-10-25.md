# Debo Live Branch Reconciliation Audit — 2026-10-25

## Scope and method

This review compares every live branch ref in `SH20RAJ/debo` with the live `main` head `45ff210370d23659372cbd6927ce6d7c0e424201` using GitHub's compare endpoint. It also inspects current source at the relevant high-risk files and checks the governing `AGENTS.md`, architecture documents, ADRs, specs/contracts, roadmap, and `PROJECT_STATUS.md`.

This is a source/diff audit, not a successful build or runtime verification. Branches are **not merged wholesale**: several are substantially divergent from main, and the useful security ideas are to be ported as focused patches only when their tests and checks can be run.

## Follow-up implementation — ActionExecutor safety port (2026-10-25)

- Base `main` was rechecked at `9a6a3f54623ba7056655cef276674fa07ca01be0`. The earlier table below remains a historical comparison against `45ff210370d23659372cbd6927ce6d7c0e424201`.
- The no-fake-success/caller-risk-downgrade fix has been ported selectively: no unregistered or inherited handler can run; caller-supplied risk is ignored; read-only execution requires explicit server risk metadata and a canonical server authorization callback; write-capable/sensitive actions remain disabled pending idempotent executors and durable approval issuance/atomic consumption.
- The separate supervisor resume path is now explicitly disabled, and failure messages no longer claim that an action succeeded. Regression tests were added but have not been executed because Bun is absent and GitHub DNS resolution is blocked.
- This follow-up does **not** complete the approval lifecycle or make readiness verified. Strict Supermemory response validation and truthful public readiness claims remain outstanding.

## Findings by live branch

| Branch | Live HEAD | Delta vs main | Decision |
|---|---|---:|---|
| `audit/action-executor-no-fake-success-2026-10-25` | `cde9682fb01ae79522f5d74407323eb1cd3263ae` | 33 ahead / 11 behind | ADOPT SELECTIVELY |
| `audit/approval-gate-hardening-2026-10-25` | `4e5d839533f14b537dcc4b465dbf17b239e3b626` | 27 ahead / 11 behind | ADOPT SELECTIVELY |
| `audit/memory-provider-fail-closed-2026-10-25` | `160278e8110ff3e14c4ed241654b2f327baae6ef` | 15 ahead / 9 behind | ADOPT SELECTIVELY |
| `audit/public-readiness-claims-2026-10-25` | `6c93f326802b872898a222693bd8edf2410cc8d8` | 4 ahead / 9 behind | ADOPT SELECTIVELY |
| `audit/privacy-export-purge-fail-closed-2026-10-25` | `dd349ec754bd87bb9056fc052281226b4677b9ac` | 6 ahead / 9 behind | DO NOT MERGE. Main already paginates the journal export, marks exportScope.completeness as partial, names excluded stores, uses Cache-Control: no-store, and makes purge owner-only HTTP 501 with no delete side effects; the UI explains that export is partial and purge unavailable. The branch’s HTTP 501 export is more restrictive than necessary while the existing export remains explicitly labelled partial. Full multi-store export/erasure remains a blocker. |
| `audit/checkpointer-tenant-isolation-2026-10-25` | `66a391bace3b535a3fbe934a5f8e7e62b0a12cc6` | 4 ahead / 9 behind | DO NOT PORT DUPLICATE CODE. Current main already deep-copies checkpoint states/records and validates every record in history; the candidate validates fewer paths and is not a durable implementation. The missing work is transactional Neon checkpoint storage with both workspace and user access binding. |
| `audit/frontend-stack-2026-10-05` | `1c8a79eb742c5ed126b5f87c99a52d49f6809acf` | 5 ahead / 62 behind | DO NOT MERGE. It is a stale shortened TASKS.yaml/status ledger and would roll back current planning detail. Mine its blocked work inventory as leads only; re-check each against current source/contracts. |
| `ai-audit-fixes-2026-09-24` | `9f1e940fc9385dec812f468528aba0a099af5e74` | 1 ahead / 196 behind | DO NOT MERGE. Its only delta targets apps/website/src/app/api/media/upload/route.ts, and apps/website/ does not exist in the current main tree. It is an obsolete implementation path, not a current app fix. |
| `audit/2026-10-06-production-readiness` | `675204a3f3b1d7616d934e5a30a0ff7c714c7d25` | 0 ahead / 56 behind | ARCHIVE/NO ACTION. No unique diff against main. |
| `audit/2026-10-07-production-readiness` | `a549fce1934bea44ca9ac84c5b280a82825f4ba8` | 2 ahead / 56 behind | DO NOT MERGE. The dependency inventory is stale (for example, older LangGraph/MCP/Better Auth version ranges) compared with current package manifests. Re-audit the current dependency document independently; do not roll current versions backward. |
| `audit/2026-10-08-production-readiness` | `675204a3f3b1d7616d934e5a30a0ff7c714c7d25` | 0 ahead / 56 behind | ARCHIVE/NO ACTION. Same head as the older 2026-10-06 readiness branch; no unique diff. |
| `better-auth-migration` | `675204a3f3b1d7616d934e5a30a0ff7c714c7d25` | 0 ahead / 56 behind | ARCHIVE/NO ACTION. No unique diff against main; current auth work is already represented in history. |
| `docs/context7-security-followup` | `ca7725cb3ca9be8b8bbf71022fb09f87b2cc9d78` | 0 ahead / 47 behind | ARCHIVE/NO ACTION. No unique diff against main. |
| `docs/openui-cowagent-oss-research` | `307930d47de35e8d0b37ad71716189422884712e` | 1 ahead / 49 behind | DO NOT MERGE. Its documentation delta is obsolete relative to main’s current research correction. ADR-0018 is still proposed, official @openuidev/CopilotKit packages are not installed, and the custom Debo renderer is not either official runtime. Continue only after a bounded POC and security/build gates. |
| `fix/debo-security-seo-hardening-2026-09-24` | `17e6040478461c4ab3d0a301fbab807661f0ad78` | 0 ahead / 118 behind | ARCHIVE/NO ACTION. No unique diff against main. |
| `minimal-landing` | `891519d2f19b10e08c3e4071de5165eb6a0fa861` | 0 ahead / 380 behind | ARCHIVE/NO ACTION. No unique diff; far behind current application architecture. |
| `old-discard-4-oct-2026` | `a0272adea567616c65e63d97d9e495fd597b0e2a` | 0 ahead / 116 behind | ARCHIVE/NO ACTION. No unique diff against main. |

### Detailed decisions

#### 1. `audit/action-executor-no-fake-success-2026-10-25`

- **Live HEAD:** `cde9682fb01ae79522f5d74407323eb1cd3263ae`
- **Compared with main:** 33 ahead / 11 behind
- **Decision:** ADOPT SELECTIVELY — highest priority. The handler-missing synthetic SUCCESS and caller-supplied risk downgrade are real defects in main’s ActionExecutor. Port the fail-closed handler check, trusted risk resolution, input shape validation, strict user/workspace/tool/risk/parameter/approval-ID verification, and tests. Do not transplant the entire divergent branch; no durable one-time approval consumer or canonical issuance flow is supplied.

#### 2. `audit/approval-gate-hardening-2026-10-25`

- **Live HEAD:** `4e5d839533f14b537dcc4b465dbf17b239e3b626`
- **Compared with main:** 27 ahead / 11 behind
- **Decision:** ADOPT SELECTIVELY — high priority cryptographic safeguards and regression cases. The branch improves parameter canonicalization and approval binding, but the candidate still is not production approval issuance: there is no canonical server-owned approval writer/UI, durable Neon compare-and-set consumer, or real idempotent tool integration. Keep main’s resumeWithApproval fail-closed until those are implemented together.

#### 3. `audit/memory-provider-fail-closed-2026-10-25`

- **Live HEAD:** `160278e8110ff3e14c4ed241654b2f327baae6ef`
- **Compared with main:** 15 ahead / 9 behind
- **Decision:** ADOPT SELECTIVELY — high priority. Main’s adapter still manufactures IDs/confidence or returns empty success-like data for malformed successful HTTP responses, and profile() degrades to synthetic data on network/provider failure. Port strict JSON/result validation, non-empty provider ID requirements, real bounded scores, requested type/source/confidence filtering, and regression tests.

#### 4. `audit/public-readiness-claims-2026-10-25`

- **Live HEAD:** `6c93f326802b872898a222693bd8edf2410cc8d8`
- **Compared with main:** 4 ahead / 9 behind
- **Decision:** ADOPT SELECTIVELY — high priority. The current gateway still advertises unverified production health, zero cross-tenant leakage, zero hallucinations, fabricated 98% confidence, fake citation offsets, and hard-coded 200 OK for remote services. Port truthful copy and gateway regression tests. Also fix apps/web/src/app/page.tsx separately; the branch does not correct its overclaims.

#### 5. `audit/privacy-export-purge-fail-closed-2026-10-25`

- **Live HEAD:** `dd349ec754bd87bb9056fc052281226b4677b9ac`
- **Compared with main:** 6 ahead / 9 behind
- **Decision:** DO NOT MERGE. Main already paginates the journal export, marks exportScope.completeness as partial, names excluded stores, uses Cache-Control: no-store, and makes purge owner-only HTTP 501 with no delete side effects; the UI explains that export is partial and purge unavailable. The branch’s HTTP 501 export is more restrictive than necessary while the existing export remains explicitly labelled partial. Full multi-store export/erasure remains a blocker.

#### 6. `audit/checkpointer-tenant-isolation-2026-10-25`

- **Live HEAD:** `66a391bace3b535a3fbe934a5f8e7e62b0a12cc6`
- **Compared with main:** 4 ahead / 9 behind
- **Decision:** DO NOT PORT DUPLICATE CODE. Current main already deep-copies checkpoint states/records and validates every record in history; the candidate validates fewer paths and is not a durable implementation. The missing work is transactional Neon checkpoint storage with both workspace and user access binding.

#### 7. `audit/frontend-stack-2026-10-05`

- **Live HEAD:** `1c8a79eb742c5ed126b5f87c99a52d49f6809acf`
- **Compared with main:** 5 ahead / 62 behind
- **Decision:** DO NOT MERGE. It is a stale shortened TASKS.yaml/status ledger and would roll back current planning detail. Mine its blocked work inventory as leads only; re-check each against current source/contracts.

#### 8. `ai-audit-fixes-2026-09-24`

- **Live HEAD:** `9f1e940fc9385dec812f468528aba0a099af5e74`
- **Compared with main:** 1 ahead / 196 behind
- **Decision:** DO NOT MERGE. Its only delta targets apps/website/src/app/api/media/upload/route.ts, and apps/website/ does not exist in the current main tree. It is an obsolete implementation path, not a current app fix.

#### 9. `audit/2026-10-06-production-readiness`

- **Live HEAD:** `675204a3f3b1d7616d934e5a30a0ff7c714c7d25`
- **Compared with main:** 0 ahead / 56 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff against main.

#### 10. `audit/2026-10-07-production-readiness`

- **Live HEAD:** `a549fce1934bea44ca9ac84c5b280a82825f4ba8`
- **Compared with main:** 2 ahead / 56 behind
- **Decision:** DO NOT MERGE. The dependency inventory is stale (for example, older LangGraph/MCP/Better Auth version ranges) compared with current package manifests. Re-audit the current dependency document independently; do not roll current versions backward.

#### 11. `audit/2026-10-08-production-readiness`

- **Live HEAD:** `675204a3f3b1d7616d934e5a30a0ff7c714c7d25`
- **Compared with main:** 0 ahead / 56 behind
- **Decision:** ARCHIVE/NO ACTION. Same head as the older 2026-10-06 readiness branch; no unique diff.

#### 12. `better-auth-migration`

- **Live HEAD:** `675204a3f3b1d7616d934e5a30a0ff7c714c7d25`
- **Compared with main:** 0 ahead / 56 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff against main; current auth work is already represented in history.

#### 13. `docs/context7-security-followup`

- **Live HEAD:** `ca7725cb3ca9be8b8bbf71022fb09f87b2cc9d78`
- **Compared with main:** 0 ahead / 47 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff against main.

#### 14. `docs/openui-cowagent-oss-research`

- **Live HEAD:** `307930d47de35e8d0b37ad71716189422884712e`
- **Compared with main:** 1 ahead / 49 behind
- **Decision:** DO NOT MERGE. Its documentation delta is obsolete relative to main’s current research correction. ADR-0018 is still proposed, official @openuidev/CopilotKit packages are not installed, and the custom Debo renderer is not either official runtime. Continue only after a bounded POC and security/build gates.

#### 15. `fix/debo-security-seo-hardening-2026-09-24`

- **Live HEAD:** `17e6040478461c4ab3d0a301fbab807661f0ad78`
- **Compared with main:** 0 ahead / 118 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff against main.

#### 16. `minimal-landing`

- **Live HEAD:** `891519d2f19b10e08c3e4071de5165eb6a0fa861`
- **Compared with main:** 0 ahead / 380 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff; far behind current application architecture.

#### 17. `old-discard-4-oct-2026`

- **Live HEAD:** `a0272adea567616c65e63d97d9e495fd597b0e2a`
- **Compared with main:** 0 ahead / 116 behind
- **Decision:** ARCHIVE/NO ACTION. No unique diff against main.


## Current-main issues confirmed by source review

### P0 — ActionExecutor can manufacture a successful result

Current `packages/agent/src/specialists/action-executor.ts` returns a synthetic `status: 'SUCCESS'` result when no tool handler is registered. It also accepts caller-supplied `riskTier` and uses it in the approval decision. This violates `docs/specs/security-spec.md` and ADR-0014: a claimed result must correspond to a real registered handler, and the caller/model cannot downgrade an action's risk. The action-executor branch has useful fixes, but should be ported selectively with regression tests rather than merged wholesale.

### P0 — Approval verification remains incomplete

The current verifier does not recursively canonicalize parameter objects and does not reject a missing/weak secret before verification. The safe parts of the approval candidates add recursive canonicalization, strict secret checks, and bindings to authenticated user, pending approval ID, tool, immutable risk tier, and exact parameters. They do **not** provide a complete production approval lifecycle: current main intentionally refuses resume; no server-owned durable pending-approval issuance/confirmation endpoint, Neon atomic one-time consumption, or real idempotent executor is wired. Do not enable resumption as part of a partial port.

### P0 — Supermemory adapter can turn malformed success into invented data

Current `packages/memory/src/supermemory.ts` silently substitutes an empty object on malformed JSON, can fabricate IDs, and assigns optimistic default confidence/scores. Its profile method can synthesize a profile after provider failure. That risks disguising malformed responses/outages as valid memory data. The memory-provider branch adds strict parsing/response validation and meaningful filter enforcement; port those changes and its tests.

### P0 — Public gateway makes unsupported readiness claims

Current `apps/gateway/src/index.ts` includes claims like `PRODUCTION BUILD ACTIVE`, `0.00% CROSS-TENANT LEAKAGE`, `98% CONFIDENCE`, `zero hallucinations`, an apparently exact citation offset, and hard-coded `200 OK` statuses for upstream services. There are no checks/runs on this main head to substantiate those claims. Port the public-readiness candidate’s wording and regression tests. The Next.js landing page also contains overly absolute language and needs a separate copy audit; it is unchanged by that branch.

### P0 — New deployment script needs a safe execution boundary

Current `scripts/pull-verify-deploy.sh` rebases the current checkout onto `origin/main` whenever the SHAs differ, without checking that the checkout is on `main`, the worktree is clean, or local-only commits are absent. That can cause the script to deploy a rebased local commit rather than simply verifying and deploying the approved main head. It also deploys the gateway only, despite a generic “deployment successful” banner. Before relying on it, require a clean main checkout, use safe fast-forward-only sync semantics, print the exact deployed commit and service, and distinguish gateway deployment from overall Debo deployment. This script was reviewed only; it was not run.

### P1 — Privacy export/purge candidate is not necessary as a wholesale merge

Current main’s export is journal-only, but `buildJournalExportData()` explicitly declares `completeness: "partial"`, lists excluded stores, and the UI labels it “Export Journal Entries (Partial)”. It pages through the journal and sends `Cache-Control: no-store`. Purge is owner-authenticated HTTP 501 and performs no deletion; the UI says it is unavailable. Those safeguards already exist on main. The privacy candidate disables partial export entirely, but is not needed to correct a false “complete archive” success because the current response and UI explicitly disclose scope. Full portability/erasure is still a hard production blocker.

### P1 — Checkpointer candidate is redundant

Current main’s in-memory checkpointer returns deep/defensive copies and validates every record in a history before returning it. The candidate branch duplicates older code and does not provide Neon persistence or user-level access binding. Do not transplant it; implement a transactional Neon checkpointer with workspace + user ownership, then test restart persistence and cross-tenant/thread collisions.

### P1 — OpenUI research does not mean official runtime integration

The current repository contains a Debo-owned renderer/parser, not official OpenUI Lang or CopilotKit Open Intelligent UI packages. Neither framework appears in the web/UI package manifests or lockfile; ADR-0018 remains proposed. The docs-only branch must not be treated as code integration. Keep the renderer opt-in and only run a bounded, allowlisted POC after compatibility, licensing, XSS, accessibility, streaming and build checks.

## Recommended implementation order

1. Port and test fail-closed ActionExecutor and immutable server risk mapping.
2. Harden approval parameter hashing and token verification, but keep graph resume disabled until durable server-owned issuance + atomic one-time consumption + real idempotent executor exist.
3. Port Supermemory malformed-response/failure validation and add regression tests.
4. Remove unsubstantiated claims from gateway and Next.js landing copy; keep static pages explicit about unverified health.
5. Harden the deployment script to refuse dirty/non-main/extra-commit checkouts and report exactly what service was deployed.
6. Implement the durable Neon checkpointer with workspace/user binding.
7. Finish full privacy export/erasure across PostgreSQL, R2, Supermemory, and supported connected providers.
8. Only after the above blockers: complete the official OpenUI Lang POC; do not install CopilotKit/OpenUI packages merely because a branch discusses them.

## Verification and blockers

- Live `main` reviewed: `45ff210370d23659372cbd6927ce6d7c0e424201`.
- Live branches inventoried: **18 total** (main + 17 others).
- Bun is absent; Node `v22.16.0` and Python `3.13.5` are available.
- `git ls-remote https://github.com/SH20RAJ/debo.git HEAD` fails because DNS cannot resolve `github.com`.
- GitHub Actions query for the audited main head returned **0 workflow runs** and combined commit status returned **0 checks**.
- No tests, typecheck, lint, build, Python suite, deployment script, or deployment smoke tests were run in this review. No deployment is claimed.
- **Readiness remains NOT VERIFIED.**
