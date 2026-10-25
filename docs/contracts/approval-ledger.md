# Approval Ledger Contract

**Contract version:** v1  
**Canonical owner:** Neon PostgreSQL through `@debo/db`  
**Status:** schema foundation only; issuance, approval resolution, atomic consumption and execution are not wired.

## Canonical approval row

`tool_approvals` is the canonical approval record. A usable record MUST bind all of:

- server-generated `app_*` ID and canonical `workspace_id`;
- `requested_by`, `agent_run_id`, registered `tool_name` and server-owned `risk_tier`;
- exact action arguments plus the SHA-256 hash of their bounded canonical JSON representation;
- a unique server-generated idempotency key;
- server-generated expiry no more than 15 minutes after record creation;
- lifecycle status, approver identity/time, consumption time and update time.

Approval parameter canonicalization inherits the existing utility bounds: at most 256 KiB of aggregate UTF-8 JSON, 20,000 nodes and nesting depth 32. Read-only actions MUST NOT receive approval tokens.

## Lifecycle

Allowed lifecycle states are `pending`, `approved`, `rejected`, `expired` and `consumed`.

- `pending` may transition to `approved`, `rejected` or `expired`.
- `approved` may transition to `consumed` or `expired`.
- `rejected`, `expired` and `consumed` are terminal.
- An `approved` row requires approver identity/time. A `consumed` row requires approver identity/time and a consumption time strictly before expiry.
- Pending/approved/consumed rows require every canonical binding and a unique idempotency key.
- The database schema constrains risk tiers, hash shape, idempotency-key length and a maximum 15-minute expiry window.

The event log `tool_approval_events` is tenant-bound to the exact approval row and limits metadata to 16 KiB. Event metadata MUST NOT include raw arguments, credentials, access tokens or signed approval tokens. Application code must append events rather than rewrite history. Database-enforced immutability is not yet implemented.

## Compatibility and fail-closed behavior

Migration `0002_tool_approval_ledger` moves legacy pending/approved records without canonical bindings to `expired` and records an expiry event. They MUST NOT be reactivated or used to authorize an action.

The migration and Drizzle snapshot are repository artifacts only; they have **not** been applied to a live Neon database. No approval issuer, resolve endpoint, atomic consume service, idempotent action executor or reconciliation path is enabled by this schema change. A valid HMAC envelope remains insufficient authorization. External/destructive writes MUST remain disabled until the full lifecycle is implemented and verified end to end.
