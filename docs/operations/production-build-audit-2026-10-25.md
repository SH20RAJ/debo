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


## Follow-up source audit — memory provider (2026-10-25)

### Findings in the main-branch source inspected

- `SupermemoryAdapter.search()` accepted `types`, `sourceId`, and `minConfidence` in its public parameter type but ignored all three. It also invented a fallback ID for result rows without a stable provider ID and assigned synthetic relevance/confidence values when the provider omitted them.
- `SupermemoryAdapter.profile()` swallowed network and non-2xx failures and returned a generated workspace summary. This concealed provider outages from `MemoryService`, whose documented behavior is to surface the failure and mark the subsystem degraded rather than silently presenting degraded data as a real profile.
- The memory implementation does not yet demonstrate the canonical Neon persistence required by ADR-0003: `SupermemoryAdapter` writes and reads the provider API, while the adapter itself has no database dependency or canonical-record write path.
- Contract drift remains unresolved. `docs/contracts/memory-provider.md` and `docs/memory/provider-abstraction.md` describe signatures and DTO fields that differ from `packages/memory/src/provider.ts`. The normative memory spec additionally requires source/chunk attribution, temporal validity/supersession, and purge guarantees that have not been verified end-to-end.

### Candidate changes on `audit/memory-provider-fail-closed-2026-10-25`

- Search now applies the declared type/source/confidence filters before returning results, clamps the provider result limit to 1–100, rejects malformed top-level payloads, skips malformed rows without stable IDs, and uses a neutral score of zero when the provider supplies no relevance score.
- Memory writes and updates no longer invent a `0.98` confidence value when the provider omits confidence; provider scores are clamped to the documented `0..1` range and absent confidence is represented as `0`.
- Profile HTTP failures and malformed responses now throw instead of fabricating an empty profile. `MemoryService.profile()` can consequently mark the provider degraded and surface the failure.
- Added regression coverage for search filtering/malformed rows/missing scores, absent write confidence, and profile outage propagation.

These changes are candidate-only. They have not been merged into `main`.

### Verification limits for this follow-up

- Rechecked the local runtime: Node.js `v22.16.0` and Git `2.47.3` are present; Bun is absent.
- `getent hosts github.com` returned no address, so local clone/install/build execution remains blocked by DNS/network availability.
- A fresh GitHub Actions workflow-runs query returned `total_count: 0`; no current-head run was available.
- Regression tests were added but not executed. Typecheck, lint, full test suites, production build, and deployment smoke tests remain unverified.

## Verification status

- Static/source assertions completed for gateway mock removal, trusted upstream names and fail-closed routing, auth fallback removal, memory durability changes, and the new test coverage.
- **Build/typecheck/tests/lint have not been run by this pass.** Draft PR [#46](https://github.com/SH20RAJ/debo/pull/46) is open and unmerged to expose the candidate to the configured `pull_request` workflow. Rechecked after opening: the GitHub Actions runs endpoint returned zero runs for the branch and the commit has no status checks. Do not infer that checks passed; investigate repository Actions availability/permissions separately.
- Cloudflare/Vercel/VPS deployment, origin configuration, real sign-in/session handling, provider persistence, and end-to-end user journeys remain unverified.

## Next audit sequence

1. Configure verified service origins, then run gateway integration checks against a staging deployment.
2. Run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, `bun run lint`, `bun run build`, and `bun run test:python`; fix each failing gate and commit results.
3. Add a real model-backed LangGraph node and durable checkpointer, with source/citation evaluations and failure behavior.
4. Finish service-by-service auth, tenant isolation, request validation, rate limiting, and safe-error audit.
5. Complete privacy export/purge workflows and confirm storage/memory-provider deletion.
6. Smoke-test sign-in/signup, journal CRUD, memory indexing, Ask Debo, workspace switching, MCP auth and all deployment origins.


## Follow-up source audit — malformed memory write acknowledgement (2026-10-25)

The candidate memory branch contained another false-success path in `SupermemoryAdapter.remember()`: JSON parse errors were converted to an empty object, and the adapter fell back to its locally generated request ID. This could surface a malformed/incomplete successful HTTP response as a persisted memory.

Candidate commits:
- `65a0df2950264bd44a2408818d5d36b810ccf04b` — reject invalid JSON and missing/blank provider IDs.
- `580a9485898f8761311a797dc95f669ac8a2cf19` — add regression tests for malformed JSON and missing IDs.
- `cb55d4d438063682c078d830a2298bc628e63e23` — record the finding and verification boundary in `PROJECT_STATUS.md`.

The official [Supermemory memory-creation documentation](https://docs.supermemory.ai/memory-api/creation/adding-memories) describes the current `POST /v3/memories` API and a response containing `id` and `status`. The adapter still calls the `/ns/{namespace}/document` endpoint family; current compatibility is unverified. Do not silently migrate all memory endpoints without checking the search, update, delete, and profile contracts together.

Verification is limited to source assertions. Bun is unavailable, repository DNS/clone access was previously blocked, and no current-head workflow/status evidence has appeared. The new tests, typecheck, lint, full tests, production build, and provider smoke tests have not run. The branch remains a candidate and must not be merged until those checks and the canonical Neon persistence/provenance requirements are addressed.
