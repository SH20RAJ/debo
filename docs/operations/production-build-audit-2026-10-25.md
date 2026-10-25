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

## Follow-up audit — in-memory checkpoint workspace isolation (2026-10-25)

- Candidate branch: `audit/checkpointer-tenant-isolation-2026-10-25`; no changes were made to `main`.
- Source fix commit: `1cd762d2ce51b5a0bea9ca5e0e472ac1a8cebbfb`. Regression test commit: `4570d806b7d0fcb935b25d314bf68ff8de65a3df`.
- Finding: `MemoryCheckpointer.save()` appended any state using a known `threadId`, even if that thread already belonged to another workspace. `getHistory()` validated only the first record and returned its internal array. A mixed history could therefore disclose checkpoint state across workspaces, and callers could mutate stored checkpoint objects.
- Candidate fix: reject cross-workspace writes to an existing thread; validate every history record before returning it; clone state on save and clone returned latest/history data to avoid caller mutation. A focused regression test covers workspace collision and copy isolation.
- Verification status: **not executed**. Node.js `v22.16.0` is present; Bun is missing. An npm registry check failed with DNS `EAI_AGAIN`; local GitHub DNS resolution remains unavailable. The new test, typecheck, lint, full tests, Python tests, build, and smoke tests have not run.
- Architecture remains incomplete: this is still an in-memory implementation and `DeboAgentGraph` defaults to it. The normative `docs/specs/agent-spec.md` requires transactional Neon PostgreSQL checkpoint persistence. User-bound retrieval is also not represented in the current `AgentCheckpointer.getLatest/getHistory` method signatures and requires a separate contract/API audit.

**Do not merge this candidate until the regression suite and all applicable build gates pass. Production readiness remains NOT VERIFIED.**

