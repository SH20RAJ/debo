# Debo Completion Schedule and Commit Gate

**Created:** 2026-10-26  
**Branch policy:** work directly on `main`; never force-push.  
**Release state:** NOT VERIFIED.  
**Baseline:** live main `b8df139d26811ec37695e430aa7b0d8b01e41068`.  
**Baseline evidence ledger:** 112 production requirements; 12 marked implemented-but-unverified, 0 verified, 100 open/not verified. This is a checklist evidence score, not a percentage of code already written.

## Non-negotiable completion rule

The goal is 100% of the 112 checklist requirements **verified**, not 100% of checkboxes cosmetically ticked. A requirement may be marked `[x]` only when implementation is present; mark `[v]` only when the relevant tests/CI/runtime evidence is recorded. Keep blocked work explicitly blocked. Each cohesive implementation commit should target **1–2 percentage points of actual checklist progress** (roughly 1–2 checklist requirements out of 112, sometimes more if one bounded fix closes several related requirements). Do not promise a fixed percentage per commit or tick requirements merely to hit a target. If a commit adds tests but they cannot run, record the test as authored and leave verification open.

Every implementation commit must:
1. Re-fetch live `main`, inspect new commits/diff, and read relevant agent rules/spec/ADR.
2. Select one bounded, high-risk slice with explicit acceptance criteria.
3. Add/update adversarial regression tests with the change.
4. Run all available focused gates; record exact commands and outputs. Never claim a gate passed if it was not executed.
5. Update `docs/operations/production-completion-checklist.md`, `PROJECT_STATUS.md`, and the audit log: tick only evidence-backed items, record the commit SHA and tests.
6. Make one cohesive commit directly on `main`; re-read the new ref and check CI. Never force-push, commit secrets, weaken tenant protections, deploy without explicit authorization, or contact anyone.
7. If runtime/CI is unavailable, commit safe bounded work only when useful; explicitly mark verification blocked and do not count it as verified progress.

## Completion schedule

This is an exit-gated schedule, not a promise that calendar time can override failed tests or unavailable providers. Target is 10–12 weeks after the required build/runtime access is available. Run workstreams in parallel only when dependencies and review capacity permit.

### Week 1 — Restore a reproducible engineering loop
- [ ] Install the pinned Bun version; use the frozen lockfile.
- [ ] Confirm workspace scripts, Python environment, root security tests and CI job coverage.
- [ ] Run baseline tests/typecheck/lint/build and capture failures without masking them.
- [ ] Add/repair CI gates so failed, skipped or cancelled required jobs block release.
**Exit:** clean install is repeatable; baseline failure list is committed; no test claims without logs.

### Weeks 2–3 — Authentication, tenant isolation and threat boundaries (P0)
- [ ] Inventory every API, server action, worker, webhook, MCP resource/tool, proxy and scheduled task.
- [ ] Prove server-derived identity and canonical workspace membership at every protected boundary.
- [ ] Test IDOR, forged workspace/user IDs, stale memberships, role matrix, concurrent workspace switch, token rotation/revocation and CSRF/origin behavior.
- [ ] Verify rate limits, payload limits, SSRF/redirect/DNS-rebinding defenses and secret redaction.
**Exit:** route inventory has evidence for every entry; adversarial tests pass; no cross-tenant access path remains open.

### Weeks 3–4 — Durable approvals and action execution (P0)
- [ ] Add durable approval schema/migration, authorization checks, parameter hash and expiry.
- [ ] Implement atomic one-time consumption and replay/concurrency protection.
- [ ] Implement strict registered executors, idempotency, reconciliation and immutable audit events.
- [ ] Keep unimplemented external/destructive actions disabled.
**Exit:** replay, expiry, parameter tampering, role mismatch, concurrent consume and provider-uncertain-result tests pass.

### Weeks 4–5 — Durable agent state and grounded reasoning (P0)
- [ ] Replace production in-memory LangGraph checkpoints with tenant-bound transactional Neon persistence.
- [ ] Test restart/resume, interruption, concurrency, retention and thread collision.
- [ ] Implement bounded model-backed reasoning with validated outputs, cancellation, retries, timeout and cost limits.
- [ ] Add versioned citation and prompt-injection evaluations with source/chunk provenance.
**Exit:** checkpoint recovery is tested; citation/unsupported-claim baselines are measured; permissions never depend on model output.

### Weeks 5–6 — Memory consistency and privacy lifecycle (P0)
- [ ] Run Supermemory contract/adapter tests including malformed, partial, timeout, 4xx/5xx and tenant mismatch cases.
- [ ] Make remember/update/forget idempotent; reconcile partial provider failures.
- [ ] Implement complete, versioned, resumable export with integrity manifest.
- [ ] Implement durable multi-store deletion across PostgreSQL, R2, memory indexes, checkpoints, workflow/cache state and supported provider data.
- [ ] Test Private Mode and honest partial-failure states; document backup/log/provider retention limits.
**Exit:** export integrity and deletion verification tests pass; partial failure is visible and retryable; no false success response.

### Weeks 6–7 — Ingestion, R2 and document worker (P1)
- [ ] Enforce upload content/type/size limits and private tenant-bound object storage.
- [ ] Verify object checksum and canonical source record before success.
- [ ] Finish dispatch, retry, cancellation, idempotency, cleanup and TS/Python contract validation.
- [ ] Test SSRF, archive bombs, malformed documents, OCR failures, timeouts, missing objects and worker restart.
**Exit:** source-to-processing lifecycle is idempotent, provenance-preserving and tested on failure paths.

### Weeks 7–8 — Workflows, events, connectors and MCP (P1)
- [ ] Replace process-local workflow step caching with durable idempotency and test restart/retry.
- [ ] Validate event envelopes, tenant/correlation IDs, causal order, bounded payloads and duplicate delivery.
- [ ] Verify connector ownership/status and secure token storage; handle revocation and re-authentication.
- [ ] Test MCP transport, authentication, tenant scope, capabilities, rate/output limits and error contracts.
**Exit:** replay/outage/partial-batch tests pass; no external writes are enabled ahead of approval/audit gates.

### Weeks 8–9 — UI, quotas, schema and accessibility (P1)
- [ ] Test mobile/desktop layouts, keyboard, screen reader, contrast and reduced motion.
- [ ] Verify citations point to authentic source spans and remove unsupported/mock activity claims.
- [ ] Enforce plan quotas in authenticated transactions; test concurrent quota races.
- [ ] Review tenant foreign keys, indexes, uniqueness, cascades and migration rollback.
- [ ] Keep custom generative UI off by default until allowlist, schema, XSS, malformed stream and accessibility tests pass.
- [ ] Complete a bounded OpenUI/AG-UI proof of concept only after license/security/compatibility review; otherwise document a no-go decision.
**Exit:** key product journeys and error states are tested; schema upgrades/rollback are reproducible; no unsupported product claims.

### Weeks 9–10 — Observability, recovery and release controls (P2)
- [ ] Add safe request/trace/workspace/workflow correlation without logging private prompts or credentials.
- [ ] Define SLOs and alerts for provider failures, queues, privacy jobs and action failures.
- [ ] Test PostgreSQL restore, R2 recovery, key rotation, provider outage and operator repair.
- [ ] Add dependency/license/secret scanning, SBOM/provenance and threat/privacy reviews.
- [ ] Test deployment script failure cases, rollback and exact deployed-SHA health.
**Exit:** recovery runbooks are exercised, release gates fail closed and live health matches the deployed SHA.

### Weeks 11–12 — Full acceptance and release decision
- [ ] Run clean install, all tests, Python tests, typechecks, lint, production builds and security scans.
- [ ] Run authenticated browser end-to-end journeys and role/tenant isolation suites.
- [ ] Close every checklist item with exact source/test/CI/runtime evidence or keep it explicitly blocked.
- [ ] Verify required checks and branch protection where permissions allow.
- [ ] Perform authorized staging deployment, smoke test, rollback rehearsal and release review.
**Exit:** all 112 requirements are marked verified with evidence, or remaining blockers are clearly disclosed and the project remains NOT VERIFIED. Production release must not be declared at 99% if a critical P0 remains open.

## Commit cadence and progress accounting

- Target 1–2 percentage points of **verified checklist progress** per cohesive commit, measured against the 112 requirement baseline (one item ≈0.89 points; two items ≈1.79 points).
- Some commits will improve code/tests but add zero verified points when gates cannot run. Report this honestly; do not manufacture progress.
- A commit is not “big” merely because it changes many files. Prefer a cohesive security or lifecycle slice with tests and documentation, rather than mixing unrelated changes.
- After each commit, append a dated checklist run-log entry with commit SHA, requirements changed, exact commands, results, and any blockers. Re-read `main` and inspect CI/status before starting the next slice.
- Do not start another implementation slice until the current slice is committed or its blocker and safe stopping point are documented.

## Current blockers to scheduling

- Bun is unavailable in the current execution environment.
- Local GitHub DNS resolution has failed; repository API access is available through the connected GitHub integration.
- The current main commit has no combined status entries; this is not a passing CI result.
- No test suite, typecheck, lint, production build, browser smoke test or deployment was executed in the baseline audit.
- GitHub branch metadata reports `main` is not protected. Enable required checks when account permissions allow.

## Current state

- Baseline main: `b8df139d26811ec37695e430aa7b0d8b01e41068`.
- Evidence ledger: 12/112 implemented-unverified, 0/112 verified, 100/112 open/not verified.
- Production readiness: **NOT VERIFIED**.
- Next work item: make the pinned toolchain and CI reproducible, then execute baseline gates before selecting the next source-level P0 slice.
