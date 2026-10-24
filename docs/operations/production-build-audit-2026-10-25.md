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

## Privacy export/purge fail-closed follow-up — 2026-10-25

### Source finding
The main-branch export route returned a JSON bundle containing journal entries only, while the privacy specification requires original R2 files, relational metadata, and memory graph data. The main-branch purge route deleted journal entries only and returned `success: true`, despite the documented erasure boundary spanning PostgreSQL, R2, Supermemory, and connected providers. The privacy settings UI described both controls as complete operations. This is a user-trust and data-loss risk, not merely a missing feature.

### Candidate changes
Branch: `audit/privacy-export-purge-fail-closed-2026-10-25`

- Both owner-authenticated endpoints now return HTTP 501 with explicit `NOT_IMPLEMENTED` responses until complete multi-store workflows exist; they do not access the journal repository or mutate data.
- The privacy settings page disables export and purge controls and explains why they are unavailable.
- Added `apps/web/tests/privacy-routes.test.ts` to assert owner authorization, 501 responses, and no journal-repository access.

These changes are on a candidate branch only. They have not been merged into `main`.

### Verification and blockers
- Source-level review confirms the new handlers no longer import or call `getJournalRepository()`; the regression tests assert that the repository is not called.
- Tests, typecheck, lint, and build have **not** run. The environment has Node.js 22 but no Bun, and `git ls-remote` fails because DNS cannot resolve `github.com`.
- GitHub Actions queries filtered to current main SHA `73d73da1af6806355cde03df8814f1e4e71689a7` and candidate SHAs returned zero runs. The repository does have historical runs (283 returned by the unfiltered endpoint); the newest listed run was `Verify Debo` run `36023335869`, failed on 2026-09-24 for older SHA `a0272adea567616c65e63d97d9e495fd597b0e2a`.
- **Status: unverified candidate.** Keep this branch unmerged until the new tests and all required build gates pass.

### Follow-up required before enabling these controls
Implement a complete export/purge service with durable job tracking, idempotent retries, canonical database enumeration, R2 object lifecycle handling, Supermemory deletion, connected-provider revocation/deletion where supported, audit records, and integration tests that prove both zero residual records and complete export coverage. Do not re-enable the UI based only on unit tests.
