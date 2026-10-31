# Connector Credential Handling & Ownership Rule

Storing raw third-party OAuth access tokens or refresh tokens directly in arbitrary application tables is a severe security vulnerability. This document establishes Debo's non-negotiable credential management standards.

---

## 1. The Connector Ownership Rule

> **Debo product tables MUST NEVER store raw, unencrypted third-party OAuth tokens, client secrets, or refresh tokens.**
> Third-party credentials must be owned and managed by dedicated integration secret vaults (Composio / Nango) or encrypted via envelope encryption in dedicated, isolated credential stores.

---

## 2. Invariants & Storage Schema

**Target schema (not currently implemented):** a future canonical Neon `connections` table MUST store only non-sensitive operational metadata:

```typescript
export interface ConnectionRecord {
  id: string; // con_<ulid>
  workspaceId: string;
  userId: string;
  connectorSlug: string; // e.g. 'google-calendar', 'github'
  externalAccountId: string; // Opaque ID in Composio/Nango
  status: 'CONNECTED' | 'EXPIRED' | 'REVOKED' | 'ERROR';
  scopesGranted: string[];
  lastSyncedAt?: Date;
  expiresAt?: Date;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### Current implementation status (source commit `e9f3826ae5899f883d95478e64f077fef10567ec`; tests not executed)

The interface above remains a target schema, not an existing Neon table: `packages/db/src/schema/index.ts` exports no canonical connections table, and `ConnectorRegistry` still stores records in a process-local `Map`. Commit `5f799e3` added per-user ownership checks, Crockford ULIDs and provider-account forwarding. The follow-up source commit `e9f3826ae5899f883d95478e64f077fef10567ec` closes two remaining package-boundary defects: the registry stores/returns detached record snapshots (including a copied scopes array) and compares the authenticated user ID exactly; Composio requires the canonical provider-owned `externalAccountId` and never falls back to Debo's internal connection ID. Empty/whitespace provider identifiers are rejected. Regression tests were authored but have not been executed because Bun and a local checkout are unavailable.

These changes improve the in-process adapter boundary only. They do not provide durable connection records, restart/multi-instance consistency, canonical revocation, Nango sync persistence, or end-to-end provider verification. Do not enable production connector access until Neon schema/persistence, current membership checks, durable revocation semantics, provider sync and adversarial integration tests are implemented and verified.

---

## 3. Operational Lifecycles

### 1. Token Refresh
- Managed automatically by Composio / Nango background workers before token expiry.
- If a refresh token becomes invalid (e.g. user changes password or revokes access in Google account settings), the integration status transitions to `EXPIRED`.
- Debo detects the status transition and displays a re-authentication prompt in the Web UI.

### 2. Immediate Revocation
- When a user clicks "Disconnect" in Debo Settings:
  1. Debo issues a revocation API call to Composio/Nango to revoke the token with the upstream provider (e.g. Google/Slack).
  2. The `Connection` record is marked `REVOKED`.
  3. The external account link is deleted from the vault.
  4. An audit event is logged in `AuditLog`.

### 3. Isolation by Tenant
- Every connection MUST be strictly bound to `(workspaceId, userId)`. Workspace membership alone MUST NOT authorize another member's connection: a different user in the same workspace is denied unless a separate, explicit delegation policy is accepted and enforced. The current registry does not yet satisfy this rule.
