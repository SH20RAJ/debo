# Debo Agent Harness Architecture Specification

**Document Version:** 1.0.0  
**Status:** Canonical Target Architecture (Post-Phase-16 Hardened)  
**Primary Engine:** LangGraph JS (`@langchain/langgraph` manifest range `^1.4.19`; lockfile resolves `1.4.19`)  
**Durable Workflows:** Trigger.dev 4.x (`@trigger.dev/sdk`)  
**Design Reference:** CowAgent Pattern Adaptation (see [docs/research/cowagent.md](../research/cowagent.md))  

---

## 1. Core Architectural Principle: Deterministic Control

Debo's Agent Harness enforces an absolute separation between **probabilistic reasoning** and **deterministic authority**:

> [!IMPORTANT]
> **The Non-LLM Authority Invariant**:
> The Large Language Model is an untrusted reasoning engine. It proposes task plans, summarizes recalled memories, and suggests tool parameters. It **never** decides permissions, bypasses tenant boundaries, or executes unapproved side effects. All security decisions, database queries, and tool authorizations are executed by deterministic TypeScript code in `@debo/permissions` and `@debo/auth`.

---

## 2. LangGraph State Machine Architecture

Debo's conversational reasoning is implemented as a cyclic state machine using **LangGraph JS** (`packages/agent/src/graph.ts`).

```
                ┌──────────────┐
                │    START     │
                └──────┬───────┘
                       │
                       ▼
                 [ planNode ] ◄──────────────────┐
                       │                         │ (Sub-goal retry)
                       ▼                         │
               [ retrieveNode ]                  │
                       │                         │
                       ▼                         │
                [ reasonNode ] ──────────────────┤
                       │                         │
            ┌──────────┴──────────┐              │
            ▼                     ▼              │
    (Requires Tool?)       (Final Answer?)       │
      YES   │                     │              │
            ▼                     │ NO           │
      [ actionNode ] ─────────────┘              │
            │                                    │
            ▼                                    │
     [ validateNode ] ───────────────────────────┘
            │
            ▼
     [ respondNode ]
            │
            ▼
        ┌───────┐
        │  END  │
        └───────┘
```

### 2.1 Typed State Definition (`AgentState`)
The agent's state is strictly typed and checkpointed across turns:

```typescript
export interface AgentState {
  // Session & Identity Context (Deterministic Server Origin)
  workspaceId: string;
  userId: string;
  userRole: "owner" | "admin" | "member" | "viewer";
  
  // Execution Budgets & Limits
  stepCount: number;
  maxSteps: number; // Default: 8
  tokenBudget: number; // Default: 16,000
  elapsedTimeMs: number;
  
  // Conversational Messages
  messages: Array<BaseMessage>;
  
  // Active Reasoning & Planning State
  currentPlan: Array<{ id: string; goal: string; status: "pending" | "done" | "failed" }>;
  currentStepId: string | null;
  
  // Recalled Evidence & Citations
  recalledMemories: Array<MemoryRecord>;
  verifiedCitations: Array<CitationRecord>;
  
  // Tool Execution State
  pendingToolCall: ToolCall | null;
  approvalRequired: boolean;
  approvalToken: string | null;
  toolResults: Array<{ toolName: string; output: unknown }>;
}
```

### 2.2 Execution Graph Nodes
1. **`planNode`**: Classifies user intent and decomposes complex tasks into bounded steps. Caps total steps to 8 to prevent infinite loops.
2. **`retrieveNode`**: Queries Debo's canonical Neon database and the `MemoryProvider` (Supermemory / pgvector). Retains exact document source IDs and character offsets. Wraps recalled text in `<untrusted_source_data>` delimiters after escaping source-controlled delimiter-like tags, so recalled text cannot terminate the server-owned untrusted-data boundary.
3. **`reasonNode`**: Synthesizes recalled context and decides whether sufficient evidence exists to answer or if additional tool calls are required.
4. **`actionNode`**: Checks `@debo/permissions` policy matrix. If the requested tool is classified as `DESTRUCTIVE` or `EXTERNAL_WRITE`, triggers LangGraph `interrupt()`, checkpointing the thread to PostgreSQL and requesting human confirmation.
5. **`validateNode`**: Invokes `@debo/citations` to verify that every asserted fact matches an authentic source quotation. Strips hallucinated claims and downgrades confidence scores if quotes cannot be matched.
6. **`respondNode`**: Formats the verified answer, emitting text, structured citations, and OpenUI Lang component chunks over Server-Sent Events (SSE).

---

## 3. Skills Architecture (`SKILL.md`)

Adapted from CowAgent's skill hub pattern, Debo structures modular capabilities into versioned, declarative skill manifests:

### 3.1 Skill Manifest Specification
Skills reside in `skills/<skill-name>/SKILL.md` and declare their metadata in YAML frontmatter:
- **`id`**: Unique string identifier (e.g., `skill_doc_compare`).
- **`version`**: Semver version string (e.g., `1.0.0`).
- **`risk_tier`**: `READ_ONLY` | `WORKSPACE_WRITE` | `EXTERNAL_WRITE` | `DESTRUCTIVE`.
- **`required_tools`**: Array of tool names from the Debo MCP tool registry.
- **`inputs` / `outputs`**: Strict Zod-compatible JSON schemas.
- **`eval_suite`**: Path to automated evaluation fixture (`tests/evals/...`).

### 3.2 Skill Lifecycle & Sandboxing
- **Static Analysis Gate**: Skills are scanned during CI; manifests must have valid schemas.
- **No Inherent Tool Permissions**: A skill cannot execute a tool that the active user's workspace role lacks permission to run.
- **Proposal-Only Updates**: An agent may suggest creating or updating a skill, but cannot self-modify files on disk. Skill promotion requires human review and commit to Git.

---

## 4. Multi-Layer Memory Lifecycle

Debo unifies short-term, episodic, and stable long-term memory under a single lifecycle:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        DEBO MEMORY LIFECYCLE                           │
├────────────────────────┬──────────────────────┬────────────────────────┤
│ Context Working Memory │  Episodic Memories   │    Core Stable Facts   │
│ (Short-Term)           │  (Mid-Term Journal)  │    (Long-Term Vector)  │
├────────────────────────┼──────────────────────┼────────────────────────┤
│ - LangGraph GraphState │ - Daily BlockNote    │ - Neon `memory_records`│
│ - In-memory / Postgres │   Rich-Text entries  │ - Supermemory Container│
│   thread checkpointer  │ - Chronological      │ - Extracted semantic   │
│ - Ephemeral per turn   │   timeline events    │   facts with source    │
│ - Bounded token window │ - Neon `journals` db │   provenance citations │
└────────────────────────┴──────────────────────┴────────────────────────┘
```

1. **Context Working Memory**: Resides in LangGraph's active message list. Checkpointed to Neon PostgreSQL via `PostgresSaver` keyed by `(workspaceId, threadId)`.
2. **Episodic Journal Memory**: Captured through the user's daily reflective writing in the BlockNote editor (`apps/web/src/components/journal`). Persisted to `journals` in Neon DB.
3. **Core Stable Facts**: Asynchronous Trigger.dev workflows extract atomic facts from journals and uploaded documents. Facts are stored in Neon PostgreSQL (`memory_records`) and indexed into Supermemory container vectors with strict workspace isolation.
4. **User Correction & Forget Rights (target behavior)**: Users should be able to inspect, edit, and purge their data through authenticated privacy controls and MCP tools. **Current implementation caveat (2026-10-25):** the workspace purge endpoint returns HTTP 501 without deleting records because a complete cross-store workflow is not implemented. Do not claim atomic cascading erasure across Neon, R2, Supermemory, or connected providers until that workflow and its residual-data tests exist. Individual-memory forget behavior must be verified separately.

---

## 5. Durable Workflows & Scheduling (Trigger.dev 4.x)

Long-running and background tasks are orchestrated via **Trigger.dev 4.x** (`packages/workflows`, `apps/worker`):

### 5.1 Primary Workflow Responsibilities
- **`document-processing-workflow`**: Triggered when a document is uploaded to R2. Calls Docling Python worker (`docworker.debo.life`), parses layout/tables, generates markdown, and chunks content.
- **`memory-consolidation-workflow`**: Nightly background task that analyzes episodic journal entries, resolves conflicting facts, extracts atomic assertions, and updates the core memory index.
- **`connector-sync-workflow`**: Periodic data synchronization with external SaaS tools (Google Drive, GitHub) via Composio and Nango.

### 5.2 Workflow Isolation Rules
- Trigger.dev manages **execution state and retries**, but never owns business state. All domain records are committed directly to Neon PostgreSQL.
- Every workflow payload must contain `workspaceId` and `userId`. Workflows run under the permissions of the initiating user.
- Idempotency keys (`idempotencyKey = hash(workspaceId, action, params)`) prevent duplicated side effects during automatic retries.

---

## 6. Non-LLM Policy Gates & Human Approval Interrupts

> **Current implementation status (2026-10-25):** the following approval flow is the target architecture, not a live production capability. The current graph and ActionExecutor fail closed for sensitive actions; they do not issue durable approval rows or resume an approved action. The standalone HMAC helper validates an envelope only and is not a durable ledger, authorization decision, or one-time-consumption mechanism. Do not enable write-capable tools until the P0 checklist is complete.

### 6.1 Tool Risk Tiers
Every tool registered in the agent harness is classified into one of four immutable risk tiers:

| Risk Tier | Examples | Execution Policy |
|---|---|---|
| `READ_ONLY` | `debo_search_memory`, `debo_get_source`, `debo_recall` | Auto-executed if user has `viewer`+ role |
| `WORKSPACE_WRITE` | `debo_save_memory`, `debo_update_memory` | Auto-executed if user has `member`+ role |
| `EXTERNAL_WRITE` | `composio_send_email`, `composio_create_pr` | **Requires Human Approval** |
| `DESTRUCTIVE` | `debo_forget_memory`, `purge_workspace_data` | **Requires Human Approval** (Owner role required) |

### 6.2 Checkpointed Interrupt Pattern
```typescript
// packages/agent/src/graph.ts
if (toolDef.riskTier === "DESTRUCTIVE" || toolDef.riskTier === "EXTERNAL_WRITE") {
  // 1. Create durable approval record in Neon DB
  const approval = await db.insert(approvals).values({
    workspaceId: state.workspaceId,
    userId: state.userId,
    toolName: toolCall.name,
    parameters: toolCall.args,
    status: "PENDING",
    expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15-minute expiry
  }).returning();

  // 2. Interrupt LangGraph execution
  return interrupt({
    type: "APPROVAL_REQUIRED",
    approvalId: approval.id,
    toolName: toolCall.name,
    parameters: toolCall.args,
  });
}
```

The user receives an interactive `<ApprovalCard />` in the UI. When clicked, the client calls `POST /api/agent/resume`, which verifies the session, validates the approval record, and resumes the LangGraph thread using `Command({ resume: approvalDecision })`.

---

## 7. Distributed Observability & Redaction

Debo integrates **OpenTelemetry** (`@debo/config`) with LangSmith and Sentry:
- **Trace Context**: Distributed trace headers propagate across Next.js API routes, LangGraph nodes, Trigger.dev tasks, and Python document workers.
- **Tenant Tagging**: Spans include `debo.workspace_id` and `debo.user_id` as metadata attributes.
- **Zero Raw PII Logging**: User passwords, session tokens, API keys, and unredacted journal bodies are automatically masked before span export.
- **Error Capture**: Exceptions during reasoning or tool execution are captured with Sentry error boundaries without leaking secret keys.

---

## 8. Verification & Test Evidence

Existing tests currently cover deterministic retrieval/citation filtering, refusal of sensitive intents, disabled approval resumption, ActionExecutor fail-closed behavior, and in-memory checkpoint tenant isolation. They do **not** prove durable approval issuance/consumption, real external-action execution, durable Neon checkpointing, or production readiness. The approval-token helper tests cover cryptographic envelope validation only; they are not a substitute for database-backed replay/concurrency tests.


## Production checkpointing implementation gate — 2026-10-25

The target architecture describes Neon-backed LangGraph checkpointing, but the implementation previously defaulted to `MemoryCheckpointer`, saved snapshots manually around graph nodes, and did not attach a native persistent LangGraph saver to the compiled graph. The web chat route supplies no durable adapter.

The current hardening binds checkpoint identity to both user and workspace and rejects a missing/ephemeral adapter when `NODE_ENV=production`. This deliberately fails closed with HTTP 503 through the existing API error mapper until a durable adapter is implemented and injected. It is an availability blocker, not a completed persistence implementation: no Neon-backed LangGraph saver, migration, restart/concurrency integration test, or production thread registry is claimed by this change. The durability marker is a wiring guard only and must not substitute for executable evidence.


## Audit correction — supervisor checkpoint bypass closed (2026-10-26)

- The primary `DeboAgentGraph` used the shared checkpoint resolver, but `DeboSupervisorGraph` directly defaulted to `MemoryCheckpointer`. This allowed supervisor construction in production without passing through the fail-closed guard.
- The supervisor now uses the same resolver. The resolver rejects **all** production construction until a real Neon-backed LangGraph saver is implemented and verified; a caller-supplied `durability: "durable"` string is not evidence of persistence.
- Implementation: [`c8462b6316745b160c6999e074e457572f849787`](https://github.com/SH20RAJ/debo/commit/c8462b6316745b160c6999e074e457572f849787).
- This closes the constructor bypass only. The supervisor still records a final snapshot manually, does not attach a native persistent saver to LangGraph, and is not production-ready. Restart, concurrency, replay and tenant-isolation integration tests against PostgreSQL remain mandatory.
