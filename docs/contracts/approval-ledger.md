# Approval Ledger Contract

**Contract version:** v1  
**Canonical owner:** Neon PostgreSQL through `@debo/db`  
**Status:** database lifecycle primitives implemented; not wired to graph, routes, or action execution.

## Canonical approval row

`tool_approvals` is the canonical approval record. A usable record MUST bind all of:

- server-generated `app_*` ID and canonical `workspace_id`;
- `requested_by`, a server-derived canonical `agent_run_id` bound to the same workspace/user/thread, registered `tool_name` and server-owned `risk_tier`; the current free-text run ID is not sufficient evidence of canonical run ownership;
- exact action arguments plus the SHA-256 hash of their bounded canonical JSON representation;
- a unique server-generated idempotency key;
- server-generated expiry no more than 15 minutes after record creation;
- lifecycle status, approver identity/time, consumption time and update time.

Approval parameter canonicalization inherits the existing utility bounds: at most 256 KiB of aggregate UTF-8 JSON, 20,000 nodes and nesting depth 32. Read-only actions MUST NOT receive approval records or approval tokens. The persisted argument snapshot MUST be parsed from the descriptor-aware canonical JSON string; implementations MUST NOT re-serialize the caller-owned object with `JSON.stringify` after validation, because inherited serialization hooks must not execute.

Public actor contexts and issue/resolve/consume request envelopes MUST also be validated and snapshotted through own data-property descriptors before field access. Proxy objects, accessor-backed fields, symbol properties and unexpected fields MUST be rejected without invoking getters or Proxy traps and before any database statement. Top-level parameter records MUST be rejected if proxied before prototype inspection.

## Lifecycle

Allowed lifecycle states are `pending`, `approved`, `rejected`, `expired` and `consumed`.

- `pending` may transition to `approved`, `rejected` or `expired`.
- `approved` may transition to `consumed` or `expired`.
- `rejected`, `expired` and `consumed` are terminal.
- An `approved` row requires approver identity/time. A `consumed` row requires approver identity/time and a consumption time strictly before expiry.
- Pending/approved/consumed rows require every canonical binding and a unique idempotency key.
- The database schema constrains risk tiers, hash shape, idempotency-key length and a maximum 15-minute expiry window.

The event log `tool_approval_events` is tenant-bound to the exact approval row and limits metadata to 16 KiB. Event metadata MUST NOT include raw arguments, credentials, access tokens or signed approval tokens. The service appends each lifecycle event in the same SQL statement as its corresponding row transition. Migration `0003_tool_approval_events_append_only` installs triggers that reject ordinary direct UPDATE, DELETE and TRUNCATE operations. Nested foreign-key cascade deletes remain permitted for explicit tenant/approval erasure. This is not protection against a privileged database owner or superuser that can alter or disable triggers; least-privilege database-role separation remains open.

## Service guarantees and boundaries

`ApprovalLedgerService` in `@debo/agent` provides server-only issuance, resolution, lazy expiry and atomic consumption primitives:

- Risk tier and minimum roles come only from an injected server-owned tool policy registry; no client payload may supply risk, roles, IDs, expiry, idempotency keys or event metadata.
- **Current implementation limitations:** `ApprovalToolPolicy.idempotentExecutorRegistered: true` is a declarative boolean checked by the constructor, not proof that a real executor exists or is idempotent. The service receives no executor registry or handler. The separate `ActionExecutor` has independent handler/risk maps and intentionally rejects every non-read tier. This flag MUST NOT enable a production policy. The SQL `membershipPredicate()` now requires exactly one `workspace_members` row for the canonical `(workspace_id,user_id)` pair and checks the required role against that row in the same SQL statement as issue, resolve, consume, and expiry transitions. `workspaces.owner_id` alone no longer bypasses a missing or ambiguous membership; workspace owners must also have exactly one `role='owner'` membership row (the workspace creation service inserts that row). The database's unique `(workspace_id,user_id)` constraint is still absent, so a concurrent duplicate insert can race a statement-snapshot check. Reconcile existing duplicates and add the database uniqueness constraint before enabling any policy. The separate `ActionExecutor` still rejects every non-read tier, and no real executor is wired.
- Before any policy is enabled, bind the policy to an actual server-owned executor registry entry containing the strict input schema, risk/role/connection policy, handler and durable idempotency/reconciliation contract. Prove retry, restart and ambiguous-provider outcomes with integration tests; idempotency cannot be inferred from a function's presence.
- `IssueApprovalInput.agentRunId` is currently only syntax-validated and persisted as free text; the schema has no FK to a canonical durable run record. The current graph state has a thread ID but no canonical agent-run record. Derive run identity from trusted server-side graph/workflow context and prove workspace/user/thread binding; never accept it from a client.
- `ApprovalLedgerService` remains persistence-only. After atomic consumption, orchestration must dispatch only the stored canonical arguments with the stable idempotency key and persist execution-start, success, failure and ambiguous-result reconciliation records.
- Every state transition, including lazy expiry, includes a canonical workspace scope and the current role/membership predicate in the SQL statement. Lazy expiry reuses the role required by the initiating resolve or consume operation.
- Issuance and its `issued` event are one statement. Approval/rejection and its event are one conditional UPDATE + INSERT statement. Consumption and its `consumed` event are one conditional UPDATE + INSERT statement.
- Consumption matches the persisted approval ID, workspace, requesting user, registered tool, server-owned risk tier, canonical parameter hash, approved status and unexpired lifetime. It returns the stored arguments only after re-hashing them; inconsistent stored arguments fail closed after consumption and MUST NOT be executed.
- The repository uses the Neon HTTP driver. It deliberately avoids interactive transactions; each state transition and event append must remain a single SQL statement.
- The service returns no signed token and never dispatches a tool. It is not yet wired into the graph, an authenticated approval endpoint, or a real write executor. No production tool policy is enabled. The boolean executor flag is not an implementation substitute; all external/destructive writes remain disabled.

## Compatibility and fail-closed behavior

Migration `0002_tool_approval_ledger` moves legacy pending/approved records without canonical bindings to `expired` and records an expiry event. They MUST NOT be reactivated or used to authorize an action.

The migrations have not been applied to a live Neon database, and the new service and cascade-trigger behavior have not been exercised against PostgreSQL. A valid HMAC envelope remains insufficient authorization. External/destructive writes MUST remain disabled until route authorization, server-owned policy registration, atomic consumption, real idempotent execution and failure reconciliation are wired and verified end to end.
