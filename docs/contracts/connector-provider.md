# Connector Provider Contract Specification

This document defines the interface between `@debo/connectors` and external action platforms (Composio / Nango).

---

## 1. Action Connector Interface

```typescript
export interface ActionConnector {
  slug: string; // e.g. 'google-calendar', 'github'
  displayName: string;
  category: 'productivity' | 'communication' | 'developer' | 'crm';

  /**
   * Discovers available action tools for an authorized connection.
   */
  listTools(connectionId: string): Promise<ConnectorToolDefinition[]>;

  /**
   * Executes a specific tool action through the connector.
   */
  executeAction(params: ExecuteActionParams): Promise<ExecuteActionResult>;
}

export interface ConnectorToolDefinition {
  name: string;
  description: string;
  riskTier: 0 | 1 | 2 | 3;
  inputSchema: Record<string, unknown>; // JSON Schema
}

export interface ExecuteActionParams {
  workspaceId: string;
  userId: string;
  connectionId: string;
  toolName: string;
  parameters: Record<string, unknown>;
  approvalId?: string; // Mandatory if riskTier >= 2
}

export interface ExecuteActionResult {
  success: boolean;
  data?: Record<string, unknown>;
  errorMessage?: string;
  rawResponseStatus?: number;
}
```


## 2. Canonical connection identity and authorization

- `connectionId` is Debo's internal identifier. Before every provider operation, the server MUST resolve it to a canonical connection record using the exact authenticated `workspaceId` and `userId`, verify current membership/role, and require status `CONNECTED`.
- Workspace membership alone MUST NOT authorize access to another user's connection in the same workspace. Connection ownership is the exact `(workspaceId,userId)` pair unless an explicit, separately reviewed delegation policy exists.
- `externalAccountId` is the opaque provider-owned account/connection identifier. It MUST be loaded from the canonical record by the server and MUST NOT be accepted from request parameters. Provider requests MUST use this provider identifier (for example Composio's `connectedAccountId`), never Debo's internal `connectionId`.
- Provider adapters MUST NOT relabel or infer a missing external account identifier. Missing, mismatched, revoked, expired or non-canonical connection records MUST fail closed before network dispatch.
- A process-local `Map` is not canonical connection storage and MUST NOT be used by production paths. Production requires durable Neon persistence, restart/multi-instance tests, revocation state and same-workspace cross-user adversarial tests.

## 3. Provider transport, tenant binding, and failure semantics

- A provider adapter MUST NOT fabricate records, return an empty success after malformed provider JSON, or report an external action as successful when credentials are missing. Missing configuration MUST fail closed before network dispatch.
- Provider requests MUST use HTTPS, have a 15-second timeout, and bound successful JSON responses to 2 MiB using actual streamed-byte counting. `Content-Length` is an early rejection hint only. Invalid UTF-8, malformed JSON, non-JSON responses, missing response bodies, oversized responses, and invalid record shapes MUST fail closed.
- Provider error bodies MUST NOT be copied into returned errors or logs. Return a sanitized operation error and, where useful, the HTTP status only.
- If a sync record includes `workspaceId` or `workspace_id`, it MUST match the canonical `TenantContext.workspaceId`; a mismatch MUST fail the entire sync result. An adapter MUST NOT silently relabel a foreign workspace marker as the current tenant.
- A non-empty `approvalId` is not proof of authorization. All non-read external actions (risk tiers 1–3) MUST remain disabled until a server-owned approval record is atomically consumed and a real idempotent executor is wired to the action. The connector MUST NOT dispatch merely because a caller supplied an approval-shaped string.
