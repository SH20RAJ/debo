# HTTP API Contract Specification

This document defines normative REST and streaming route contracts for `apps/web/src/app/api/*`. It does not imply that every documented route has a handler: unimplemented routes MUST be marked planned and MUST NOT be advertised as available. At audited main SHA `721abc1b09f58c9e46aa59a0db9e0ac849f676e0`, the source upload/process routes below are PLANNED / NOT IMPLEMENTED because no `apps/web/src/app/api/sources` handlers exist.

---

## 1. Authentication & Session Resolution
Protected `/api/*` endpoints require an active Better Auth session cookie, an unforgeable first-party API key (`debo_live_...`) on explicitly allowlisted method/path + capability routes, or a scoped OAuth bearer token (`debo_oat_...`) on explicitly allowlisted resource routes. Public Better Auth/OAuth protocol endpoints and health checks are exceptions; `/api/auth/api-keys` is still protected. Neither OAuth tokens nor first-party API keys are session-equivalent: both use separate default-deny scope policies, and unclassified routes reject them. Identity resolution is strictly deterministic via `DeboAuthMiddleware`:
- `ctx.userId: string`
- `ctx.workspaceId: string`
- `ctx.role: 'owner' | 'admin' | 'member' | 'viewer' | 'guest'`

**Cookie-authenticated mutation origin boundary:** State-changing app-owned routes that accept Better Auth session cookies MUST reject opaque, malformed, cross-origin, or missing-both `Origin`/`Referer` context with HTTP 403 before body parsing or service/database access. `Origin` takes precedence; `Referer` is consulted only when `Origin` is absent. This applies to workspace creation/switching, journal create/update/deletion (even while deletion remains unavailable), API-key management, chat/UI actions, OAuth client management, OAuth consent revocation, and privacy purge (even while the endpoint remains unavailable). Origin-guard bypass MUST mirror the authentication resolver's actual precedence: a non-empty trimmed `x-api-key` selects API-key verification and prevents session fallback; when `x-api-key` is absent or empty, only an exact `Bearer ` prefix with a token beginning `debo_live_` or `debo_oat_` selects a supported explicit-credential path. Unsupported or malformed Authorization values MUST NOT suppress the cookie-session origin check because the resolver falls back to the session cookie. A non-empty but whitespace-only `x-api-key` that survives header parsing takes precedence, trims to empty, and falls back to the session; it MUST NOT suppress the guard. Explicit credential requests remain subject to their own authentication and scope policies. Better Auth protocol handlers and OAuth protocol endpoints keep their protocol-specific CSRF/state protections. The interactive browser-session consent mutation `POST /api/auth/oauth2/authorize` additionally requires a same-origin `Origin`, or a same-origin `Referer` only when `Origin` is absent, before session resolution/body parsing; this does not replace PKCE or OAuth `state`. Other OAuth protocol endpoints retain their protocol-specific controls.

If `active_workspace_id` is missing, the server may auto-select a workspace only when the authenticated user has exactly one membership. If membership is ambiguous, tenant resolution returns HTTP 403 without caching a choice; the user must explicitly select a workspace. The workspace-switch route authenticates the session independently of the active workspace, derives the user ID from that session record, and verifies membership in the requested target workspace before changing the session.

---

## 2. Core Endpoints

### `GET /api/workspaces`

- Requires a verified interactive Better Auth browser session. First-party API keys and OAuth bearer tokens are not accepted.
- The handler MUST resolve the verified session/user independently of `active_workspace_id`; it MUST NOT call a tenant resolver that requires an active workspace.
- The server derives the user ID from the verified session and returns only that user's current workspace memberships, with the workspace ID/name and role needed by the workspace selector. Caller-supplied user/workspace identifiers are ignored or rejected.
- The endpoint MUST work when `active_workspace_id` is null, stale, or ambiguous. It MUST NOT auto-select a workspace or mutate the session.
- Duplicate membership rows for one workspace MUST fail closed; the handler MUST NOT hide ambiguity with an arbitrary `LIMIT 1` or response-only deduplication.
- A verified session with no memberships returns an empty list; this endpoint does not create a workspace or replace atomic signup/workspace provisioning.
- All responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`.
- **Implementation in main commit `3f9eb4a8581d87e79488e143af4e4f1f0cfd7ea4`:** `GET /api/workspaces` requires an interactive browser cookie, resolves identity through Better Auth `auth.api.getSession({ headers, query: { disableCookieCache: true } })`, and never calls the active-tenant resolver or mutates the session. The service returns only rows for that verified user and fails with HTTP 409 on duplicate/inconsistent membership rows. Success and error responses carry `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Regression tests cover verified-session invocation, cookie-cache bypass, machine-credential rejection, invalid/mismatched sessions, empty membership lists, and duplicate membership detection; repository tests have not yet been run.

### `POST /api/workspaces/switch`
- Requires a valid session credential; API keys and OAuth bearer tokens are not accepted for workspace switching.
- Accepts `targetWorkspaceId` as a non-empty string. The server derives the user and session IDs from the verified session record, never from request fields.
- The target workspace must have exactly one current membership for that user; duplicate membership rows fail closed. The final session UPDATE must atomically predicate on the exact session ID and user ID, an unexpired session, and exactly one target membership row, and must use `RETURNING`. If no row is returned (including session revocation/expiry or membership change after preflight), the route must fail closed rather than report success.
- This endpoint remains available when the session has no active workspace, allowing recovery from an ambiguous tenant context.
- Cookie-authenticated POST requests MUST include an exact same-origin `Origin`, or a same-origin `Referer` when `Origin` is absent. Missing, opaque, malformed, or cross-origin browser context returns HTTP 403 before service/database access. Explicit Authorization-header session credentials are not ambient cookies.

### Bounded JSON bodies for workspace and journal mutations

- `POST /api/workspaces` and `POST /api/workspaces/switch` accept JSON objects up to **16 KiB of actual streamed bytes**. `Content-Length` is only an early-rejection hint; missing or underreported lengths cannot bypass the streamed-byte ceiling.
- `POST /api/journal` and `PUT /api/journal/:id` accept JSON objects up to **2 MiB of actual streamed bytes**. Journal fields are type-checked before repository mutation.
- These routes retain their existing CSRF/session and role checks before body parsing. Oversized bodies return HTTP 413 with `PAYLOAD_TOO_LARGE`; malformed length, UTF-8, JSON, object shape, or field types return HTTP 400. No body is parsed or mutation dispatched after a limit failure.

### `POST /api/chat/ask` (Ask Debo Streaming)
- **Description**: Streams model thoughts, memory retrieval events, citation markers, and synthesized tokens.
- **Request Body**:
  ```json
  {
    "conversationId": "cnv_01J...",
    "query": "Where did I put the car insurance policy?",
    "stream": true
  }
  ```
- **Response**: Server-Sent Events (SSE) adhering to the AG-UI protocol:
  - `event: intent_classified` -> `{ "intent": "answer" }`
  - `event: memory_retrieved` -> `{ "count": 4, "topChunkId": "chk_..." }`
  - `event: token` -> `{ "delta": "Your insurance policy..." }`
  - `event: citation` -> `{ "citationId": "cit_...", "chunkId": "chk_..." }`
  - `event: done` -> `{ "isComplete": true }`

### Planned — NOT IMPLEMENTED: `POST /api/sources/upload` (Direct R2 Upload)
**Implementation status at audited main SHA `721abc1b09f58c9e46aa59a0db9e0ac849f676e0`: NOT IMPLEMENTED.** No handler exists in the current web API route tree; DEBO-0032 owns delivery. Do not advertise this endpoint or return a success response until its route and integration tests are verified.
- **Description**: The planned handler generates an authenticated, pre-signed AWS S3/R2 PUT URL for direct browser-to-bucket upload. The server derives the actor/workspace, creates the canonical Source row, and derives the object key from canonical workspace/source IDs plus the expected SHA-256 digest; the filename is metadata only. The browser-provided digest is an untrusted hint until the server independently verifies the uploaded bytes. The signed PUT must enforce conditional creation so URL replay cannot overwrite an existing object; if the configured R2 API cannot prove this behavior, direct PUT remains disabled. Request fields never establish identity or supply an arbitrary key.
- **Request Body**:
  ```json
  {
    "fileName": "q3_financial_report.pdf",
    "mimeType": "application/pdf",
    "byteSize": 1428570,
    "sha256": "64-character-lowercase-sha256-hex-digest"
  }
  ```
- **Response**:
  ```json
  {
    "sourceId": "src_01J...",
    "uploadUrl": "https://r2.debo.life/workspaces/...?...&X-Amz-Signature=...",
    "storageKey": "workspaces/wsp_123/sources/src_456/<64-character-lowercase-sha256-hex-digest>",
    "expiresAt": "2026-10-04T12:15:00Z"
  }
  ```

### Planned — NOT IMPLEMENTED: `POST /api/sources/{sourceId}/process`
**Implementation status at audited main SHA `721abc1b09f58c9e46aa59a0db9e0ac849f676e0`: NOT IMPLEMENTED.** No handler exists in the current web API route tree; DEBO-0032 owns delivery. Do not advertise this endpoint or return a success response until its route and integration tests are verified.
- **Description**: The planned handler resolves the source by canonical workspace and source ID, revalidates current membership, validates the exact persisted content-addressed R2 key with `isSourceStorageKeyFor`, verifies the uploaded object's actual size/content type and independently computed SHA-256, and atomically starts the durable ingestion job. The body cannot choose a workspace, actor, or storage key.
- **Response**: `202 Accepted` with `{ "jobId": "wfr_01J..." }` only after durable Trigger.dev dispatch is accepted; unavailable storage/dispatch returns a safe failure rather than a synthetic success.

## 3. Generative UI actions

### `POST /api/agent/ui-actions`

- Requires canonical authenticated tenant context; caller-supplied workspace/user IDs and approval-token-shaped strings are not authorization.
- The server MUST reject request bodies larger than 64 KiB while streaming, even when `Content-Length` is missing or inaccurate. Oversized bodies return HTTP 413 with `PAYLOAD_TOO_LARGE`.
- Registered memory-search actions accept a non-empty query of at most 2,048 characters. The requested result limit is clamped to 1–20.
- Only registered handlers may return `status: "completed"`. Unimplemented or sensitive actions remain unavailable until their server-owned approval and execution path is implemented.
- All responses, including errors, use `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

## 4. OAuth bearer-token route scopes

| Route | Methods | Required scope | Notes |
|---|---|---|---|
| `/api/chat` | `POST` | `memory:read` | Retrieval-only Ask Debo path; no action execution. |
| `/api/journal` and `/api/journal/:id` | `GET`, `HEAD` | `memory:read` | Read existing journal records. |
| `/api/journal` | `POST` | `memory:write` | Create a journal record. |
| `/api/journal/:id` | `PUT` | `memory:write` | Update a journal record. |
| `/api/journal/:id` | `DELETE` | None | OAuth tokens are denied by scope policy; session-authenticated requests return 501 without mutation until approval execution is verified. |

All other routes reject OAuth bearer tokens until an explicit resource-scope mapping is reviewed and tested. The route policy is additive to any route-level `requiredScope` and does not alter session-cookie or first-party API-key authorization. Role authorization is a separate required check: journal GET handlers require the `read` role capability, while journal POST/PUT handlers require `write` (member-or-higher), before repository/provider access. A `memory:write` OAuth scope or API-key scope MUST NOT bypass that role check.


## 5. OAuth token endpoint

### `POST /api/auth/oauth2/token`

- Accepts OAuth `application/x-www-form-urlencoded` requests for `authorization_code` and `refresh_token` grants. JSON request bodies are rejected.
- Request bodies are limited to 16 KiB using both an early `Content-Length` check and an actual streamed-byte ceiling. Duplicate form parameter names are rejected.
- Client authentication uses exactly one method: HTTP Basic for confidential clients, body `client_id` + `client_secret` for confidential clients, or `client_id` only for public clients. Public clients MUST NOT submit a secret.
- Responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Invalid grants do not reveal whether a code or refresh token exists.
- Token records are bound to the exact consent record that authorized them. Revocation detaches that binding; access-token verification and refresh reject missing or mismatched consent IDs, so re-granting identical scopes cannot revive tokens from a prior consent generation.

## 6. OAuth token revocation

### `POST /api/auth/oauth2/revoke`

- Accepts only the exact `application/x-www-form-urlencoded` media type or the documented JSON compatibility media type `application/json`, with optional media-type parameters; substring-only media-type matches MUST be rejected.
- Request bodies MUST be capped at 16 KiB of actual streamed bytes before full buffering or parsing. `Content-Length` is only an early-rejection hint; missing, malformed, unsafe, or underreported lengths MUST NOT bypass the streamed-byte ceiling. Oversized requests MUST return HTTP 413.
- Confidential clients MUST authenticate using either HTTP Basic credentials or body `client_id` + `client_secret`; public clients MUST send `client_id` only. The endpoint rejects mixed authentication methods.
- The server revokes a token only when its stored client ID matches the authenticated client's canonical ID.
- A valid client receives HTTP 200 for unknown, expired, already-revoked, malformed, or foreign-client token values, as required to avoid token-existence disclosure. Invalid client authentication returns HTTP 401; service/database failures return HTTP 503.
- All responses, including errors, MUST use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`; raw tokens are never echoed.


## 7. Privacy export and purge

### `GET /api/privacy/export`
- Requires an authenticated workspace owner.
- Returns JSON with `exportScope.completeness: "partial"`; the only included dataset is `journal_entries`. The payload lists excluded stores and discloses best-effort keyset consistency.
- Pagination is bounded by an export-start `created_at` cutoff and the deterministic `(created_at DESC, id DESC)` cursor. The server independently verifies each record's workspace ID.
- Synchronous export limits are 10,000 entries and 15 MiB of serialized journal data. The server independently rechecks the exclusive creation-time cutoff, validates and snapshots each row, and preflights strict JSON byte/depth/node bounds before serialization. Exceeding a limit returns HTTP 413 with `complete: false`; no partial file is returned.
- All success and error responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Repository pages, rows, and nested JSON are rejected before caller-controlled proxy traps or iterators can run.

### `POST /api/privacy/purge`
- Cookie-authenticated requests MUST pass the shared same-origin mutation guard before owner/session resolution, even though the operation remains unavailable.
- Requires an authenticated workspace owner.
- Returns HTTP 501 with `complete: false` and performs no deletions until a complete, retryable cross-store erasure workflow exists for PostgreSQL, R2, Supermemory, and connected providers. All success and error responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`.


## 6. Current `POST /api/chat` request boundary

- Requires canonical session/API-key/OAuth tenant resolution before request-body parsing.
- Accepts `application/json` only; rejects other media types with HTTP 415.
- The actual streamed body is capped at 2 MiB. `Content-Length` is an early-rejection hint only; missing or inaccurate headers do not bypass byte counting. Invalid UTF-8 or JSON is rejected.
- Requires 1–50 messages, each with a `user` or `assistant` role and string content no longer than 32,000 characters. Client-supplied `system` and `tool` roles are rejected. The selected latest user query is limited to 8,000 characters.
- Assistant preferences are normalized against the shared allowlisted contract. The current route derives the active query from the latest user message; it does not treat client-supplied history as authoritative server state.
- SSE success and error responses use `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.


## Interactive OAuth consent boundary

- GET /api/auth/oauth2/authorize MUST reject duplicate recognized authorization parameters.
- Authorization-code issuance and consent submission MUST require an interactive Better Auth browser-session cookie. Authorization and x-api-key credentials MUST be rejected, even if a session cookie is also present; API keys and OAuth access tokens are not interactive user consent.
- POST /api/auth/oauth2/authorize MUST accept application/json only and enforce a 16 KiB actual streamed-byte limit. Content-Length is an early-rejection hint only.
- Consent responses, including authorization-code redirects and consent redirect targets, MUST use Cache-Control: no-store and X-Content-Type-Options: nosniff.
- The consent screen MUST use server-authoritative registered client metadata bound to the validated `client_id`, exact `redirect_uri`, requested scopes, and active workspace. It MUST show the registered application name/description, exact redirect host/origin, active workspace name, and requested scopes; it MUST NOT synthesize identity from the client ID.
- A developer-supplied website URL MUST be labelled unverified unless domain ownership is proven. Missing or mismatched metadata MUST prevent code issuance. Any metadata lookup response MUST exclude `secretHash`, client secrets, and unrelated tenant/member data and MUST be private/no-store.


## 8. OAuth developer client management

### `GET/POST/DELETE /api/oauth/clients`

- All methods require a canonical tenant context. Listing requires at least the `member` role; `viewer` and `guest` are denied. Owners/admins may list all applications in the active workspace. Ordinary members may list only applications whose canonical `ownerUserId` matches their authenticated user ID, and the owner predicate MUST be enforced in the database query. Registration requires at least the `member` role; deletion requires the `admin` role.
- Workspace-wide listing MUST evaluate current canonical owner/admin authority in the same query/transaction that selects clients. A request-time `TenantContext.role` or `ownerUserId = undefined` MUST NOT by itself authorize workspace-wide enumeration. Ordinary members remain restricted to their own clients; viewer/guest and missing/duplicate membership fail closed when membership is the authority. `POST` MUST revalidate the current workspace owner/admin/member row inside the same locked database mutation that inserts the client. `DELETE` MUST pass the canonical actor ID and recheck current owner/admin membership inside the same locked database mutation that deletes the client. Route-layer role checks are an early rejection only; membership revocation concurrent with a mutation MUST serialize against the write, and a delete with no authorized matching row MUST NOT return success.
- `POST` MUST accept `application/json` only and MUST cap the actual streamed body at 16 KiB. `Content-Length` is only an early-rejection hint.
- Registration MUST reject non-object bodies, unknown fields, invalid types, duplicate redirect URIs/scopes, unsupported scopes, and invalid or oversized values before database writes.
- Client names are limited to 100 characters; descriptions to 500; URLs and each exact redirect URI to 2,048 characters; redirect URI count to 1–10. Redirect URIs MUST reject wildcards, credentials and fragments; HTTPS is required except for loopback HTTP development clients. Logo and website URLs MUST be HTTPS.
- `isPublic` MUST be a boolean when supplied. Allowed scopes MUST be a duplicate-free subset of the supported OAuth scope allowlist.
- The response MUST return a newly generated confidential-client secret only once, at creation. `secretHash` MUST NOT appear in any client response.
- Every success and error response MUST set `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Database/provider failures MUST not be misreported as authentication or client-input errors, and raw internal error details MUST NOT be returned.
- `DELETE` MUST reject duplicate `clientId` query parameters and require exactly one bounded client identifier.

## 9. First-party API key management

### GET/POST /api/auth/api-keys and PATCH/DELETE/POST /api/auth/api-keys/:id

- GET requires at least the `member` role; `viewer` and `guest` contexts are denied. Owners and admins may list all keys in the active workspace. Ordinary members may list only keys whose canonical creator (`referenceId`) matches their authenticated `userId`; both the database predicate and response mapping enforce this boundary.
- Workspace-wide visibility MUST be derived from current canonical workspace-owner/admin authority inside the listing query or a transaction with proven authorization ordering. A request-time `TenantContext.role` or caller-supplied role MUST NOT widen the query. If the actor is not currently authorized for workspace-wide visibility, the database predicate MUST restrict rows to the actor's canonical `referenceId`; viewer/guest, missing membership, or duplicate membership MUST fail closed when membership is the authority.
- Creation, update, revoke, and rotation require current workspace owner/admin authorization. The route's member-level context resolution is an early check only; the service and final database mutation predicate enforce the authoritative policy. Listing, updating, and revoking never expose key hashes or plaintext secrets.

- Every response, including errors and one-time secret responses, MUST set Cache-Control: no-store, Pragma: no-cache, and X-Content-Type-Options: nosniff.
- Mutation bodies MUST be application/json and MUST be capped at 16 KiB of actual streamed bytes; Content-Length is only an early-rejection hint.
- Bodies MUST be JSON objects. Unknown fields, invalid types, duplicate scopes, malformed JSON and out-of-range values MUST be rejected before mutation.
- Key names are limited to 100 characters. Scope arrays may contain at most 20 unique, non-empty strings of at most 64 characters. When supplied, expiresInDays MUST be an integer from 1 through 3650.
- Creation accepts only name, scopes and expiresInDays. Updates accept only name, enabled and scopes, and require at least one field. Rotation accepts only expiresInDays; an absent body or empty JSON object preserves the existing absolute expiry. Disabled or expired keys MUST NOT be reactivated by rotation.
- Creation and rotation may return the new plaintext key once. Listing, updating and revoking MUST NOT return plaintext key material. Internal service/database errors MUST NOT be exposed in response bodies.
- Rotation MUST perform deletion of the active key and insertion of its replacement in one atomic SQL statement (or an equivalent proven transaction); if insertion fails, the old key MUST remain valid. The statement MUST recheck current admin/owner membership, workspace plan and active-key quota.
- Per-key request counting and rate-limit admission MUST be performed by one atomic conditional database update that rechecks enabled state, expiry, current workspace membership, and the active-window counter; a read/compute/write sequence MUST NOT be used.
- If expiresInDays is omitted, rotation MUST preserve the key's existing absolute expiry; it MUST NOT silently convert an expiring key into a non-expiring key. Explicit expiry MUST be an integer from 1 through 3650 days.

## 9. First-party API-key resource scopes

First-party API keys are not session-equivalent. The supported scopes are `read`, `write`, `memory.read`, and `memory.write`; `read` aliases `memory.read`, and `write` aliases `memory.write`. Wildcards and unknown scopes grant no capability. Newly created keys default to `memory.read`.

| Route | Methods | Required API-key scope | API-key access |
|---|---|---|---|
| `/api/chat` | `POST` | `memory.read` | Allowed |
| `/api/agent/ui-actions` | `POST` | `memory.read` | Allowed only for the route's registered safe handlers |
| `/api/journal` and `/api/journal/:id` | `GET`, `HEAD` | `memory.read` | Allowed |
| `/api/journal` | `POST` | `memory.write` | Allowed |
| `/api/journal/:id` | `PUT` | `memory.write` | Allowed |
| `/api/journal/:id` | `DELETE` | None | API-key requests are denied by scope policy; session-authenticated requests return 501 without mutation until approval execution is verified |
| All other routes, including API-key management, workspace administration/switching, OAuth client management, privacy export/purge | Any | None | Denied by default |

Role checks and canonical current workspace membership remain required. A write scope never implies read access. Unknown legacy scope entries grant nothing; malformed scope metadata fails closed. This table describes the implemented policy but is not a claim that automated verification has run.


## OAuth consent revocation

### `DELETE /api/oauth/consents?clientId=client_...`

- Requires a verified interactive browser session; API keys and OAuth bearer tokens are not accepted.
- The server derives `userId` and `workspaceId` from the canonical session context. Caller-supplied identity fields are not accepted.
- Exactly one bounded `clientId` query parameter is required.
- Revocation marks active access/refresh token rows revoked and deletes the matching consent record in one parameterized PostgreSQL statement scoped to the exact `(user_id, client_id, workspace_id)` tuple. This is required because the Neon HTTP driver does not support interactive transactions; separate update/delete statements are prohibited. A statement failure rolls back both effects so consent cannot be partially revoked.
- Access-token verification and refresh-token issuance additionally require a canonical consent row that still grants every scope embedded in the token. A missing or reduced consent fails closed.
- All responses use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`; internal database errors are not returned.


## OIDC UserInfo claim scope and authentication time

- `sub` and Debo's documented `workspace_id` identity claim are returned for a valid `openid` token.
- `email` and `email_verified` MUST be omitted unless the token has the `email` scope.
- `name`, `picture`, and `updated_at` MUST be omitted unless the token has the `profile` scope.
- An ID token MUST NOT emit `auth_time` unless the authorization flow supplies a canonical authentication timestamp. Token issuance time MUST NOT be substituted for the time the user authenticated.

## OIDC discovery and JWKS edge routing

- Requests to `/.well-known/openid-configuration`, `/.well-known/oauth-authorization-server`, and `/api/auth/oauth2/jwks` on `auth.debo.life` MUST be proxied to the configured canonical auth/web upstream. The gateway MUST NOT generate substitute discovery metadata or key material.
- If no trusted upstream is configured, these endpoints MUST return HTTP 503 rather than fabricated success responses.
- The discovery document's advertised ID-token signing algorithms MUST match the OAuth token service, and JWKS MUST publish the matching public RSA key only.


## API-key creation authorization revalidation

API-key creation MUST recheck the canonical workspace plan and current owner/admin membership in the same conditional database statement that inserts the key. A zero-row insert must fail closed and must not be treated as success. The current preflight quota count is not a concurrency-safe quota reservation; concurrent active-key creation remains unverified until a database-enforced reservation and PostgreSQL race test exist.


## Better Auth API-key plugin routes

The built-in Better Auth `/api/auth/api-key/*` HTTP route family is intentionally disabled at the web catch-all boundary and returns a generic HTTP 404 with `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. API-key lifecycle operations MUST use the Debo-owned workspace-scoped `/api/auth/api-keys` and `/api/auth/api-keys/:id` endpoints; clients MUST NOT call the plugin's default user-owned CRUD endpoints.


## Better Auth catch-all path normalization

The catch-all route MUST reject the built-in `/api/auth/api-key/*` family before calling Better Auth. Its path policy MUST detect nested percent-encoded aliases, reject encoded slash/backslash separators and malformed escapes, and fail closed when a path segment cannot be normalized within a bounded number of decoding passes. This prevents router-dependent decoding from bypassing the route boundary. The plural Debo-owned `/api/auth/api-keys` routes remain distinct and supported.
