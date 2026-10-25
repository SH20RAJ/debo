# Production Build & Security Audit — 2026-10-25

## Latest candidate audit — action executor false-success and risk downgrade

Current refs were rechecked on 2026-10-25:
- `main`: `73d73da1af6806355cde03df8814f1e4e71689a7`.
- Approval hardening candidate: `25dd31bc143aab83bcf606c5c6346c57637e7f9f`.
- Privacy fail-closed candidate: `dd349ec754bd87bb9056fc052281226b4677b9ac`.
- Memory-provider candidate: `160278e8110ff3e14c4ed241654b2f327baae6ef`.
- Action-executor source-code head at the earlier inspection: `b9113d28abf56a00df5cbad4ac52356896698641`. At final verification before this documentation refresh, branch HEAD was `bce2c262e4215120b9b0dd20c06a2f58bd172a13` and GitHub compare reported 31 commits ahead / 2 behind `main`. This is a dated snapshot; this report/status refresh adds documentation commits.

The action-executor source audit found that an unregistered tool could return a fabricated `SUCCESS` object, request-controlled `riskTier` could lower the approval requirement, and supervisor synthesis could claim success without checking the executor result. This contradicts the non-LLM authority rule in `AGENTS.md` and the security specification.

The candidate branch `audit/action-executor-no-fake-success-2026-10-25` now:
- refuses to execute tools without a server-registered handler;
- rejects malformed tool names/parameter payloads;
- ignores caller/model-supplied risk fields and resolves risk from conservative tool-name rules plus trusted server-side classifications (unknown tools default to high risk);
- binds approval-token verification to workspace, user, pending approval ID, tool, risk tier, and parameters;
- halts the supervisor with an explicit failure instead of synthesizing a success message.

Regression cases were added to `packages/agent/tests/harness.test.ts`. The source-editing script's static assertions passed. The security-spec update is in commit `4bdeac13eac37d60fa7c1c94b9899167f0525759`; the latest source-formatting follow-up is `b9113d28abf56a00df5cbad4ac52356896698641`.

**Verification remains blocked.** Node.js `v22.16.0` and Git `2.47.3` are available, but Bun is absent and local DNS cannot resolve `github.com`. GitHub Actions returned zero workflow runs for the candidate head, and the commit has no status checks. Tests, typecheck, lint, build, and deployment smoke tests have not run. This branch is intentionally unmerged.

This change does not complete the server-owned approval issuance/UI flow or durable idempotency. Durable tenant-bound checkpointing, real model-backed reasoning, full privacy export/erasure, and deployment smoke tests also remain open.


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
