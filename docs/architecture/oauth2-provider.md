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
PKCE with `S256` (`code_challenge_method=S256`) is **mandatory** for public clients (Single-Page Apps, mobile apps) and strongly recommended for confidential server-side clients.

Verification rule:
$$\text{code\_challenge} = \text{base64url}(\text{SHA-256}(\text{code\_verifier}))$$

Plain code challenges (`code_challenge_method=plain`) are rejected in production.

### 2. Token Formats & Lifetimes
- **Authorization Code**: `debo_oac_<crypto_random_32_bytes>`. Lifetime: 10 minutes. Strictly single-use. Replay triggers revocation.
- **Access Token**: `debo_oat_<crypto_random_32_bytes>`. Lifetime: 1 hour (3600 seconds).
- **Refresh Token**: `debo_ort_<crypto_random_32_bytes>`. Lifetime: 30 days. Token rotation on refresh.
- **ID Token**: Cryptographically signed JWT (HS256 with `BETTER_AUTH_SECRET`). Contains standard OIDC claims.

All tokens and client secrets are stored hashed (`SHA-256`) in the database; raw strings are never persisted.

---

## Protocol Endpoints

### 1. Discovery
- `GET /.well-known/openid-configuration`
- `GET /.well-known/oauth-authorization-server`

### 2. Authorization Flow
- `GET /api/auth/oauth2/authorize`: Initiates login & scope check. Redirects to consent if needed, or to callback if pre-approved.
- `GET /oauth/authorize`: Interactive User Consent UI.
- `POST /api/auth/oauth2/authorize`: User consent submission.

### 3. Token Exchange & Revocation
- `POST /api/auth/oauth2/token`: Code-to-token or refresh-token exchange.
- `POST /api/auth/oauth2/revoke`: Revokes access or refresh tokens.

### 4. UserInfo & JWKS
- `GET /api/auth/oauth2/userinfo`: Returns profile JSON for the authenticated subject.
- `GET /api/auth/oauth2/jwks`: Returns JSON Web Key Set.

### 5. Developer Application Management
- `GET /api/oauth/clients`: Lists developer's registered OAuth applications.
- `POST /api/oauth/clients`: Registers a new OAuth application and generates `client_id` and one-time `client_secret`.
- `DELETE /api/oauth/clients/:id`: Deletes/revokes an OAuth application.
