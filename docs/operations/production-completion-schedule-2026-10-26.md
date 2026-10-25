# Debo Completion Schedule and Commit Gate

**Created:** 2026-10-26  
**Branch:** work directly on `main`; never force-push.  
**Baseline main:** `b8df139d26811ec37695e430aa7b0d8b01e41068`.  
**Readiness:** NOT VERIFIED.  
**Baseline ledger:** 112 production requirements: 12 implemented-but-unverified, 0 verified, 100 open/not verified. This is a checklist evidence score, not a percentage of code already written.

## Completion rule

The goal is 100% of requirements **verified**, not checkboxes cosmetically ticked. `[x]` means implementation exists; `[v]` requires relevant tests/CI/runtime evidence. Leave blocked work explicitly blocked. Each cohesive implementation commit should target **1–2 percentage points of actual verified progress** (about 1–2 checklist items out of 112); this is a target, never a reason to claim unsupported progress. A documentation-only commit earns no product-completion points.

Every implementation commit must:
1. Re-fetch live `main`, inspect new commits/diffs, and read relevant rules/specs/ADRs.
2. Select a bounded high-risk slice with explicit acceptance criteria.
3. Add or update adversarial regression tests.
4. Run available gates and record exact commands/results; never claim an unexecuted gate passed.
5. Update the completion checklist, `PROJECT_STATUS.md`, and audit log. Tick only items backed by evidence.
6. Commit one cohesive slice directly to `main`, then re-read the ref and CI state.
7. Never force-push, commit secrets, weaken tenant protections, deploy without explicit authorization, or contact anyone.

## 10–12 week exit-gated schedule

Calendar estimates begin only when the required runtime, CI and provider access is available. A failed exit gate blocks dependent work and the release.

### Week 1 — Reproducible engineering loop
- [ ] Install pinned Bun and dependencies using the frozen lockfile.
- [ ] Verify workspace scripts, Python environment, root security test coverage and CI job wiring.
- [ ] Run baseline tests, typecheck, lint and build; record failures without masking them.
- [ ] Make CI fail closed on failed, skipped or cancelled required jobs.
**Exit:** clean install and baseline results are reproducible.

### Weeks 2–3 — Authentication and tenant isolation (P0)
- [ ] Inventory every API, server action, worker, webhook, MCP tool/resource, proxy and scheduled job.
- [ ] Prove server-derived identity and canonical membership at each protected boundary.
- [ ] Test IDOR, forged workspace/user IDs, stale membership, role matrix, concurrent workspace switch, token rotation/revocation and CSRF/origin.
- [ ] Verify rate limits, payload limits, SSRF/redirect/DNS rebinding defenses and secret redaction.
**Exit:** complete route inventory, passing adversarial tests, no unresolved cross-tenant access path.

### Weeks 3–4 — Durable approvals and action execution (P0)
- [ ] Add canonical durable approval schema, expiry, exact parameter hash and immutable audit state.
- [ ] Implement server-side issuance and atomic one-time consumption.
- [ ] Implement registered strict-schema executors, idempotency and reconciliation for ambiguous provider outcomes.
- [ ] Test replay, expiry, tampering, role mismatch, concurrent consume and partial provider failure.
- [ ] Keep unsupported external/destructive writes disabled.
**Exit:** approval and action lifecycle tests pass end-to-end.

### Weeks 4–5 — Durable agent state and grounded reasoning (P0)
- [ ] Replace production in-memory LangGraph checkpointing with transactional Neon persistence bound to user/workspace/thread.
- [ ] Test restart/resume, interruption, concurrency, retention and thread collision.
- [ ] Implement bounded model-backed reasoning with schema validation, cancellation, retries, timeouts and cost budgets.
- [ ] Add versioned citation and prompt-injection evaluations with canonical source/chunk provenance.
**Exit:** recovery is tested; citation and unsupported-claim metrics are measured; model output cannot grant permissions.

### Weeks 5–6 — Memory and privacy lifecycle (P0)
- [ ] Test Supermemory malformed/partial/timeout/4xx/5xx, metadata and tenant mismatch behavior.
- [ ] Make remember/update/forget idempotent; reconcile partial provider failure.
- [ ] Implement versioned, resumable export with provenance, integrity manifest and checksums.
- [ ] Implement durable deletion across PostgreSQL, R2, memory indexes, checkpoints, workflow/cache state and supported provider records.
- [ ] Test Private Mode and honest partial-failure/retry states; document backup/log/provider retention.
**Exit:** export integrity and deletion tests pass; partial failure is visible and retryable.

### Weeks 6–7 — Ingestion, storage and worker (P1)
- [ ] Enforce upload type/size/signature policy, private R2 access, tenant-bound keys and short-lived signed URLs.
- [ ] Verify object checksum and canonical source record before reporting success.
- [ ] Complete dispatch, retry, cancellation, idempotency, cleanup and TS/Python contract validation.
- [ ] Test SSRF, archive bombs, malformed docs, OCR failures, timeouts, missing objects and worker restarts.
**Exit:** source-to-processing lifecycle is idempotent, provenance-preserving and tested.

### Weeks 7–8 — Workflows, connectors and MCP (P1)
- [ ] Replace process-local workflow step caching with durable idempotency and prove restart/retry behavior.
- [ ] Validate versioned event envelopes, tenant/correlation IDs, causal order, bounded payloads and duplicate delivery.
- [ ] Verify connector ownership/status and secure token storage; handle revocation and re-authentication.
- [ ] Test MCP transport, auth, tenant scope, capabilities, rate/output limits and response contracts.
**Exit:** replay/outage/partial-batch tests pass; external writes remain gated on approval/audit controls.

### Weeks 8–9 — UI, quotas, schema and accessibility (P1)
- [ ] Test responsive layouts, keyboard, screen reader, contrast and reduced motion.
- [ ] Verify citations open authentic source spans; remove mock previews and unsupported activity/health claims.
- [ ] Enforce plan quotas in authenticated transactions and test concurrent quota races.
- [ ] Review tenant foreign keys, indexes, uniqueness, cascades and migration rollback.
- [ ] Keep custom generative UI disabled until allowlist, schema, XSS, malformed stream and accessibility tests pass.
- [ ] Complete a bounded OpenUI/AG-UI POC only after license/security/compatibility review; otherwise document a no-go decision.
**Exit:** critical journeys and error states are tested; migrations/rollback are reproducible.

### Weeks 9–10 — Observability and recovery (P2)
- [ ] Propagate request/trace/workspace/workflow IDs without logging private prompts or credentials.
- [ ] Define SLOs/alerts for API errors, provider outages, queues, privacy jobs and failed actions.
- [ ] Test PostgreSQL restore, R2 recovery, key rotation, provider outage and operator repair.
- [ ] Complete dependency/license/secret scans, SBOM/provenance, threat and privacy-retention review.
- [ ] Test deployment refusal cases, rollback and exact deployed-SHA health.
**Exit:** recovery drills pass and release gates fail closed.

### Weeks 11–12 — Full acceptance and release decision
- [ ] Run clean install, all tests, Python tests, typechecks, lint, production builds and security scans.
- [ ] Run authenticated browser E2E and role/tenant isolation suites.
- [ ] Close all checklist items with source/test/CI/runtime evidence or keep them blocked.
- [ ] Verify required checks and branch protection where permissions allow.
- [ ] Perform explicitly authorized staging deployment, smoke test and rollback rehearsal.
**Exit:** all 112 requirements are verified with evidence, or the project remains NOT VERIFIED and blockers are disclosed.

## Commit cadence and evidence ledger

- Target 1–2 percentage points of verified checklist progress per cohesive implementation commit (one item ≈0.89 points; two ≈1.79 points).
- Some commits will add implementation/tests but earn zero verified points if the gates cannot run. Report that honestly.
- Prefer a cohesive security/lifecycle slice over unrelated bulk edits. “Big commit” means meaningful implementation plus tests and documentation, not a large diff.
- Append a dated checklist run-log entry with SHA, requirements changed, exact commands, results and blockers after each commit. Re-read main and CI before starting the next slice.
- Never tick items merely to meet the percentage target.

## Current blockers and next action

- Bun unavailable; local GitHub DNS resolution has failed.
- Current main combined status has no status entries; this is not a passing CI result.
- Baseline tests, typecheck, lint, build, browser smoke and deployment have not been executed in the audit.
- GitHub branch metadata reports `main` is not protected.
- **Next work item:** restore pinned toolchain and CI reproducibility, execute baseline gates, then start the next source-level P0 slice.
- **Current evidence:** 12/112 implemented-unverified, 0/112 verified, 100/112 open/not verified. **Readiness: NOT VERIFIED.**
