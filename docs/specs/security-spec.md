# Normative Specification: Security Architecture

This document is a normative specification using RFC 2119 language.

---

## 1. Authorization & Tenant Isolation

5. **Agent Checkpoint Ownership**: Every agent thread MUST have one immutable canonical workspace/user binding. Every checkpoint read/write MUST be scoped by workspace, user, and thread; a submitted or guessed thread ID MUST NOT rebind to another workspace or user. Current workspace membership MUST be checked server-side. State snapshots MUST be bounded and reject Proxy objects/arrays before reflection, accessors/toJSON hooks, cycles, unsafe object keys, and non-JSON values before persistence. Production MUST fail closed without a configured durable checkpoint store; a process-local in-memory store MUST NOT satisfy production durability.
6. **Citation Claim Grounding**: Source-quote presence alone MUST NOT be treated as proof of a paraphrased claim. Until separately evaluated semantic-entailment verification is available, factual agent output MUST be restricted to the approved exact-source-excerpt format or be withheld; arbitrary uncited factual prose MUST fail closed.

1. **Non-LLM Authority Invariant**: The Large Language Model MUST NOT be the authority for permissions. All access controls, tenant scoping, and authorization checks MUST be enforced deterministically by Debo application code.
2. **Tenant Scoping**: Every database query, vector search, storage lookup, and cache access MUST unconditionally filter on `workspace_id`.
3. **Role Enforcement**: Every request to a protected route or tool MUST verify that the authenticated user possesses the required role capability (`owner`, `admin`, `member`, `viewer`, `guest`). The canonical role model MUST represent `viewer` explicitly as read-only. Viewers and guests MAY read; only member-or-higher roles MAY write; only admin-or-owner roles MAY delete, administer, or export. Tool approval continues to use each registered tool's explicit server-owned required-role policy. Journal collection/item GET handlers MUST enforce `read` before repository/provider access; POST and PUT handlers MUST enforce `write` before body parsing or mutation. OAuth/API-key scopes are additional gates and MUST NOT replace role authorization.

**Session workspace selection:** When a session has a non-null `active_workspace_id`, the server MUST verify that the authenticated user is currently a member of exactly that workspace. When the field is absent, automatic selection is permitted only if exactly one membership exists. Zero memberships MUST be denied; multiple memberships MUST fail closed and require an explicit workspace switch. To make explicit selection possible, `GET /api/workspaces` MUST authenticate the Better Auth session independently of the active tenant and list only the authenticated user's current memberships; it MUST work when the active workspace is absent, stale, or ambiguous, MUST NOT select/change the active workspace, MUST deny API-key/OAuth credentials, MUST fail closed on duplicate membership rows, and MUST return no-store/nosniff responses. A zero-membership result is an empty list, not authority to bypass the atomic signup/workspace-provisioning boundary. Implementations MUST NOT use an unordered `LIMIT 1` query to choose a tenant. The workspace-switch endpoint MUST authenticate the session independently from its active workspace and derive user/session IDs only from the verified session record. It MUST reject ambiguous duplicate target-membership rows. The final session UPDATE MUST include the exact session ID and user ID, require `expires_at >` the mutation timestamp, and recheck that exactly one matching target-workspace membership exists in the same SQL statement; it MUST use `RETURNING` and fail closed when no row is returned. A separate preflight membership read alone is insufficient because revocation or expiry can race the mutation. For every state-changing app-owned API route that accepts a Better Auth session cookie—including workspace creation/switching, journal create/update/deletion (even while deletion remains unavailable), API-key create/update/revoke/rotate, chat and UI actions, OAuth client registration/deletion, OAuth consent revocation, and privacy purge (even while purge remains unavailable)—the server MUST require a same-origin `Origin` header or, only when `Origin` is absent, a same-origin `Referer`. Opaque (`null`), malformed, cross-origin, or missing-both values MUST be rejected with HTTP 403 before authentication-dependent service/database access or body parsing. Origin-guard bypass MUST mirror the authentication resolver's actual precedence: a non-empty trimmed `x-api-key` selects API-key verification and prevents session fallback; an absent/empty `x-api-key` allows `Authorization` processing, and only an exact `Bearer ` prefix with a token beginning `debo_live_` or `debo_oat_` selects a supported explicit-credential path. Unsupported or malformed Authorization values MUST NOT suppress the cookie-session origin check because the resolver falls back to the session cookie. If a non-empty but whitespace-only `x-api-key` survives header parsing, it wins the resolver's raw-truthiness check, trims to empty, and falls back to the session; it MUST NOT suppress the guard. Explicit credential requests remain subject to their own authentication and scope policies. Better Auth handlers and OAuth protocol endpoints retain their protocol-specific CSRF/state rules and are outside this generic app-route helper. The interactive browser-session consent mutation `POST /api/auth/oauth2/authorize` MUST independently require a same-origin `Origin`, or a same-origin `Referer` only when `Origin` is absent, before session resolution or body parsing. This protocol-specific origin check is defense in depth and does not replace PKCE, OAuth `state`, or any separate CSRF-token requirement; other OAuth protocol endpoints remain governed by their own protocol controls.
4. **API-Key Rate Limit Authority**: Request RPM MUST be derived from the canonical current workspace plan on every API-key verification. Persisted per-key `rate_limit_max` values are compatibility/display metadata and MUST NOT grant a key the higher limit from a prior plan. The conditional admission UPDATE MUST recheck that the workspace plan still matches the plan used to calculate the effective cap and MUST enforce that cap in the same statement. Unknown or missing workspace plans MUST fail closed. Legacy rate-limit metadata SHOULD be normalized on successful admission and administrative mutation.

5. **API-Key Metadata Visibility**: `GET /api/auth/api-keys` MUST require a member-or-higher role. Owners/admins may list workspace keys; ordinary members MUST see only keys created by their canonical user ID; viewers/guests MUST be denied. The database query and response mapping MUST both enforce this boundary. Key hashes and plaintext secrets MUST never appear in list responses. Update, revoke, and rotation require current owner/admin authorization.

**Current-role credential metadata listing boundary:** Workspace-wide API-key and OAuth-client listings MUST derive current owner/admin authority from canonical workspace ownership and/or exactly one current owner/admin membership in the same SQL statement (or a transaction with proven authorization ordering) that selects rows. A request-time `TenantContext.role`, caller-supplied `ownerUserId`, or omitted owner filter MUST NOT widen visibility. Ordinary members may list only their own records; viewers/guests MUST be denied. When membership is the authority, zero or duplicate rows MUST fail closed. API-key hashes, plaintext credentials, and OAuth `secretHash` MUST remain excluded.

6. **API-Key Mutation Service Boundary**: API-key create/update/revoke/rotate service methods MUST independently reject missing identity and non-owner/non-admin contexts. Request-layer role checks do not replace service-layer checks. Every update/delete mutation MUST include a database predicate confirming the same workspace's current owner or current admin/owner membership, so an intervening role revocation cannot rely on stale request context. Creation MUST validate name and expiration ranges before database writes.
7. **Citation Span Integrity**: citation source offsets MUST index the original source string, not a transformed copy whose length may change. Case-insensitive matching MUST preserve returned offsets so `source.slice(startChar, endChar)` corresponds to the cited span in the original text. Invalid minimum quote lengths and non-string runtime inputs MUST fail closed.
8. **OAuth Client Mutation Boundary**: OAuth client registration MUST revalidate the current workspace and owner/admin/member membership in the same database mutation statement. Client deletion MUST revalidate the current workspace owner/admin identity in the same statement. Mutation statements MUST lock the canonical workspace and relevant membership row so concurrent role revocation is serialized against the write; route-layer role checks alone are insufficient. Missing or revoked membership MUST fail closed, and deletion MUST NOT report success when no authorized row was removed.

---

**Credential membership cardinality:** Session, first-party API-key, OAuth bearer, MCP signed-token, and custom credential resolution MUST require exactly one current `workspace_members` row for the exact `(workspace_id,user_id)` pair before deriving a role or dispatching tenant-scoped work. Zero rows MUST deny; more than one MUST fail closed as an integrity conflict. Resolvers MUST NOT use unordered `LIMIT 1` to choose a role. The database `UNIQUE(workspace_id,user_id)` constraint is required, but resolver-side fail-closed behavior remains mandatory until duplicate data is reconciled and the migration is verified against PostgreSQL.

**Workspace invitation mutation:** `DeboWorkspaceService.inviteWorkspaceMember()` and any future invitation endpoint MUST derive actor identity from the verified server context, then re-check exactly one current `workspace_members` row for the exact `(workspace_id,user_id)` pair and the required owner/admin capability in the same atomic mutation that creates the member record. A caller-provided `TenantContext.role` or preflight SELECT MUST NOT authorize the write by itself. The requested target role MUST be checked against an explicit server-owned role-grant matrix; if the matrix is absent or ambiguous, the operation MUST fail closed. Personal workspaces MUST remain single-member. Duplicate prevention and member-plan quota reservation MUST be concurrency-safe and atomic with the insert, backed by `UNIQUE(workspace_id,user_id)`. The persisted membership lifecycle MUST match the canonical `INVITED -> ACTIVE -> REVOKED` contract; invitation code MUST NOT silently grant active access unless the approved workflow explicitly defines that transition.


**Database-enforced tenant ancestry:** Every workspace-owned parent/child relationship MUST prove that the child and parent belong to the same canonical workspace. Independent foreign keys to a parent ID and to `workspaces.id` are insufficient. SourceChunk, Memory, Citation, and journal-source relations MUST use composite foreign keys or equivalent database constraints; a citation's chunk MUST belong to its cited source. Application-level workspace filters remain mandatory but cannot substitute for relational integrity. Migrations MUST detect and explicitly reconcile existing mismatched rows before constraints are enabled; no silent tenant reassignment is permitted.

## 1A. Authentication Secret Material

`BETTER_AUTH_SECRET`, `AUTH_SECRET`, `DEBO_MCP_AUTH_SECRET`, and `DEBO_INTERNAL_AUTH_SECRET` MUST contain at least 32 UTF-8 bytes and MUST contain no whitespace. Authentication configuration MUST fail closed when a selected secret is invalid; an explicitly configured invalid dedicated secret MUST NOT silently fall back to another secret. HMAC token issuance and verification MUST use the same shared validation policy.

## 2. Input Sanitization & Threat Defense

- Ingested files, emails, and web clips MUST be stripped of malicious control characters and wrapped in XML data delimiters before being presented to model contexts. Source-controlled opening/closing tags matching the chosen delimiter MUST be escaped before wrapping, including case and whitespace variants, so payload text cannot terminate or nest the server-owned boundary.
- Privacy export repository pages, rows, and nested JSON values MUST be rejected if they are Proxy objects/arrays or contain accessor-backed properties, symbol keys, custom prototypes, or caller-controlled iterators. Exporters MUST reject proxies before reflection and snapshot rows through own data descriptors; rejection MUST NOT invoke getters, iterators, or Proxy traps.
- Workflow task inputs and scheduler payloads MUST reject top-level and nested Proxy objects/arrays before reflective inspection or canonical JSON hashing. This boundary MUST use non-trapping detection and MUST NOT execute caller-controlled Proxy traps.
- Pre-signed object storage URLs MUST NOT exceed a 15-minute expiration window.
- Outbound network requests from worker nodes MUST block private IP address ranges (RFC 1918) to prevent SSRF vulnerabilities.
- Destructive operations (permanent file deletion, memory purging, workspace destruction) MUST require explicit user confirmation.

- The `POST /api/agent/ui-actions` endpoint MUST enforce a 64 KiB request-body limit while streaming bytes; `Content-Length` is only an early-rejection hint and MUST NOT be trusted as the only size check.
- Memory-search queries from UI actions MUST be limited to 2,048 characters before provider dispatch.
- UI-action responses containing personal memory data, including error responses, MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

### Bounded JSON bodies for workspace and journal mutations

- `POST /api/workspaces` and `POST /api/workspaces/switch` MUST enforce a 16 KiB actual streamed-byte ceiling before JSON parsing. `POST /api/journal` and `PUT /api/journal/:id` MUST enforce a 2 MiB actual streamed-byte ceiling. `Content-Length` is an early-rejection hint only; missing, malformed, or underreported lengths MUST NOT bypass byte counting.
- Authentication/role checks and the cookie-session origin guard MUST remain before body parsing. Invalid JSON/object shape or invalid journal/workspace field types MUST fail with HTTP 400; oversized bodies MUST fail with HTTP 413 before repository/service mutation.

## 3. UI Action Execution and Human Approval

- UI action payloads MUST be treated as untrusted proposals, not authority.
- Action-executor parameters MUST pass through the bounded, descriptor-aware canonical JSON validator before cloning or dispatch. Object and array-index accessors, toJSON hooks, Proxy objects/arrays and their reflection traps, cycles, hidden/symbol properties, unsafe keys, non-JSON values, over-256-KiB UTF-8 representations, more than 20,000 nodes, and nesting deeper than 32 MUST be rejected without invoking caller code, authorization callbacks, or handlers. Implementations MUST NOT call JSON.stringify on an untrusted object before applying these bounds.
- Approval-ledger public method boundaries MUST apply the same non-executing input discipline to actor context and issue/resolve/consume envelopes: reject Proxy records before reflection, read only own data descriptors, and reject accessors, symbols, and unexpected fields before policy lookup or database access. Regression tests MUST assert that getter/trap counters remain zero and no SQL statement is issued for rejected envelopes.
- An approval token prefix, length, or caller-provided string MUST NOT authorize a sensitive action.
- Sensitive actions MUST remain unavailable until a server-owned pending approval record is durably issued, verified cryptographically against the authenticated user, workspace, tool, risk tier, parameters, and pending approval ID, and consumed safely for execution.
- A route MUST NOT return a completed/success response unless a registered server-side handler actually performs the advertised operation. Unimplemented action handlers MUST fail closed without side effects.
- Citation inspection MUST NOT claim verification or a confidence score unless it checks the canonical source and exact provenance.
- Memory-provider errors MUST be surfaced as unavailable/error responses; they MUST NOT be converted into a successful empty search result.
- The in-memory checkpointer MUST reject cross-workspace thread reuse, validate every record before returning history, and return defensive copies. It is not a substitute for the required transactional Neon PostgreSQL checkpointer.

## 4. Approval-token utility and durable ledger

A valid HMAC token is only a cryptographic envelope. It MUST NOT be treated as proof that an approval row exists, that the user still has permission, or that the approval has not already been used. The envelope helper MUST bind the canonical approval-record ID, authenticated user, workspace, registered tool, server-owned risk tier, exact canonical JSON parameters, issue time and expiry. It MUST reject malformed payloads, non-JSON values, prototype-sensitive keys, weak secrets and lifetimes over 15 minutes. Canonical parameter serialization MUST be bounded to 256 KiB of aggregate UTF-8 JSON, at most 20,000 nodes and a nesting depth of 32; implementations MUST reject over-budget input before assembling an unbounded serialized copy. Signing secrets MUST contain at least 32 UTF-8 bytes and no whitespace.

The approval ledger service now defines server-owned issue/resolve/consume primitives. Issuance and lifecycle events, approval/rejection and events, and atomic consumption and its event MUST each be one SQL statement because the configured Neon HTTP driver does not support interactive transactions. Every statement MUST re-check current workspace membership/owner and the server-owned tool policy. Consumption MUST match approval ID, workspace, requesting user, tool, risk tier, parameter hash, approved state and expiry, and MUST transition the row to consumed before a caller may attempt any side effect.

These primitives are not wired to an authenticated endpoint or a registered action executor, and the migrations have not been applied or tested against PostgreSQL. The service does not mint tokens or execute tools. Migration `0003_tool_approval_events_append_only` rejects ordinary direct UPDATE/DELETE/TRUNCATE on the lifecycle event table while permitting nested FK cascades for tenant erasure; a privileged database owner can still alter/disable triggers, so least-privilege role separation remains an open control. Until a production policy registry, authenticated resolution path, idempotent real executor, failure reconciliation and database-role hardening are implemented and verified, write-capable actions MUST remain disabled. Readiness remains NOT VERIFIED.

## 5. MCP signed bearer identity

HMAC verification establishes only that a token envelope was signed by a holder of the shared secret. Before any MCP tool or resource dispatch, the server MUST resolve the token's `(workspaceId, userId)` against current canonical Neon workspace membership and MUST derive the effective role from that membership record. A token-supplied role MUST NOT grant or preserve permissions after a role change or membership revocation. A secret-only verifier without a canonical membership lookup MUST reject signed tokens. Token issuers/verifiers MUST require a secret of at least 32 UTF-8 bytes and no whitespace, an exact bounded claim set, a valid role, and a lifetime no longer than 15 minutes.

## 6. OAuth 2.0 and OpenID Connect token lifecycle

- The RFC 7009 revocation endpoint MUST accept only exact `application/x-www-form-urlencoded` or `application/json` media types (optional parameters allowed) and MUST enforce a 16 KiB actual streamed-byte limit before buffering/parsing. Missing, malformed, unsafe, or underreported `Content-Length` values MUST NOT bypass the limit; oversized bodies MUST return HTTP 413. All responses, including errors, MUST use no-store, Pragma no-cache, and nosniff headers.
- Authorization codes, access tokens, refresh tokens and client secrets MUST be stored only as SHA-256 hashes. Raw bearer credentials MUST NOT appear in database columns, logs or audit metadata.
- Authorization codes MUST be bound to the exact registered redirect URI, client, tenant, scope, PKCE S256 challenge and optional OIDC nonce. Code redemption MUST atomically transition an unconsumed, unexpired row and return the updated row; a prior read followed by an unconditional update is insufficient.
- Each authorization-code row MUST also bind the exact canonical consent row ID (consent_id) that authorized the request. GET authorization MUST capture the current consent row ID; POST consent MUST use the ID returned by the atomic grant. A code MUST NOT be created without a current consent record. Revoking consent MUST invalidate codes from that generation (prefer a database-enforced cascading relationship), and code consumption MUST verify the same consent ID still exists and grants every code scope in the same conditional statement that consumes the code.
- Code exchange MUST pass the consumed code's exact consent ID into token issuance. Token issuance MUST NOT reselect a newer consent row and substitute its ID for the generation that authorized the code. If the bound consent is revoked or replaced before token insertion, issuance MUST fail closed.
- PKCE S256 MUST be required for public and confidential clients. Requested scopes MUST be a duplicate-free subset of the registered client's allowed scopes at both authorization and consent submission.
- Every OAuth authorization request MUST include a non-empty `state` value within the documented 1,024-character bound. The authorization and consent flow MUST preserve that exact value through login/consent and return it unchanged on successful and error redirects. Missing or empty state MUST be rejected; state is an independent protection and MUST NOT be treated as a replacement for PKCE or same-origin browser checks.
- Refresh tokens MUST have an independent bounded expiry and MUST be rotated with a conditional atomic consume. Concurrent replay MUST NOT issue multiple token pairs. Access-token verification MUST fail closed if canonical workspace membership is absent or the role is invalid.
- OIDC ID tokens MUST use an externally verifiable asymmetric signing algorithm. The issuer MUST be a configured canonical HTTPS origin and MUST NOT be derived from forwarded host/protocol headers. JWKS MUST publish public key material only. Token issuance MUST fail closed if the private key and published public JWK are missing or do not match.
- The edge gateway MUST proxy OIDC discovery and JWKS requests to the configured canonical auth/web upstream. It MUST NOT synthesize signing-algorithm declarations or placeholder key sets. Missing or invalid upstream configuration MUST fail closed with HTTP 503. Advertised algorithms MUST match the token service's actual asymmetric signing algorithm, and JWKS MUST contain the matching public RSA JWK only.
- Database migrations MUST create the OAuth tables and remove legacy plaintext code/token columns after hashing existing values. OAuth readiness remains NOT VERIFIED until the migration and adversarial tests run against the target database and build gates pass.

## 7. OAuth access-token resource authorization

- OAuth bearer tokens MUST NOT be treated as session-equivalent credentials.
- Every endpoint that accepts an OAuth access token MUST have an explicit HTTP method + normalized path policy mapping it to one or more required resource scopes.
- The current mapping is intentionally narrow: `POST /api/chat` and `GET/HEAD /api/journal[/:id]` require `memory:read`; `POST /api/journal` and `PUT/PATCH/DELETE /api/journal/:id` require `memory:write`.
- `memory:write` MUST NOT imply `memory:read`. Route-required scopes and any explicitly requested additional scope MUST all be present.
- Unclassified routes MUST reject OAuth access tokens by default, including workspace administration/switching, OAuth client management, privacy export/purge, agent UI actions, and future routes until a reviewed scope policy exists.
- Session-cookie and first-party API-key behavior is unchanged by the OAuth-specific route policy.


## 4. Chat request resource and cache boundaries — 2026-10-26

- `POST /api/chat` MUST require the canonical authenticated tenant context before reading request data.
- The endpoint MUST accept only `application/json` and MUST cap the actual streamed body at 2 MiB. `Content-Length` is only an early-rejection hint; malformed, missing, inaccurate, or unsafe lengths MUST NOT bypass the streamed-byte ceiling.
- JSON bytes MUST decode as valid UTF-8. The request MUST contain an object with 1–50 messages; each message MUST have a `user` or `assistant` role and string content no longer than 32,000 characters. Client-supplied `system` and `tool` messages MUST be rejected.
- The selected user query MUST be non-empty and no longer than 8,000 characters before graph construction.
- Success and error responses MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- Assistant preferences are untrusted presentation input and MUST be normalized through the canonical allowlist; they MUST NOT influence authorization.
- These controls bound request parsing and do not constitute proof of durable checkpoints, model-backed reasoning, or end-to-end production readiness.


## 8. Interactive OAuth consent

- Authorization-code issuance and consent mutation MUST require a verified interactive browser session cookie. API-key and OAuth bearer credentials MUST NOT grant or bypass interactive consent, including when a browser cookie is also supplied.
- Recognized OAuth authorization query parameters MUST reject duplicate values rather than silently choosing one.
- OAuth consent JSON MUST be parsed with an actual streamed-byte ceiling of 16 KiB; Content-Length alone is insufficient. Non-JSON bodies MUST be rejected.
- Responses carrying authorization codes or consent redirect targets MUST use no-store and nosniff headers.
- The consent UI MUST display the canonical registered client name and description from a server-side lookup bound to the validated client ID; it MUST NOT derive an application identity from the client ID or caller-controlled query metadata.
- Before consent, the UI MUST show the exact validated redirect URI host/origin, the active workspace name, and every requested scope. The metadata and redirect target MUST be bound to the same validated authorization request that the POST handler revalidates.
- A registered website URL is unverified developer-supplied metadata unless domain ownership has been independently proven; the UI MUST label it accordingly and MUST NOT present it as a verified publisher identity. Unverified remote logos MUST NOT be loaded as trusted identity signals.
- Missing, mismatched, or unavailable client/redirect/workspace metadata MUST fail closed and MUST NOT result in authorization-code issuance. No client secret, `secretHash`, or unrelated workspace/member metadata may be returned to the consent UI.


## 9. OAuth developer client registration

- `POST /api/oauth/clients` MUST authenticate and authorize the canonical tenant before reading the body or performing a database mutation.
- The route MUST accept JSON only and enforce a 16 KiB actual streamed-byte ceiling; missing or inaccurate `Content-Length` MUST NOT bypass the limit.
- Registration inputs MUST use a strict object schema with no caller-supplied identity fields, bounded strings/arrays, unique redirect URIs/scopes, a supported-scope allowlist, and a boolean `isPublic` flag.
- Client names MUST be at most 100 characters, descriptions at most 500, and URLs/redirect URIs at most 2,048 characters. Redirect URIs MUST be exact, reject wildcards/credentials/fragments, and use HTTPS except for loopback HTTP. Logo and website URLs MUST use HTTPS.
- Client response objects MUST never expose `secretHash`; confidential client secrets may be returned only in the one-time creation response.
- All success and error responses for client list/register/delete endpoints MUST set `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Unexpected database errors MUST fail with a generic 503 response rather than leaking internals or being mislabeled as 400/401.
- Deletion MUST reject duplicate `clientId` query parameters.

## 10. First-party API key management

- Key-list, create, update, rotate and revoke responses MUST use Cache-Control: no-store, Pragma: no-cache, and X-Content-Type-Options: nosniff because creation and rotation may carry one-time bearer credentials.
- API-key mutation JSON MUST be bounded to 16 KiB of actual streamed bytes; missing or inaccurate Content-Length MUST NOT bypass the ceiling. Non-JSON bodies, malformed JSON, non-object bodies, unknown fields, invalid types, duplicate scopes and invalid expiry ranges MUST fail before database mutation.
- Key names MUST be non-empty and at most 100 characters. Scope arrays MUST contain no more than 20 unique values from the API-key allowlist (`read`, `write`, `memory.read`, `memory.write`); arbitrary scope names and `*` MUST be rejected. New keys default to `memory.read`. expiresInDays, when present, MUST be an integer between 1 and 3650.
- Rotation MUST NOT execute when supplied JSON is malformed or fails validation. Authentication and required role checks MUST precede body parsing.
- Unexpected database/service failures MUST return safe generic errors rather than raw internal exception messages. Atomic rotation is specified in section 11; the API-key scope allowlist and HTTP/MCP capability policies are specified in section 12 and `docs/specs/mcp-spec.md`.


## 11. First-party API key rotation atomicity

- Rotation MUST replace an existing key in one PostgreSQL statement, or in a transaction with proven rollback semantics. A delete followed by a separate insert is prohibited because an insertion failure or concurrent rotation can leave the workspace without the original credential or create multiple replacements.
- The mutation MUST recheck canonical workspace ownership/current admin membership, the unchanged workspace plan, the active-key quota, and the target key's active/unexpired state. Disabled or expired keys MUST NOT be reactivated by rotation.
- When expiresInDays is omitted, the replacement MUST retain the original absolute expires_at value. A caller-supplied expiry MUST be an integer between 1 and 3650 days.
- The old key MUST be deleted only if the replacement can be inserted by the same atomic statement. A failed or ineligible rotation MUST leave the old row unchanged.
- Rotation MUST preserve only a bounded JSON array of unique scopes from the API-key allowlist. Unsupported legacy scope entries MUST cause rotation to fail until the key is updated to supported scopes. Route-by-route HTTP and MCP tool capability checks remain mandatory and are enforced separately.
- Source-level tests do not prove PostgreSQL rollback, locking, quota races or concurrent rotation safety. Those require integration tests against PostgreSQL before production readiness can be claimed.

## 12. First-party API-key resource authorization

- New API-key creation and scope updates MUST use the allowlist `read`, `write`, `memory.read`, `memory.write`; wildcard and unknown scopes MUST be rejected. The default scope for a new key is read-only (`memory.read`).
- API-key requests MUST pass a separate explicit HTTP method/path capability policy. The currently permitted routes are `POST /api/chat` and `POST /api/agent/ui-actions` with `memory.read`; `GET/HEAD /api/journal[/:id]` with `memory.read`; `POST /api/journal` and `PUT /api/journal/:id` with `memory.write`. `DELETE /api/journal/:id` MUST perform no mutation until an explicit approval path and verified deletion executor exist; after normal authentication, the handler returns HTTP 501. API-key/OAuth scope policies may reject the request earlier.
- The compatibility alias `read` grants only `memory.read`; `write` grants only `memory.write`. Write MUST NOT imply read, and neither alias authorizes workspace administration, key management, OAuth client management, privacy export/purge, or any unclassified/future route.
- Unclassified routes MUST reject first-party API keys before credential verification or handler dispatch. Role checks and current canonical membership remain additional requirements, never substitutes for scope checks.
- MCP API-key sessions MUST use per-tool scope enforcement. Only read tools (search/recall/get/source) are currently enabled and require `memory.read`. Write-capable MCP tools, including save/update and permanent memory deletion, MUST remain unadvertised and undispatched until the server-owned approval lifecycle and a safe executor are wired and verified; when re-enabled, they MUST require `memory.write` plus the applicable approval policy.
- Unknown legacy scope entries MUST grant no capability; malformed stored scope arrays MUST fail closed. API-key rotation MUST NOT carry unsupported scope names into a replacement key.
- OAuth scope policy MUST also deny unimplemented `PATCH /api/journal/:id` and destructive `DELETE /api/journal/:id`; the authenticated session handler for deletion MUST return 501 without mutation until approval execution is verified.
- The HTTP route policy does not establish production readiness by itself. MCP scope behavior, tenant isolation, database integration, and the repository-wide build/test gates require executable verification.


## 7. OAuth consent revocation

- A user MUST be able to revoke an OAuth client's grant for the active canonical workspace through an authenticated browser-session endpoint.
- Revocation MUST invalidate persisted access and refresh tokens and delete the matching consent row in one atomic PostgreSQL statement scoped to the exact user/client/workspace tuple. Because the configured Neon HTTP driver does not support interactive transactions, separate update/delete statements are prohibited; a statement failure MUST roll back both effects.
- Access-token verification and refresh MUST fail closed when the canonical consent row is missing or no longer grants every scope embedded in the token. Token validity MUST NOT depend solely on the token's expiry timestamp.
- The revocation endpoint MUST derive identity from a verified browser session, reject duplicate client identifiers, return private no-store responses and never expose database exceptions.
- The consent tuple `(user_id, client_id, workspace_id)` MUST be unique, and concurrent grants MUST use an atomic upsert rather than creating duplicate consent rows.
- Every OAuth access/refresh token record MUST be bound to the exact consent row ID that authorized it. The database foreign key MUST use `ON DELETE SET NULL`; verification and refresh MUST reject a null or mismatched consent ID even when a later consent grants identical scopes.
- Consent revocation MUST invalidate the old consent generation. Re-granting consent MUST NOT reactivate tokens from a prior generation. Migration MUST bind legacy tokens only when a matching consent exists and revoke unbound legacy rows.
- Token insertion MUST retain a database-enforced foreign-key relationship to the consent row so a concurrent revocation cannot leave a token that can become valid after re-consent.


## API-key rate-limit atomicity

- Per-key request admission MUST use one atomic conditional database update to increment/reset the request counter and check the current window. A read/compute/write sequence is not sufficient because concurrent requests can all observe the same count and exceed the configured quota.
- The conditional update MUST recheck key identity, enabled state, expiry, current workspace membership, and the active-window counter condition. If no row is updated, the request MUST fail closed; stale preflight state MUST NOT be used to admit the request.
- A follow-up read may classify a failed reservation as revoked/expired, removed membership, or rate-limit exhaustion, but MUST NOT retry an unbounded counter update.


## API-key creation authorization revalidation

- The preliminary workspace/member reads are advisory only. The final key insertion MUST be a conditional database statement that rechecks the canonical workspace plan and current owner/admin membership in the same statement that creates the credential.
- If the conditional insert returns no row, the service MUST fail closed and MUST NOT report a key as created or return its secret as a successful result.
- The current implementation still uses a separate active-key count preflight. This does **not** serialize concurrent key creation against the plan quota; a database-enforced quota reservation and PostgreSQL concurrency test remain open requirements.
- The final mutation statements for API-key creation/rotation and OAuth-client registration/deletion MUST also fail closed unless exactly one canonical workspace_members row exists for the exact (workspace_id,user_id) pair. A preflight exact-one read alone is insufficient; cardinality must be enforced in the final statement or in a transaction with demonstrated serialization. The database UNIQUE(workspace_id,user_id) constraint remains required after existing duplicates are reconciled. This cardinality condition does not replace each operation's owner/admin/member role policy.

## API-key re-enablement safety gate

- Until a database-enforced active-key quota reservation is implemented and concurrency-tested, an update request with `enabled: true` MUST NOT transition a disabled API key back to enabled.
- The conditional UPDATE MUST include the existing row's `enabled = true` predicate when `enabled: true` is requested. A disabled key therefore produces no updated row and MUST NOT be reported as successfully enabled.
- Idempotent updates to keys that are already enabled remain permitted. Disabling keys remains permitted.
- This is a temporary fail-closed restriction, not complete quota enforcement. Concurrent active-key creation still requires a database-enforced reservation and PostgreSQL race tests.


## Better Auth API-key plugin route containment

- The built-in Better Auth API-key CRUD route family under `/api/auth/api-key/*` MUST NOT be exposed as a public HTTP management API. The catch-all route MUST return a generic HTTP 404 with private/no-store security headers before invoking the Better Auth handler.
- API-key lifecycle operations MUST use Debo's workspace-scoped `/api/auth/api-keys` and `/api/auth/api-keys/:id` routes and `DeboApiKeyService`, which enforce canonical workspace role and quota policy. Session authentication or plugin-level user ownership alone is not sufficient for the workspace authorization contract.
- Encoded path segments and malformed path encodings MUST NOT create a route around this containment boundary.


## 8. Better Auth catch-all path canonicalization

The web Better Auth catch-all MUST block the built-in `/api/auth/api-key/*` route family before invoking the plugin handler. Route containment MUST normalize percent-encoded path segments across nested encoding layers and MUST reject encoded path separators, malformed escapes, or encodings that do not reach a stable representation within a bounded number of decoding passes. A single decoding pass is insufficient: double-encoded aliases MUST NOT reach the plugin's user-owned CRUD handlers. Debo's workspace-scoped plural API-key routes remain the only supported key-management surface. Regression coverage MUST include nested encodings and encoded slash/backslash separators; repository tests must be executed before claiming the boundary is verified.

## Checkpoint write-time authorization and revocation ordering

- Every checkpoint thread registration, thread metadata update, and checkpoint append MUST be authorized against the user's current canonical workspace_members row at the final mutation boundary.
- The current-membership predicate MUST be part of the same SQL statement as the final mutation, or a transaction with demonstrated row-lock/serialization semantics that orders a concurrent membership revocation against the write. A preflight membership SELECT followed by an unconditional INSERT/UPDATE is insufficient.
- The immutable (thread_id, workspace_id, user_id) binding and checkpoint state identity checks remain mandatory. A stale preflight result, workspaces.owner_id alone, or a caller-supplied durability marker MUST NOT authorize a write.
- If the configured Neon driver cannot provide the required transaction guarantee, implement the authorization and mutation as one conditional SQL statement/CTE or fail closed. Production graph construction remains unavailable until a native durable LangGraph saver and restart/concurrency/tenant-isolation tests pass.


## Worker event and run-inspection tenant boundaries

- The internal worker bearer secret authenticates a calling service only. It MUST NOT be treated as a workspace, user, or resource-owner identity.
- Event-envelope `workspaceId` and `userId` fields MUST be treated as untrusted assertions. Before any side effect, the worker MUST resolve the canonical source/connection from Neon, verify its workspace binding, and verify the actor's current active membership or an explicitly authorized server-owned service principal.
- Worker event processing MUST bind idempotency to canonical workspace, actor, task, and bounded input. A caller MUST NOT choose another tenant by changing event metadata.
- Run inspection MUST NOT retrieve a record by a globally unique or guessable idempotency key alone. The final lookup MUST include trusted tenant and actor/service authorization predicates; a caller-supplied workspace ID or shared service bearer alone is insufficient.
- Run outputs and step results are private tenant data. Cross-tenant and nonexistent run IDs SHOULD be indistinguishable. The process-local development/test executor MUST remain unavailable in production; production run inspection requires a durable tenant-bound ledger and integration tests.
- Add adversarial tests for forged event tenant/user fields, source/connection mismatch, revoked membership, guessed idempotency keys, cross-workspace run access, and output non-disclosure.
