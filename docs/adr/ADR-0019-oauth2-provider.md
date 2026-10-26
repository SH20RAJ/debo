# ADR-0019: Login with Debo — OAuth 2.0 and OpenID Connect Identity Provider

## Status
Accepted

## Context
Debo acts as a private, source-grounded personal AI memory and context operating system. Third-party developers, developer tools (e.g. IDE plugins, CLI tools, external agent frameworks, personal productivity applications), and partner websites need a sovereign, standards-compliant mechanism to:
1. Authenticate users via **"Login with Debo"**.
2. Retrieve verified user identity claims (`sub`, `email`, `name`, `workspace_id`).
3. Request explicit, user-consented access to Debo resources (such as memory read/write) without requesting long-lived raw API keys or passwords.

To achieve this while upholding `AGENTS.md` principles:
- **Canonical Neon / Drizzle Sovereignty**: All OAuth clients, authorization codes, consent records, and access tokens must reside in Debo's own PostgreSQL database (`@debo/db`), preserving tenant isolation by `workspace_id`.
- **Zero Lock-in / Non-LLM Authority**: Authorization decisions and cryptographic operations must be deterministic, transparent, and standards-compliant (RFC 6749, RFC 7636 PKCE, OpenID Connect Core 1.0, RFC 8414, RFC 7009). Models never grant permissions.
- **High Security Standards**: Plaintext client secrets and tokens must never be persisted. Mandatory PKCE (`S256`) for every client, including confidential clients. Strict redirect URI validation (no open wildcards). Single-use authorization codes with 10-minute maximum lifetime.
- **Unified Domain Edge**: `https://auth.debo.life/` provides the edge entry point and identity discovery surface alongside `web.debo.life`.

## Decision
1. **Implement RFC 6749 & RFC 7636 Engine in `@debo/auth`**:
   - Provide an in-house, zero-external-network-dependency OAuth 2.0 & OIDC engine in `@debo/auth` built on standard Web Crypto API.
   - Support Authorization Code Grant with mandatory PKCE (`S256`) for public clients and confidential clients.
   - Support standard OpenID Connect scopes (`openid`, `profile`, `email`, `offline_access`) and Debo resource scopes (`memory:read`, `memory:write`).
   - Issue externally verifiable RS256 OIDC `id_token` JWTs from a configured private key, publish only the matching public RSA JWK, and issue opaque bearer access tokens (`debo_oat_...`) whose raw values are never stored.
2. **Canonical Relational Schemas in `@debo/db`**:
   - `oauth_clients`: Registered applications with SHA-256 hashed client secrets, allowed redirect URIs, and allowed scopes, strictly bound to `workspace_id` and `owner_user_id`.
   - `oauth_authorization_codes`: SHA-256 code hashes with PKCE `code_challenge`, OIDC `nonce`, atomic single-use consumption, and a 10-minute expiry.
   - `oauth_consents`: Persistent user grants mapping `client_id` + `user_id` + `workspace_id` to granted scopes.
   - `oauth_tokens`: SHA-256 hashes only for access/refresh tokens, atomic refresh rotation, one-hour access expiry, and a separate 30-day refresh expiry.
3. **Endpoints & Discovery in `apps/web`**:
   - `GET/POST /api/auth/oauth2/authorize`: Authorization endpoint enforcing active user session and consent verification.
   - `GET /oauth/authorize`: Interactive, accessible consent screen presenting app metadata, active workspace, and requested scopes with explicit Approve/Deny controls.
   - `POST /api/auth/oauth2/token`: Token exchange endpoint validating code, verifier, secret, and issuing access + ID tokens.
   - `GET /api/auth/oauth2/userinfo`: OpenID Connect UserInfo endpoint returning verified identity claims.
   - `POST /api/auth/oauth2/revoke`: RFC 7009 token revocation.
   - `GET /.well-known/openid-configuration` & `GET /.well-known/oauth-authorization-server`: RFC 8414 standard metadata discovery.
   - `GET /api/auth/oauth2/jwks`: JWKS key discovery.
   - `GET/POST /api/oauth/clients`: Developer API for registering and managing OAuth applications.
   - `/app/settings/developer`: Developer portal UI for managing OAuth apps.
4. **Edge Gateway Configuration in `apps/gateway`**:
   - Add `auth.debo.life` to custom domains in `apps/gateway/wrangler.jsonc`.
   - Route `auth.debo.life` traffic to `DEBO_AUTH_APP_ORIGIN || DEBO_WEB_APP_ORIGIN` or render the identity portal.
5. **Deterministic Middleware Integration**:
   - Extend `DeboAuthMiddleware` to recognize `debo_oat_...` access tokens and resolve `TenantContext` directly against `oauth_tokens` and workspace membership.

## Consequences
- **Positive**:
  - Any external application or website can offer "Login with Debo" with standard OAuth 2.0 / OIDC client libraries.
  - Users maintain granular control over which third-party apps can access their identity and memory context.
  - Complete multi-tenant isolation, cryptographically unforgeable tokens, zero third-party auth vendor lock-in.
  - Edge routing at `auth.debo.life` provides an authoritative identity origin.
- **Negative**:
  - Requires maintaining token lifecycle, revocation logic, and consent states in PostgreSQL.

## Evidence
- Automated test suites:
  - Database schema tests: `packages/db/tests/oauth-schema.test.ts`.
  - OAuth engine unit tests: `packages/auth/tests/oauth-provider.test.ts`.
  - Web OAuth integration tests: `apps/web/tests/oauth2-provider.test.ts`.
  - Gateway routing tests: `apps/gateway/tests/routing.test.ts`.

## Implementation addendum — least-privilege resource scopes (2026-10-25)

OAuth access tokens are capabilities, not general-purpose sessions. The shared authentication middleware MUST apply an explicit normalized path + HTTP method policy before returning a tenant context for an OAuth bearer token. The current allowlist is limited to retrieval (`POST /api/chat`, `GET/HEAD /api/journal[/:id]`) with `memory:read`, and journal mutations (`POST /api/journal`, `PUT/PATCH/DELETE /api/journal/:id`) with `memory:write`. Unclassified routes fail closed. Route-level additional scope requirements are cumulative, never a bypass for the route policy.


## Implementation addendum — client-bound RFC 7009 revocation

- The revocation endpoint MUST authenticate confidential clients with the registered client secret. Public clients may identify with `client_id` only; they MUST NOT use Basic authentication or submit a client secret.
- A request MUST NOT combine HTTP Basic client authentication with body `client_id`/`client_secret` credentials.
- Revocation writes MUST include the authenticated client's canonical ID and MUST NOT revoke a token issued to a different client.
- For a valid client, unknown, expired, already-revoked, malformed, and foreign-client token values MUST receive the same HTTP 200 response to avoid token-existence disclosure. Invalid client authentication MUST fail with HTTP 401 and no revocation side effect.


## Implementation addendum — interactive OAuth consent boundary (2026-10-26)

The authorization endpoint now accepts only a verified browser session cookie for authorization-code issuance and consent mutation. API-key and OAuth bearer credentials are rejected even if supplied alongside a cookie. Recognized duplicate authorization query parameters fail closed. Consent requests require JSON and are limited to 16 KiB of actual streamed bytes. Authorization-code redirects and consent responses are marked no-store/nosniff. These are source-level safeguards; runtime and build gates remain required before production readiness can be claimed.
