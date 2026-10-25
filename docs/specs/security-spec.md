# Normative Specification: Security Architecture

This document is a normative specification using RFC 2119 language.

---

## 1. Authorization & Tenant Isolation

1. **Non-LLM Authority Invariant**: The Large Language Model MUST NOT be the authority for permissions. All access controls, tenant scoping, and authorization checks MUST be enforced deterministically by Debo application code.
2. **Tenant Scoping**: Every database query, vector search, storage lookup, and cache access MUST unconditionally filter on `workspace_id`.
3. **Role Enforcement**: Every request to a protected route or tool MUST verify that the authenticated user possesses the required role capability (`owner`, `admin`, `member`, `viewer`).

---

## 2. Input Sanitization & Threat Defense

- Ingested files, emails, and web clips MUST be stripped of malicious control characters and wrapped in XML data delimiters before being presented to model contexts.
- Pre-signed object storage URLs MUST NOT exceed a 15-minute expiration window.
- Outbound network requests from worker nodes MUST block private IP address ranges (RFC 1918) to prevent SSRF vulnerabilities.
- Destructive operations (permanent file deletion, memory purging, workspace destruction) MUST require explicit user confirmation.

- The `POST /api/agent/ui-actions` endpoint MUST enforce a 64 KiB request-body limit while streaming bytes; `Content-Length` is only an early-rejection hint and MUST NOT be trusted as the only size check.
- Memory-search queries from UI actions MUST be limited to 2,048 characters before provider dispatch.
- UI-action responses containing personal memory data, including error responses, MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

## 3. UI Action Execution and Human Approval

- UI action payloads MUST be treated as untrusted proposals, not authority.
- An approval token prefix, length, or caller-provided string MUST NOT authorize a sensitive action.
- Sensitive actions MUST remain unavailable until a server-owned pending approval record is durably issued, verified cryptographically against the authenticated user, workspace, tool, risk tier, parameters, and pending approval ID, and consumed safely for execution.
- A route MUST NOT return a completed/success response unless a registered server-side handler actually performs the advertised operation. Unimplemented action handlers MUST fail closed without side effects.
- Citation inspection MUST NOT claim verification or a confidence score unless it checks the canonical source and exact provenance.
- Memory-provider errors MUST be surfaced as unavailable/error responses; they MUST NOT be converted into a successful empty search result.
- The in-memory checkpointer MUST reject cross-workspace thread reuse, validate every record before returning history, and return defensive copies. It is not a substitute for the required transactional Neon PostgreSQL checkpointer.



## 4. Approval-token utility boundary

A valid HMAC token is only a cryptographic envelope. It MUST NOT be treated as proof that an approval row exists, that the user still has permission, or that the approval has not already been used. The envelope helper MUST bind the canonical approval-record ID, authenticated user, workspace, registered tool, server-owned risk tier, exact canonical JSON parameters, issue time and expiry. It MUST reject malformed payloads, non-JSON values, prototype-sensitive keys, weak secrets and lifetimes over 15 minutes. Canonical parameter serialization MUST be bounded to 256 KiB of aggregate UTF-8 JSON, at most 20,000 nodes and a nesting depth of 32; implementations MUST reject over-budget input before assembling an unbounded serialized copy. Signing secrets MUST contain at least 32 UTF-8 bytes and no whitespace.

Sensitive execution MUST additionally load the canonical Neon approval row and atomically transition an unexpired, approved row to a consumed state before any side effect. The transition MUST be scoped by record ID, workspace, user, tool, risk tier, parameter hash, status and expiry. A signed envelope alone MUST NOT enable an executor. Until the durable ledger, atomic consumption, idempotent executor and audit path are implemented and tested, write-capable actions remain disabled.


## 5. MCP signed bearer identity

HMAC verification establishes only that a token envelope was signed by a holder of the shared secret. Before any MCP tool or resource dispatch, the server MUST resolve the token's `(workspaceId, userId)` against current canonical Neon workspace membership and MUST derive the effective role from that membership record. A token-supplied role MUST NOT grant or preserve permissions after a role change or membership revocation. A secret-only verifier without a canonical membership lookup MUST reject signed tokens. Token issuers/verifiers MUST require a secret of at least 32 UTF-8 bytes, an exact bounded claim set, a valid role, and a lifetime no longer than 15 minutes.


## 6. OAuth 2.0 and OpenID Connect token lifecycle

- Authorization codes, access tokens, refresh tokens and client secrets MUST be stored only as SHA-256 hashes. Raw bearer credentials MUST NOT appear in database columns, logs or audit metadata.
- Authorization codes MUST be bound to the exact registered redirect URI, client, tenant, scope, PKCE S256 challenge and optional OIDC nonce. Code redemption MUST atomically transition an unconsumed, unexpired row and return the updated row; a prior read followed by an unconditional update is insufficient.
- PKCE S256 MUST be required for public and confidential clients. Requested scopes MUST be a duplicate-free subset of the registered client's allowed scopes at both authorization and consent submission.
- Refresh tokens MUST have an independent bounded expiry and MUST be rotated with a conditional atomic consume. Concurrent replay MUST NOT issue multiple token pairs. Access-token verification MUST fail closed if canonical workspace membership is absent or the role is invalid.
- OIDC ID tokens MUST use an externally verifiable asymmetric signing algorithm. The issuer MUST be a configured canonical HTTPS origin and MUST NOT be derived from forwarded host/protocol headers. JWKS MUST publish public key material only. Token issuance MUST fail closed if the private key and published public JWK are missing or do not match.
- Database migrations MUST create the OAuth tables and remove legacy plaintext code/token columns after hashing existing values. OAuth readiness remains NOT VERIFIED until the migration and adversarial tests run against the target database and build gates pass.

## 7. OAuth access-token resource authorization

- OAuth bearer tokens MUST NOT be treated as session-equivalent credentials.
- Every endpoint that accepts an OAuth access token MUST have an explicit HTTP method + normalized path policy mapping it to one or more required resource scopes.
- The current mapping is intentionally narrow: `POST /api/chat` and `GET/HEAD /api/journal[/:id]` require `memory:read`; `POST /api/journal` and `PUT/PATCH/DELETE /api/journal/:id` require `memory:write`.
- `memory:write` MUST NOT imply `memory:read`. Route-required scopes and any explicitly requested additional scope MUST all be present.
- Unclassified routes MUST reject OAuth access tokens by default, including workspace administration/switching, OAuth client management, privacy export/purge, agent UI actions, and future routes until a reviewed scope policy exists.
- Session-cookie and first-party API-key behavior is unchanged by the OAuth-specific route policy.


## 8. OAuth token revocation

- The RFC 7009 revocation endpoint MUST authenticate confidential clients with their registered client secret. Public clients MUST identify with `client_id` only and MUST NOT submit a client secret or use HTTP Basic authentication.
- A request MUST NOT use more than one client authentication method. Ambiguous or duplicate form parameters MUST fail closed.
- Token revocation MUST atomically scope its update to the authenticated client's canonical ID as well as the token hash and unrevoked state. A client MUST NOT revoke another client's token.
- Unknown, expired, already-revoked, malformed, and foreign-client token values MUST have a non-disclosing HTTP 200 response after successful client authentication. Invalid client authentication MUST return HTTP 401 and MUST NOT mutate token state.
- Revocation parsing MUST enforce a bounded request size, and operational database failures MUST return a safe unavailable response rather than an uncaught error.

## 9. Document-worker internal authentication and truthful job completion

- DEBO_INTERNAL_AUTH_SECRET MUST be explicitly configured at runtime and contain at least 32 UTF-8 bytes. The service MUST NOT use a repository-known or weak default secret.
- Internal bearer credentials MUST be compared in constant time. Missing or weak configuration MUST fail closed with HTTP 503 for protected operations and readiness checks.
- Document-processing endpoints MUST reject absent content and malformed base64 rather than substitute sample documents.
- Multipart uploads MUST be bounded before the full body is copied into application memory. Oversized files MUST return HTTP 413.
- /jobs/parse MUST NOT report COMPLETED or return artifact URLs unless the requested source was fetched using SSRF-resistant URL validation and the output artifacts were successfully persisted. Until that path is implemented, the endpoint MUST return a typed HTTP 503 without side effects.


## 10. TypeScript worker HTTP boundary

- The `apps/worker` `POST /events` and `GET /runs/{idempotencyKey}` routes MUST require a runtime-configured `DEBO_INTERNAL_AUTH_SECRET` of at least 32 UTF-8 bytes, with no fallback. Bearer credentials MUST be compared in constant time. Missing/weak configuration MUST return HTTP 503; missing or invalid credentials MUST return HTTP 401.
- Internal authentication MUST precede event-body parsing and run-record lookup. Private network/tunnel isolation is defense in depth only.
- Event requests MUST be JSON and MUST be limited to 64 KiB while streaming, regardless of `Content-Length`. Invalid UTF-8/JSON and unsupported event types MUST fail with typed errors; response bodies MUST NOT echo raw payloads or internal exceptions.
- Responses containing workflow output or run metadata MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- The process-local `TaskExecutor` MUST be selectable only under explicit `NODE_ENV=development` or `NODE_ENV=test`. Production/staging/unset environments MUST NOT claim readiness or process events until a real durable Trigger.dev adapter and canonical tenant binding are wired. Liveness MAY remain healthy while readiness returns HTTP 503.


## 11. OAuth token endpoint request parsing

- The token endpoint MUST accept only `application/x-www-form-urlencoded` requests; JSON compatibility parsing is not part of the OAuth token endpoint contract.
- The endpoint MUST reject declared bodies above 16 KiB before reading and MUST enforce the same ceiling against actual streamed bytes when `Content-Length` is missing or inaccurate.
- Form parameter names MUST be unique. Duplicate `grant_type`, `client_id`, `client_secret`, `code`, `redirect_uri`, `code_verifier`, or `refresh_token` values MUST fail closed rather than silently selecting one.
- A request MUST use exactly one client authentication method. HTTP Basic authentication MUST NOT be combined with body `client_id` or `client_secret`; confidential clients MUST prove possession of their secret; public clients MUST use `client_id` only.
- Request parsing and authentication-shape validation MUST happen before database access. Responses MUST be non-cacheable and MUST NOT expose parser exceptions or credential values.


## 12. Approval ledger schema foundation — 2026-10-26

The repository schema and migration define canonical approval binding fields (`requested_by`, server-owned risk tier, parameter hash, expiry, idempotency key and consumption time) plus tenant-bound lifecycle events. The migration expires legacy pending/approved records that lack these bindings before applying active-state constraints. It has **not** been applied to a live Neon database.

This is schema groundwork only. The approval issuer, user-resolution endpoint, atomic one-time consume plus audit operation, registered idempotent executor and reconciliation path are not wired. The event table is append-only by application contract, not yet protected from direct database mutation. External/destructive writes MUST remain disabled; readiness remains NOT VERIFIED.
