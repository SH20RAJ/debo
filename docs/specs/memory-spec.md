# Normative Specification: Memory Subsystem

This document is a normative specification using RFC 2119 language.

---

## 1. Memory Invariants

1. **Partitioning**: All memory records and vector embeddings MUST be indexed with an explicit `workspace_id`. Cross-workspace vector similarity searches MUST be physically impossible at the query layer.
2. **Attribution**: Every `Memory` entity MUST reference a parent `source_id` and `chunk_id`. Memories lacking authentic source references MUST be flagged as `UNGROUNDED`.
3. **Temporal Validity**: Memories MUST include `valid_from` timestamps. When a memory is contradicted by a newer source, its status MUST transition to `SUPERSEDED`, and `valid_to` MUST be set to the timestamp of the superseding source.
4. **Purge Guarantee**: When a parent `Source` is deleted, all child `Memory` records MUST be marked `DELETED`, and their vector representations MUST be permanently purged from the vector index within 60 seconds.

---

## 2. Retrieval Requirements

- The memory search pipeline MUST support hybrid dense vector and sparse keyword search.
- When querying active context, the retrieval engine MUST exclude memories marked `SUPERSEDED` or `DELETED` unless the query explicitly requests historical state.
- Provider-derived search results MUST be rejected when explicit workspace metadata contradicts the canonical workspace. Conflicting top-level and metadata `sourceId` values MUST fail closed; the adapter MUST NOT relabel a foreign record as belonging to the requesting workspace.
- The adapter MUST enforce requested `types`, `sourceId`, and `minConfidence` filters before exposing results, regardless of provider-side filter behavior.
- Inquiries regarding past states MUST evaluate temporal filters against `valid_from` and `valid_to` boundaries.

## 3. Canonical provenance and derived-provider identity

- Neon MUST own the canonical Memory record and its source_id/chunk_id relationship. A grounded memory's chunk MUST resolve to a source_chunks row whose source_id and workspace_id match the memory's canonical source/workspace. Records without authentic source/chunk provenance MUST be explicitly UNGROUNDED and MUST NOT produce verified factual citations.
- Provider document IDs, vector IDs, and external memory IDs are derived-index identifiers only. They MUST be stored as provider mapping metadata and MUST NOT be substituted for Debo's canonical memories.id, source_chunks.id, or citation chunk_id.
- Provider search results MUST be resolved to canonical Neon memory/source/chunk records before they are exposed as citation evidence. Exact text equality with a provider result does not by itself establish canonical source ancestry.
- Journal create/update/clear operations MUST maintain a deterministic canonical source/chunk/memory projection and a durable idempotent outbox. Updating or clearing a journal MUST invalidate or supersede the previous derived memory so stale provider text cannot remain active. Provider outages MUST NOT cause a committed canonical journal write to be represented as an uncommitted create; indexing state and retry identity MUST be explicit.
