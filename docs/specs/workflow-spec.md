# Normative Specification: Durable Workflows

This document is a normative specification using RFC 2119 language.

---

## 1. Durable Execution Requirements

1. **Workflow Framework**: All asynchronous, long-running, or retryable background operations MUST be implemented as durable tasks in Trigger.dev 4.x.
2. **Idempotency**: All workflow tasks MUST accept an `idempotencyKey` and enforce idempotent step execution to ensure safe retries.
3. **Step Atomicity**: Workflows MUST be structured into discrete steps. Heavy external operations (e.g. Docling parsing, vector embedding, database bulk upsert) MUST execute as separate steps to prevent duplicate work during recovery.
4. **Failure Compensation**: If a non-retryable error occurs mid-workflow, the workflow MUST execute compensation logic to clean up partially written storage objects or database records.

---

## 2. Event Sourcing Invariants

- Workflow triggers MUST conform to the `DeboEvent` envelope schema defined in `docs/workflows/event-model.md`.
- Workflow events MUST be logged in the database or Trigger.dev run ledger with correlation tracking (`workflowRunId`, `traceId`).

## 3. Provider Boundary

Debo workflow contracts MUST remain provider-neutral at the domain level. Trigger.dev-specific APIs belong in the workflow adapter/implementation layer so a future migration does not require rewriting business entities or event schemas.

## 4. Idempotency binding and executor boundaries

- A workflow idempotency key MUST be bound to the canonical workspace, optional canonical user, registered task ID, and a hash of canonical, bounded JSON-compatible input.
- Workflow input canonicalization MUST reject Proxy objects and arrays before reflection, both at the top level and recursively. Rejection MUST NOT execute Proxy traps, getters, custom iterators, or toJSON hooks while validating, cloning, or fingerprinting input.
- Reuse of a key with a different workspace, user, task, or input MUST fail before returning cached output or executing side effects. Object key ordering alone MUST NOT change the input fingerprint.
- A matching completed run MAY return its cached result. A terminal failed or compensated in-memory run MUST NOT be silently replayed with stale process-local step results; a new execution requires a new key or an explicitly designed durable replay policy.
- The exported in-memory `TaskExecutor` is a development/test adapter only. It MUST fail closed in production and MUST NOT be described as durable or exactly-once execution. Production workflows require Trigger.dev 4.x and separately verified idempotent side-effect steps.
- The in-memory `WorkflowScheduler` is also a development/test adapter only. All schedule reads, mutations, executions, and Trigger.dev-sync attempts MUST fail closed outside explicit `development` or `test` environments until durable schedule persistence and a real Trigger.dev scheduling adapter are implemented and verified.
- Schedule payloads MUST be strict bounded JSON records, cloned on ingress and before every outward return or execution dispatch. Caller mutation of the original payload, a returned schedule, a listed schedule, or an executor's payload MUST NOT mutate canonical scheduler state. Accessors, prototype-sensitive keys, cycles, non-JSON values, and over-budget payloads MUST be rejected before payload fields are inspected.
- The current Trigger.dev wrapper's `runStep` cache is process-local. It does not itself prove durable step-level idempotency across task retries/restarts; this remains a production blocker until verified against the deployed Trigger.dev runtime.
