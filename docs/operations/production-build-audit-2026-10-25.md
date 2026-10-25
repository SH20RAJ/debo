# Production Build & Security Audit — 2026-10-25

## Scope and limits

This is a code-audit pass, not proof the entire application is complete or builds. It inspected governance docs, the monorepo/workspace inventory, authentication, privacy/journal API routes, the chat path and LangGraph nodes, memory provider behavior, gateway service dispatch, and build/test scripts.

## Fixes pushed to `main`

### Authentication and tenant scope

- Journal CRUD uses `resolveTenantContext()`; caller-provided user/workspace IDs are no longer treated as identity.
- The web auth resolver no longer grants an owner from a token prefix or cookie presence.
- Better Auth no longer uses a static secret. Production requires a 32+ character secret and an explicit HTTPS `BETTER_AUTH_URL`.
- Internal signed tokens have a 15-minute default expiry and the verifier rejects missing/expired expiries.
- MCP server startup fails without `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET` of at least 32 characters.
- Privacy export requires the workspace owner; privacy route errors use safe HTTP error handling.

### Memory durability and API behavior

- Memory provider outages now surface instead of claiming that a volatile fallback write succeeded. Production refuses to select the in-memory provider when `SUPERMEMORY_API_KEY` is missing.
- The web app and TypeScript worker now use `createDefaultMemoryService()`, so the same production provider check applies at startup.
- A production journal repository refuses to use the in-memory journal store when `DATABASE_URL` is missing.
- The chat route validates its incoming message array and query length, resolves auth from the server, invokes Debo's LangGraph retrieval/validation pipeline, and streams only citations marked verified.

### Gateway and deployment truthfulness

- Removed the legacy gateway's seeded API-key records, private journal fixture, pretend login/signup form, in-memory journal endpoints, fake “task completed” response and fake document-worker result.
- The gateway only serves public landing/docs pages and proxies `web.debo.life`, `mcp.debo.life`, `worker.debo.life` and `docworker.debo.life` to configured trusted HTTPS origins.
- Missing or invalid upstream origins return HTTP 503. An unreachable configured origin returns 502. This is intentionally fail-closed and will make a service unavailable until the actual deployment origin is supplied.
- Added regression tests for no-origin behavior, rejecting unsafe origins, public landing/docs routing and unknown host handling.
- Root `test:python` no longer references a developer-specific virtualenv path.
- Added test scripts for the agent, web app, MCP server and workflow worker so Turborepo discovers their existing unit-test directories. Root formatting checks now include `tests/**/*.ts`.

## Required deployment configuration

Configure these Worker environment variables only after confirming the actual origins:

- `DEBO_WEB_APP_ORIGIN`: trusted HTTPS origin of the actual Vercel/Next.js deployment.
- `DEBO_MCP_SERVER_ORIGIN`: trusted HTTPS origin of the actual Bun MCP deployment.
- `DEBO_WORKER_ORIGIN`: trusted HTTPS origin of the actual TypeScript workflow worker.
- `DEBO_DOCUMENT_WORKER_ORIGIN`: trusted HTTPS origin of the actual Python document worker.

All must be origin-only HTTPS URLs, outside `*.debo.life`, and not loop back through the gateway.

The service deployments also need their own production config, including `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ characters), `BETTER_AUTH_URL` (HTTPS), `SUPERMEMORY_API_KEY`, and `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET` (32+ characters) where applicable. Never commit these values. The correct origin URLs were not discoverable from the repo; they were deliberately not guessed.

## Important remaining product gaps

- The chat path invokes deterministic retrieval/validation nodes. The current agent source does not yet provide a real model-backed reasoning node. Product/UI copy must not imply model reasoning or true token-by-token generation until that is implemented and evaluated.
- The default `DeboAgentGraph` checkpointer is an in-memory implementation. Production conversation/approval state needs a durable, tenant-bound checkpointer.
- Privacy export currently includes only journal records; it does not yet export raw files, all relational metadata, and memory facts as specified in `docs/privacy/README.md`.
- Privacy purge currently deletes journal entries only; it is not a complete workspace/account erasure workflow across R2, PostgreSQL, Supermemory and connected providers.
- Some routes and connectors may still contain mock or degraded implementations; the full subsystem-by-subsystem audit is not complete.
- `PROJECT_STATUS.md` contains previous test-count claims, but no fresh CI run/build verification was available for the current head during this pass.

## Verification status

- Static/source assertions completed for gateway mock removal, trusted upstream names and fail-closed routing, auth fallback removal, memory durability changes, and the new test coverage.
- **Build/typecheck/tests/lint have not been run by this pass.** GitHub Actions has not exposed a run for the most recent commits. The workflow is configured to run those gates; inspect its actual result before claiming success.
- Cloudflare/Vercel/VPS deployment, origin configuration, real sign-in/session handling, provider persistence, and end-to-end user journeys remain unverified.

## Next audit sequence

1. Configure verified service origins, then run gateway integration checks against a staging deployment.
2. Run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, `bun run lint`, `bun run build`, and `bun run test:python`; fix each failing gate and commit results.
3. Add a real model-backed LangGraph node and durable checkpointer, with source/citation evaluations and failure behavior.
4. Finish service-by-service auth, tenant isolation, request validation, rate limiting, and safe-error audit.
5. Complete privacy export/purge workflows and confirm storage/memory-provider deletion.
6. Smoke-test sign-in/signup, journal CRUD, memory indexing, Ask Debo, workspace switching, MCP auth and all deployment origins.


## Approval-gate hardening follow-up — 2026-10-25

A candidate remediation is staged on branch `audit/approval-gate-hardening-2026-10-25`; it is **not merged to main and is not production-verified**.

### Changes staged for review
- Approval verification now supports a stable pending-approval ID and binds the token to the authenticated user and expected risk tier in addition to HMAC, expiry, workspace, tool name, and parameters.
- `DeboAgentGraph.resumeWithApproval()` now verifies the signed token, matches it to the pending approval, and refuses to resume without an injected action executor. The executor receives the approval ID as an idempotency key; integrations must implement deduplication.
- `POST /api/agent/ui-actions` no longer accepts token prefixes as proof. A configured `DEBO_APPROVAL_SECRET` of at least 32 characters is required to verify a supplied token. Since sensitive-action handlers are not implemented, the route returns HTTP 501 after verification instead of reporting fake success.
- Regression tests now cover forged tokens, same-workspace cross-user replay, missing secret, missing executor, and successful resumption only through a signed token plus a test executor.

### Verification status
- Static source assertions passed for verifier usage, user/risk/action binding, approval-ID matching, missing-secret behavior, and fake-success removal.
- Bun tests, typecheck, lint, and build **have not run**: Bun is not installed in this execution environment, the repository clone failed because DNS could not resolve `github.com`, and the Actions runs endpoint returned no runs.
- No code from this branch has been merged to `main`. The candidate remains unverified until the full test/build gates run successfully.

### Remaining approval work
- Implement a server-owned approval-issuance endpoint/UI that creates tokens only after an authenticated human confirmation; do not expose the signing secret to clients.
- Register real, authorized handlers for destructive UI actions and a production action executor with idempotency enforcement.
- Add integration tests for approval issuance, expiry, cross-tenant replay, duplicate execution, and failure/retry behavior.


## Follow-up source audit — approval parameter hash collision (2026-10-25)

The approval-token parameter hash was not a fully canonical representation. It sorted only top-level keys and copied values into an ordinary object. A JSON object with an own `__proto__` key can lose that key during assignment, so a token issued for parameters without that key could validate against a parameter object that contains it. Nested key order also remained dependent on serialization order.

Candidate commits:
- `cc57e0b24aab4e70eef8175e0bf454816abf945b` — recursively canonicalize JSON-like parameter values and preserve special keys with null-prototype objects.
- `97189563cdd0ade4e0f5759e4b2ead52442db682` — add tests for nested-key order and token rejection after `__proto__` parameter mutation.
- `f18eb46e477ca56dc9a3c23c7d157838a79bfbf2` — record the finding in `PROJECT_STATUS.md`.

The tests are written but not executed. Bun is unavailable; repository DNS/clone access remains blocked; and no CI run/status exists for this candidate head. The approval branch also remains behind current `main` and is not merge-ready. The server-owned approval issuance flow, real idempotent sensitive-action executor, and durable tenant-bound checkpointer remain open blockers.


## Follow-up source audit — UI action evidence and outage handling (2026-10-25)

Two more false-success paths were found in the candidate UI action dispatcher:
- `inspect_citation` claimed `verified: true` with `matchConfidence: 1.0` based only on client-provided quote metadata; it did not resolve or verify the source.
- `filter_memories` caught provider errors and returned HTTP 200 with zero results, making an outage look like a successful empty search.

Candidate commits:
- `8f263d8881f516009e93985907564f6fd313e166` — return HTTP 501 until canonical citation verification exists; return HTTP 503 when memory search is unavailable.
- `09a2d405e4178a241562d7a30d28310ecec0bd99` — regression coverage for both behaviors.
- `9f7debd03a7eee5b249b0f1f7236abf2d1fc6299` — record findings in `PROJECT_STATUS.md`.

Static source assertions confirm the fabricated `verified`/perfect-confidence values are gone and the tests assert the new failure modes. Tests were not executed. Bun is absent, GitHub DNS/clone remains blocked, and no current-head CI run/status has been reported. The candidate branch remains unmerged and is 2 commits behind `main`; synchronize it and run all tests/build gates before considering merge. Canonical citation resolution, server-owned approval issuance, an idempotent sensitive-action executor, and durable tenant-bound checkpointer remain open production blockers.


## Follow-up source audit — approval verification secret strength (2026-10-25)

Finding: `signApprovalToken()` enforces a 16-character minimum secret, while the verifier previously accepted any string as its HMAC key. If a verifier was configured with an empty or short known secret, an attacker could construct a matching HMAC and produce a token that passed signature verification. The verifier now rejects missing/short secrets before token parsing or HMAC computation.

Regression coverage creates a valid token payload and signs it with empty and short keys, asserting both are rejected. The test is written but not executed. Bun is absent, GitHub DNS/clone access is unavailable, and no current-head Actions run or status check exists. The branch remains unmerged and NOT VERIFIED.

## Follow-up source audit — approval replay and idempotency (2026-10-25)

### Current ref/CI snapshot
- `main`: `dc60edaa8e2648b90171146ea0fcdbad2dc14ea8`.
- Candidate source change: `5f54bc0dbc12bbcbc118b31497a0ac5ade536fde`; regression-test change: `0bf6c6b5d11d079a550f4a4c96bd10b617f31cc8`; status update: `e6c2e71354d9514b21c2bee88a710383e3f1844d`.
- The live compare after those commits reported 25 commits ahead and 5 behind `main`. Older notes saying 2 behind refer to an earlier snapshot. The candidate is still unmerged.
- GitHub check-runs for the source/test head returned `total_count: 0`. No current-head CI result is available; the branch has no required checks.

### Replay finding and bounded mitigation
Token signature/claim validation is not one-time consumption. Before this pass, `resumeWithApproval()` could verify a token and invoke the executor without atomically claiming a canonical approval record. A concurrent retry could therefore pass the same checks. An approval ID passed to an executor is not itself idempotency enforcement.

The graph now requires an injected `consumeApproval` callback and fails closed if none is configured. It calls the callback only after cryptographic verification and executor-presence checks, and refuses dispatch when the callback reports the approval is no longer available. The callback contract explicitly requires a durable atomic claim; the executor still must deduplicate by approval ID across crash/retry windows. Regression tests were added for missing-consumer failure and concurrent requests racing against a compare-and-set test double.

### Architecture constraints and unresolved implementation
- `AGENTS.md`, accepted ADR-0014, `docs/specs/security-spec.md`, and `docs/specs/agent-spec.md` require deterministic non-LLM authorization and a signed, server-owned human approval record before side effects. `docs/contracts/agent-state.md` and the agent-harness architecture describe tenant-bound state and interrupt/resume behavior.
- `packages/db/src/schema/audit.ts` defines `tool_approvals`, but no production writer or server-owned issuance/resolution route exists in the candidate source. The graph currently creates pending approval state heuristically in `reasonNode`, not from a canonical database record.
- The schema currently has only `pending`, `approved`, and `rejected` statuses and no distinct consumed/claimed lifecycle. No Neon consumer adapter is wired to the graph. Consequently, the new callback is a guard/contract only; it does **not** establish durable one-time consumption in production.
- The UI route remains fail-closed for sensitive actions and returns HTTP 501 when no server-side executor is registered. Do not enable it by treating a client-supplied token or action ID as a pending record.

### Next required work
1. Reconcile the approval lifecycle in the contract/schema, including a durable atomic one-time claim and a migration; do not overload `approved` semantics without an explicit state transition.
2. Implement server-owned pending approval creation and an authenticated human-confirmation/issuance route that binds workspace, user, tool, risk tier, canonical arguments, expiry, and approval ID. Never expose the signing secret.
3. Wire a Neon-backed atomic consumer and a real authorized executor with durable idempotency. Define how failures after a side effect are retried without duplicating it.
4. Add DB-backed integration tests for concurrent claim, duplicate replay, cross-user/tenant replay, expiry, and crash-after-side-effect retry.
5. Run `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, plus security and deployment smoke tests.

**Verification:** source changes and tests were reviewed through the live GitHub files API, but the new tests have not executed. Bun is unavailable in the reported environment and local clone/network access has failed; no Actions run exists for the candidate. Static review is not a substitute for executable verification.

**Readiness remains NOT VERIFIED. Do not merge this branch.**

