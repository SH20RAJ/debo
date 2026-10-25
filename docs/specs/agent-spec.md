# Normative Specification: Agent Orchestration

This document is a normative specification using RFC 2119 language.

---

## 1. Agent Graph Invariants

1. **Deterministic Orchestration**: All agent reasoning flows MUST be modeled as compiled state graphs in LangGraph JS. Arbitrary, unconstrained LLM while-loops are strictly PROHIBITED.
2. **State Checkpointing**: Every node transition in an agent graph MUST be persisted to a transactional checkpointer in Neon PostgreSQL.
3. **Interrupt Semantics**: Any tool classified as Risk Tier 2 (External Mutations) or Risk Tier 3 (Destructive Operations) MUST trigger a graph `interrupt()`. The graph MUST NOT proceed until an authorized human user signs an `Approval` record.
4. **Recursion Limit**: Agent graphs MUST enforce a maximum step limit (default: 25 steps) to prevent runaway execution and token exhaustion.

---

## 2. Citation Validation Gate

- Before returning an answer to the user or caller, the agent graph MUST pass the generated text through a deterministic `validate_citations` node.
- The validation node MUST extract all inline citation tags (`[^chunkId]`).
- If a citation tag references a chunk ID that was not present in the graph's `retrievedChunks` channel, the node MUST strip the invalid reference.
- If more than 50% of asserted factual claims lack valid citations, the node MUST append an uncertainty disclaimer.

## 3. Approval Record, One-Time Consumption & Replay Safety

1. **Server-owned issuance**: Pending `Approval` records MUST be created by authenticated server code from an authorized tool proposal. Client-supplied approval IDs, token-shaped strings, or UI events MUST NOT create or prove approval.
2. **Human confirmation**: A signed approval token MUST only be issued after an authenticated user with the required workspace capability explicitly confirms the exact pending action. The signing secret MUST remain server-side.
3. **Claim before side effect**: A valid signature is necessary but not sufficient. Before invoking an external or destructive executor, the server MUST atomically claim/consume the canonical durable approval record, scoped to the workspace, approving user, agent run/thread, tool, risk tier, exact canonical parameters, and expiry. Exactly one concurrent claimant may succeed.
4. **Durable lifecycle**: The approval data model MUST distinguish a user-approved record from a record already claimed/consumed for execution. The claim state MUST survive process restarts and be enforced by a conditional database write or equivalent atomic primitive; in-memory flags are not sufficient. Schema migrations and tests MUST cover the lifecycle.
5. **Idempotent execution**: Executors MUST use the stable approval ID as an idempotency key and MUST deduplicate retries, including the case where the side effect succeeded but the caller lost the result or the graph failed before checkpointing completion.
6. **Fail closed**: If issuance, canonical-record lookup, atomic consumption, authorization, or the real executor is unavailable, the graph MUST NOT execute the action or report success. Approval consumption and execution failures MUST be surfaced without weakening tenant isolation.


