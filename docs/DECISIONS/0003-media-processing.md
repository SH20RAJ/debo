# ADR 0003: Durable asynchronous media pipeline

- Status: Accepted for initial design
- Date: 2026-12-15

Keep immutable originals in private object storage. Use durable jobs for deterministic FFmpeg extraction and AI interpretation. Persist each stage, version, provenance, and idempotency key. Deletion must cover originals, derivatives, transcripts, embeddings, caches, and provider copies.
