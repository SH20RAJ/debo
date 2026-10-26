# Normative Specification: User Privacy & Data Sovereignty

This document is a normative specification using RFC 2119 language.

---

## 1. Data Governance Invariants

1. **Model Training Prohibition**: User documents, personal memories, and prompt conversations MUST NOT be used to train foundation models. Debo MUST opt into Zero Data Retention (ZDR) tiers with all model API providers.
2. **Right to Erasure (GDPR Art. 17)**: When a user requests workspace or account deletion, the system MUST permanently purge all associated raw files in Cloudflare R2, relational records in Neon PostgreSQL, and vector records in Supermemory within 30 days.
3. **Data Export Portability (GDPR Art. 20)**: The system MUST provide an automated export mechanism allowing workspace owners to download all stored files in their original format, accompanied by JSON metadata and memory graphs.
4. **Private Ephemeral Mode**: When a user activates Private Mode, conversation threads and model responses MUST NOT be committed to long-term memory or database tables.
5. **Export Boundary Safety**: Exporters MUST reject proxied pages, records, and nested JSON values before reflection or iteration. Row fields MUST be read from own data descriptors, and hostile getters, iterators, symbols, custom prototypes, and Proxy traps MUST NOT execute during validation or serialization.


## Current implementation status note — 2026-10-25

The requirements above remain normative. The current web endpoint is only a bounded journal export, not a complete workspace archive: it excludes raw R2 objects, non-journal PostgreSQL records, vector/index data, workflow/audit records, and connected-provider data. It applies a `created_at` cutoff and keyset pagination, but concurrent edits/deletions are not transactionally snapshotted. The collection boundary now independently rechecks the exclusive cutoff, snapshots returned rows, and preflights strict JSON byte/depth/node bounds before serialization; this does not provide a transactionally consistent snapshot. Exports exceeding 10,000 entries or 15 MiB of serialized journal data fail with HTTP 413 and no partial download. The purge endpoint returns HTTP 501 without deleting records until complete cross-store erasure is safely implemented. These limitations mean the full export and erasure requirements remain unmet.
