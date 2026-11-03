# OAuth 2.0 & OpenID Connect Architecture Specification

## Overview

Debo provides a sovereign, standard-compliant **OAuth 2.0 Authorization Server** and **OpenID Connect (OIDC) Identity Provider**. This enables any third-party website, mobile app, desktop tool, or AI agent to offer **"Login with Debo"** to authenticate users and request granular, source-grounded permissions.

All identity data, client registrations, authorization codes, and tokens are stored in Debo's canonical database (`Neon PostgreSQL + Drizzle`) under the `@debo/db` package.

---

## Supported Specifications

- **RFC 6749**: The OAuth 2.0 Authorization Framework
- **RFC 7636**: Proof Key for Code Exchange (PKCE) by OAuth Public Clients
- **OpenID Connect Core 1.0**: ID Token format, Claims, and UserInfo
- **RFC 8414**: OAuth 2.0 Authorization Server Metadata
- **RFC 7009**: OAuth 2.0 Token Revocation
- **RFC 7519**: JSON Web Token (JWT)

---

## Domain Architecture

The OAuth provider operates across the following domains:

- **`https://auth.debo.life/`**: Primary identity origin. Serves OIDC discovery documents, authorization endpoints, token exchange, and developer documentation.
- **`https://web.debo.life/`**: Main web application origin. Hosts the interactive user consent screen (`/oauth/authorize`), login/signup flows, and developer settings (`/app/settings/developer`).

Both hostnames are routed through `apps/gateway` (Cloudflare Worker).

The gateway may render the informational auth portal locally, but OIDC discovery (`/.well-known/*`) and `/api/auth/oauth2/jwks` are authoritative service data and MUST be proxied to the configured canonical auth/web upstream. The edge MUST NOT synthesize discovery metadata or placeholder keys. If no trusted upstream is configured, these endpoints fail closed with HTTP 503.

---

## Standard Scopes

Debo supports the following scopes:

| Scope | Description | Claims / Capabilities |
|---|---|---|
| `openid` | Standard OpenID Connect flag | Returns `sub` claim and ID Token |
| `profile` | User profile information | Returns `name`, `picture`, `updated_at` |
| `email` | User email address | Returns `email`, `email_verified` |
| `offline_access` | Refresh token issuance | Issues a refresh token alongside access token |
| `memory:read` | Read access to personal memories | Scopes bearer token for memory retrieval |
| `memory:write` | Write access to personal memories | Scopes bearer token for memory ingestion |

---

## Cryptographic Security & Tokens

### 1. Proof Key for Code Exchange (PKCE)
PKCE with `S256` (`code_challenge_method=S256`) is **mandatory for every client**, including confidential server-side clients. The authorization endpoint rejects missing challenges and every method other than `S256`.

Verification rule:
$$\text{code\_challenge} = \text{base64url}(\text{SHA-256}(\text{code\_verifier}))$$

Plain code challenges (`code_challenge_method=plain`) are rejected in production.

### 2. Token Formats & Lifetimes
- **Authorization Code**: `debo_oac_<crypto_random_32_bytes>`. Lifetime: 10 minutes. Strictly single-use. Replay triggers revocation.
- **Access Token**: `debo_oat_<crypto_random_32_bytes>`. Lifetime: 1 hour (3600 seconds).
- **Refresh Token**: `debo_ort_<crypto_random_32_bytes>`. Lifetime: 30 days. Token rotation on refresh.
- **ID Token**: RS256-signed JWT using `OAUTH_SIGNING_PRIVATE_KEY_PEM`; the matching public RSA JWK is published through `OAUTH_SIGNING_PUBLIC_JWK`. The issuer is a configured canonical HTTPS origin (`OAUTH_ISSUER_URL`, default `https://auth.debo.life`), never derived from forwarded request headers.

Authorization codes, access tokens, refresh tokens, and client secrets are stored as SHA-256 hashes only; raw values are returned to the caller once and never persisted. Code consumption and refresh-token rotation use conditional database updates so only one concurrent request can win. Refresh tokens have their own 30-day expiry, independent of the one-hour access-token expiry.

---

## Signing-Key and Issuer Configuration

The OAuth/OIDC endpoints fail closed when the RS256 key pair or public JWKS configuration is absent or mismatched. Configure `OAUTH_SIGNING_PRIVATE_KEY_PEM` with a PKCS#8 RSA private-key PEM and `OAUTH_SIGNING_PUBLIC_JWK` with the matching **public-only** JWK (`kty`, `kid`, `n`, `e`; no private fields). Set `OAUTH_ISSUER_URL` only to the canonical HTTPS origin. The token endpoint validates the private/public pair before consuming an authorization code. The JWKS endpoint never exposes private key material.

## Protocol Endpoints

### 1. Discovery
- `GET /.well-known/openid-configuration`
- `GET /.well-known/oauth-authorization-server`

### 2. Authorization Flow
- `GET /api/auth/oauth2/authorize`: Initiates login & scope check. Redirects to consent if needed, or to callback if pre-approved.
- `GET /oauth/authorize`: Interactive User Consent UI.
- `POST /api/auth/oauth2/authorize`: User consent submission. This browser-session mutation MUST enforce a same-origin `Origin`, or a same-origin `Referer` only when `Origin` is absent, before session resolution or body parsing; PKCE and OAuth `state` remain mandatory independent protections. This route-specific check does not blanket-wrap the token, revocation, or discovery protocol endpoints.

#### Consent-screen application identity

The interactive consent screen MUST identify the actual registered OAuth client and the exact resource context being authorized. It MUST render the canonical `oauth_clients` name and description returned by a server-side lookup bound to the validated `client_id`; it MUST NOT synthesize an application name from the client ID or trust display metadata supplied only by query parameters. The screen MUST show the exact validated redirect URI host/origin and the active workspace name, in addition to the requested scopes. A registered `website_url` is developer-supplied metadata and MUST be labelled unverified unless domain ownership has been independently proven. Missing, mismatched, or unavailable client/redirect/workspace metadata MUST prevent consent-code issuance. The consent UI MUST NOT expose client secrets or `secret_hash`; unverified remote logos MUST NOT be loaded as trusted identity signals.


### 3. Token Exchange & Revocation
- `POST /api/auth/oauth2/token`: Code-to-token or refresh-token exchange.
- `POST /api/auth/oauth2/revoke`: Revokes access or refresh tokens.

### 4. UserInfo & JWKS
- `GET /api/auth/oauth2/userinfo`: Returns profile JSON for the authenticated subject.
- `GET /api/auth/oauth2/jwks`: Returns JSON Web Key Set.

### 5. Developer Application Management
- `GET /api/oauth/clients`: Requires member-or-higher access. Workspace owners/admins may audit all registered applications; ordinary members see only applications whose canonical `owner_user_id` matches their authenticated user ID. Viewers/guests are denied. Owner filtering MUST happen in the database query, not only in response mapping.
- `POST /api/oauth/clients`: Registers an OAuth application for the authenticated developer in the active workspace and generates `client_id` plus a one-time `client_secret`. The insert MUST lock the canonical workspace and revalidate the current owner/admin/member row in the same statement so concurrent membership revocation serializes against registration.
- `DELETE /api/oauth/clients?clientId=...`: Deletes/revokes an OAuth application and requires admin-or-higher access. The delete MUST pass the canonical actor ID, lock the workspace/current admin membership, and enforce that predicate in the same statement; if no authorized row is removed, the route MUST fail closed rather than report success.


## UserInfo and authentication-time claim semantics

The UserInfo endpoint returns `email` and `email_verified` only with `email`, and `name`, `picture`, and `updated_at` only with `profile`. The `sub` and Debo `workspace_id` identity claims remain part of the documented identity response. ID tokens do not include `auth_time` until the authorization flow has a canonical authentication timestamp; token issuance time is not an acceptable substitute.

## Revocation authorization boundary

The RFC 7009 endpoint authenticates confidential clients with their registered secret and accepts `client_id` alone for public clients. It rejects mixed authentication methods and binds every revocation update to the authenticated client's canonical ID. Unknown or other-client tokens return the same HTTP 200 response; invalid client authentication returns HTTP 401 without changing token state. The endpoint accepts only the exact `application/x-www-form-urlencoded` or `application/json` media type (optional parameters are allowed) and enforces a 16 KiB actual streamed-byte ceiling before buffering or parsing. Missing, malformed, unsafe, or underreported `Content-Length` values cannot bypass the stream limit; oversized requests return HTTP 413. All responses, including errors, use `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`.


## Consent revocation and token invalidation

A user's consent is canonical per `(user_id, client_id, workspace_id)`. The browser-session-only `DELETE /api/oauth/consents?clientId=...` endpoint revokes active access and refresh token rows and deletes the matching consent record in one parameterized PostgreSQL statement. This single-statement boundary is required because the configured Neon HTTP driver does not provide interactive transactions; separate update/delete statements are prohibited. PostgreSQL therefore commits or rolls back both effects together on statement failure. Every mutation is scoped to the exact user/client/workspace tuple. The tuple is unique and consent grants use an atomic upsert. Each token row is bound to the exact consent record ID that authorized it through a nullable foreign key with `ON DELETE SET NULL`. Consent revocation invalidates and detaches existing token rows; token issuance, refresh rotation and access-token verification require a non-null token `consent_id` matching the current consent row ID and every embedded scope. Re-granting the same scopes creates a new consent record and MUST NOT revive tokens from an earlier consent generation. Legacy token rows are backfilled only when a matching consent exists; orphaned rows are revoked.

## Consent-generation binding for authorization codes and refresh rotation

Authorization codes MUST persist the exact consent row ID that authorized the request. GET authorization captures the current consent ID; POST consent uses the ID returned by the grant operation. Revoking that consent invalidates all unredeemed codes from the generation. Code redemption and token issuance retain the same ID; they MUST NOT substitute a newer consent row after revoke/regrant.

Refresh rotation MUST carry the original token row's consent ID through the entire operation. Conditional consumption of the old refresh token and insertion of its replacement MUST share one Neon-compatible SQL statement/CTE, with the replacement bound to that same consent ID. A revoke/regrant interleaving after preflight or consumption MUST NOT mint a replacement under the newer generation. Statement failure MUST leave no partial rotation.
