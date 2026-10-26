# Memory Provider Contract Specification

This document defines the normative runtime contract for `@debo/memory`. The canonical TypeScript interface lives in `packages/memory/src/provider.ts`; domain records use the `Memory` and `TenantContext` types from `@debo/types`. Do not maintain a second, divergent memory-record DTO here.

---

## 1. Canonical Interface

```typescript
import type { Memory, TenantContext } from '@debo/types';

export interface RememberParams {
  content: string;
  sourceId?: string;
  type?: Memory['type'];
  metadata?: Record<string, unknown>;
  validFrom?: string;
  validUntil?: string;
}

export interface MemorySearchParams {
  query: string;
  limit?: number;
  types?: Memory['type'][];
  sourceId?: string;
  minConfidence?: number;
}

export interface MemorySearchResult {
  memory: Memory;
  score: number;
  snippet?: string;
}

export interface UserProfileContext {
  summary: string;
  preferences: Record<string, unknown>;
  activeProjects: string[];
  keyPeople: string[];
}

export interface MemoryProvider {
  readonly name: string;
  remember(context: TenantContext, params: RememberParams): Promise<Memory>;
  search(context: TenantContext, params: MemorySearchParams): Promise<MemorySearchResult[]>;
  recall(context: TenantContext, query: string, limit?: number): Promise<Memory[]>;
  profile(context: TenantContext): Promise<UserProfileContext>;
  forget(context: TenantContext, memoryId: string): Promise<boolean>;
  update(context: TenantContext, memoryId: string, updates: Partial<RememberParams>): Promise<Memory>;
}
```

---

## 2. Tenant and Failure Semantics

- Every operation MUST receive a canonical server-resolved `TenantContext`; client-supplied workspace or user IDs MUST NOT establish identity.
- Provider requests MUST be namespaced by the canonical `workspaceId`. Returned records MUST use the canonical workspace identity, not a provider-supplied tenant value.
- If a provider result includes `workspaceId` or `workspace_id` at the top level or in metadata, it MUST exactly match the canonical `context.workspaceId`; a mismatch MUST fail the entire search response rather than relabeling a foreign record as local.
- If `sourceId` is present both at the top level and in metadata, both values MUST be valid and equal. Conflicting source provenance MUST fail closed.
- Search filters `types`, `sourceId`, and `minConfidence` MUST be validated and enforced by the adapter before results are returned, even if the provider accepts or ignores those filters. An explicitly empty `types` filter returns no results without dispatch.
- Search results MUST preserve the provider's original creator `metadata.userId` when present; the currently querying user MUST NOT be substituted as the author of an existing memory.
- Provider outages, malformed success payloads, invalid UTF-8/JSON, missing required fields, and provider-side deletion errors MUST surface as failures. An outage MUST NOT be converted into a successful empty search or a claim that a write was persisted.
- Provider-derived index state is not canonical business state. Neon remains authoritative for Debo business records and provenance; Supermemory is a retrieval/index adapter as specified by ADR-0003.

## 3. Bounded Supermemory Transport

The Supermemory adapter MUST enforce these limits before returning provider data to callers:

- Each outbound provider request MUST carry an abort signal with a 15-second timeout.
- A successful response body parsed as JSON MUST be limited to **2 MiB of actual streamed bytes**. A declared `Content-Length` MAY reject early, but MUST NOT be the only size check. The adapter MUST cancel an oversized response and fail closed.
- Provider JSON MUST be valid UTF-8 and valid JSON. Malformed responses MUST throw a sanitized operation-specific error without returning partial data.
- Search queries MUST be non-empty and at most **2,048 JavaScript string characters**. Search limits MUST be integers from 1 through 25.
- The provider MUST NOT return more search results than the requested limit. Excess results indicate a provider/contract mismatch and MUST fail closed rather than silently expanding output or claiming the limit was honored.
- Provider confidence/similarity values, IDs, content, timestamps, metadata, and collection shapes MUST pass the adapter's runtime validation before they become `Memory` records.

## 4. Verification Requirements

Before production readiness can be claimed:

1. Run the memory unit suite and the monorepo frozen install, typecheck, lint, test, Python test, and build gates.
2. Run cross-workspace isolation probes and require zero accepted leakage cases.
3. Verify provider deletion and canonical Debo deletion behavior together.
4. Record benchmark environment, provider version, fixture revision, Recall@5, citation correctness, latency percentiles, and failure behavior in the memory evaluation plan.

These requirements are not satisfied by the presence of the adapter or by source-only review. The current production readiness remains **NOT VERIFIED** until executable evidence is recorded.
