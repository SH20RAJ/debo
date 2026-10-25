# Agent Permissions & Deterministic Authorization

The Large Language Model is an untrusted reasoning engine and never the authority for permissions. All identity, tenant, role, risk classification and execution decisions must be deterministic server-side code.

## 1. Action risk tiers

| Risk tier | Examples | Intended policy |
|---|---|---|
| Read-only | `search_memory`, `get_source`, `get_timeline` | Read only within the canonical tenant context. No approval token. |
| Workspace write | `save_memory`, `create_task` | Registered handler, schema validation and workspace permission check. |
| External write | `send_email`, `create_calendar_event`, `post_slack_message` | Human approval required before any provider side effect. |
| Destructive | `delete_source`, `purge_memory_graph`, `revoke_connection` | Elevated re-authentication and explicit human approval before any side effect. |

These are target policies, not a claim that every handler is implemented.

## 2. Required enforcement sequence

1. Resolve user and workspace from verified server-side authentication and current canonical membership. Caller-provided IDs and model output are proposals, not identity.
2. Resolve the requested tool through a server-owned registry and derive its risk tier. Never trust a client/model supplied risk tier.
3. Validate exact parameters against the registered tool schema and compute a bounded canonical parameter hash.
4. Persist a server-owned pending approval before issuing a token or displaying an approval request.
5. Bind approval to approval ID, workspace, requesting user, registered tool, risk tier, exact parameter hash and expiry.
6. On human resolution, re-check current membership and permission; persist approve/reject state and an audit event.
7. Before any external side effect, atomically consume an unexpired approved record under all expected bindings and append the execution-start event in the same database statement/transaction.
8. Execute only a registered idempotent handler. Reconcile ambiguous provider outcomes before retrying; never assume a timeout means the side effect did not happen.
9. Append result/failure/reconciliation events without storing raw secrets or action payloads.

## 3. Current implementation boundary — 2026-10-26

- `packages/agent/src/safety/approval.ts` verifies a bounded HMAC envelope only; it does not persist, approve, or consume a record.
- `DeboAgentGraph.resumeWithApproval` remains fail-closed.
- The repository schema/migration defines canonical approval lifecycle fields and a tenant-bound event table, but the migration has not been applied to Neon and no lifecycle service/route is wired.
- Unregistered UI actions return an unavailable response; no generic acknowledgement can authorize a side effect.
- The approval event table is append-only by application contract only; database-level mutation prevention and production retention policy remain open.
- External/destructive writes remain disabled. Readiness is NOT VERIFIED until the lifecycle, executor, idempotency/reconciliation and adversarial runtime tests pass.
