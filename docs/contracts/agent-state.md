# Agent State Contract Specification

This document defines the normative LangGraph state annotations, channels, and message reducers for `@debo/agent`.

---

## 1. Ask Debo State Schema

```typescript
import { Annotation } from '@langchain/langgraph';

export const AskDeboAnnotation = Annotation.Root({
  workspaceId: Annotation<string>(),
  userId: Annotation<string>(),
  threadId: Annotation<string>(),
  messages: Annotation<Array<{ role: string; content: string }>>({
    reducer: (prev, next) => prev.concat(next),
    default: () => []
  }),
  query: Annotation<string>(),
  intent: Annotation<'answer' | 'action' | 'summarize' | 'clarify'>(),
  retrievedChunks: Annotation<Array<{
    chunkId: string;
    sourceId: string;
    content: string;
    score: number;
    metadata: Record<string, unknown>;
  }>>(),
  citations: Annotation<Array<{
    citationId: string;
    chunkId: string;
    claim: string;
  }>>(),
  proposedAction: Annotation<{
    toolName: string;
    parameters: Record<string, unknown>;
    riskTier: number;
    approvalGranted?: boolean;
  }>(),
  finalAnswer: Annotation<string>(),
  isComplete: Annotation<boolean>()
});

export type AskDeboStateType = typeof AskDeboAnnotation.State;
```


## 2. Checkpoint persistence and identity requirements

- Every checkpoint MUST bind canonical `workspaceId`, `userId`, and `threadId`; reads and writes MUST verify all three and validate identity fields inside the serialized state.
- Snapshot serialization MUST reject Proxy objects and arrays using non-trapping proxy detection before reflection; no Proxy trap may execute during checkpoint validation.
- `MemoryCheckpointer` is an ephemeral development/test adapter only. Every production graph entry point MUST reject construction with HTTP 503 until a verified Neon-backed LangGraph saver exists.
- The `durability: "durable"` marker is not proof of persistence or authorization. The shared resolver rejects all production adapters until the repository contains a specifically implemented and verified production saver.
- Both `DeboAgentGraph` and `DeboSupervisorGraph` MUST use the shared resolver; no graph may bypass the production gate by directly constructing `MemoryCheckpointer`.
- Acceptance requires native LangGraph checkpoint integration, restart-persistence tests, concurrent-write/replay tests, and workspace/user isolation tests against PostgreSQL.

- **Write-time revocation safety:** every thread registration/update and checkpoint append MUST revalidate current canonical workspace membership at the final mutation boundary. The membership predicate MUST be part of the same SQL statement as the write, or a transaction with proven serialization/locking against concurrent membership revocation. A separate preflight membership SELECT is insufficient. With the Neon HTTP driver, use a single conditional statement/CTE unless an alternative transaction guarantee is demonstrated. If the atomic authorization condition cannot be enforced, checkpoint writes MUST fail closed.
