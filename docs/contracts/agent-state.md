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
- `MemoryCheckpointer` is an ephemeral development/test adapter only. Production graph construction MUST reject a missing or ephemeral adapter with HTTP 503 rather than silently claiming durable state.
- The `durability: "durable"` marker is only a wiring guard, not proof of persistence or authorization. Acceptance requires a real Neon-backed LangGraph checkpointer, restart-persistence tests, concurrent-write/replay tests, and workspace/user isolation tests.
- The current repository does not yet provide or wire that durable adapter. Production graph construction therefore remains unavailable until the implementation and verification gates are complete.
