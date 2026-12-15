# ADR 0002: Source-linked memory in PostgreSQL

- Status: Accepted for initial design
- Date: 2026-12-15

Store canonical memories and source links in PostgreSQL; use pgvector for derived semantic retrieval. Model people, events, projects, and provenance relationally first. Embeddings retain model/version metadata. Vector similarity is never authorization or proof of truth.
