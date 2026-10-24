# Production Build & Security Audit — 2026-10-25

## Scope and limits

This is the first implementation pass of the full Debo audit. It inspected repository governance, the monorepo/package inventory, Next.js API routes, the auth middleware, Cloudflare gateway dispatch, MCP tool handlers, and the existing GitHub Actions workflows. This is not a claim that every subsystem has been audited, or that the application builds.

## Findings fixed in this pass

### 1. Legacy gateway was serving a fake logged-in app
The gateway handled `app.debo.life` and `web.debo.life` with embedded HTML, mock authentication forms and seeded workspace/journal/API-key data. It did not forward those requests to the Next.js application.

**Fix:** app hosts now proxy to `DEBO_WEB_APP_ORIGIN` only when it is configured as a trusted HTTPS origin outside `*.debo.life`. When it is absent or invalid, the gateway returns an explicit 503 instead of presenting the mock workspace. This is a fail-closed migration guard, not a completed deployment: configure the actual upstream before the app is available again.

### 2. MCP auth accepted arbitrary long API-key-like strings
The gateway returned the fixed production owner identity for any `debo_live_` token at least 48 characters long, and used a hard-coded HMAC secret for internal tokens.

**Fix:** unknown `debo_live_` credentials are rejected because this Worker has no canonical persistent API-key verifier. Signed `debo_tok_` tokens require `DEBO_INTERNAL_AUTH_SECRET` (at least 32 characters), a valid signature, and a future expiry. Missing runtime secret fails closed.

### 3. MCP memory IDs crossed workspace boundaries
The gateway's `get`, `update` and `forget` memory tool branches accessed the global map by ID without checking the requested identity's workspace.

**Fix:** all three operations now verify the record's workspace, with the same not-found outcome for absent and foreign-tenant IDs. Tool calls also require both `tools.execute` and the operation-specific scope. Associative recall no longer claims confidence 1.0 when the gateway has no persistent recall provider.

### 4. Memory outages could report false-positive “saved” results
`MemoryService` redirected failures from the primary Supermemory provider into volatile in-process memory, so callers could believe an entry had been saved durably when it would disappear on restart. Production configuration also silently selected the in-memory provider when the API key was missing.

**Fix:** provider failures now mark the service degraded and rethrow the original error. Production startup requires `SUPERMEMORY_API_KEY`; volatile memory stays available only for explicit development/test mode.

### 5. MCP server used a source-controlled auth secret
`apps/mcp/src/index.ts` fell back to a hard-coded HMAC secret when environment variables were absent.

**Fix:** added `requireMcpAuthSecret` with tests for missing and weak secrets. The MCP server now fails startup unless `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET` is at least 32 characters. Internal signed tokens have a 15-minute default expiry and are rejected if expired or issued too far in the future.

### 6. Build validation was absent
Only documentation validation was configured in GitHub Actions. The root repository has TypeScript workspaces and a Python document worker, but no automated build/test workflow.

**Fix:** added `.github/workflows/build-test.yml` to run frozen Bun installation, TypeScript typecheck/tests/lint/build, and Python document-worker tests. Its results must be reviewed after GitHub Actions runs.

## Required deployment configuration

- `DEBO_WEB_APP_ORIGIN`: a trusted HTTPS origin for the real Next.js deployment, not `app.debo.life`, `web.debo.life`, or any other `*.debo.life` hostname that routes back to this gateway.
- `DEBO_INTERNAL_AUTH_SECRET`: a Cloudflare Worker secret with at least 32 characters, matching the secret used to mint gateway internal tokens. Never commit the value.
- `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET`: a 32+ character runtime secret for the Bun MCP server.
- `SUPERMEMORY_API_KEY`: required for production so writes and searches use the configured persistent memory provider rather than volatile process memory.

## Current verification

- Source-level/static checks performed before push: absence of the long-token owner fallback and embedded HMAC secret; presence of required scopes and workspace checks; route dispatch points to the proxy path.
- Added security regression tests for the gateway. They are included in the TypeScript test job.
- A production build, test-suite run, Cloudflare deployment, login flow, and post-deploy smoke test are **not yet verified** in this pass. GitHub Actions results must be checked before treating the change as complete.

## Remaining audit backlog

1. Review every API endpoint for authentication, scope, tenant ownership, validation, rate limiting and safe error responses.
2. Replace/retire process-local mock data and mock implementations in worker, document-worker, connectors, API-key settings, source upload, and memory indexing paths.
3. Verify the real deployment origin, Better Auth cookies/session behavior, workspace switch, and redirects in a browser.
4. Run all Bun build/typecheck/test/lint gates and Python tests; repair each failure with a regression test.
5. Verify CI, Cloudflare/Vercel deployment configuration, all domains, migration compatibility, backups, observability, and recovery.
6. Update `PROJECT_STATUS.md` only with evidence-backed outcomes, exact commit SHAs, and actual check results.
