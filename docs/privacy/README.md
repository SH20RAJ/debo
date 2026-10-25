# Debo Privacy Architecture & Data Governance

Debo is built for users who demand absolute sovereignty over their thoughts, notes, and records. Privacy is not a secondary legal disclaimer; it is a foundational architectural parameter.

---

## 1. What Data Debo Stores and Why

| Data Category | Specific Artifacts | Business Justification | Storage Location | Retention Baseline |
|---|---|---|---|---|
| **Identity & Auth** | Email, hashed password / OAuth ID, display name. | Account provisioning, multi-tenant workspace ownership. | Neon PostgreSQL (`User` table) | Retained until account termination. |
| **Raw Source Files** | Original PDFs, audio recordings, scanned receipts, text notes. | Immutable ground truth; original files for citation verification. | Cloudflare R2 (`workspaces/${id}/sources/`) | User-controlled; soft-delete on demand, permanent delete cascade. |
| **Structured Documents** | Extracted Markdown, tables, paragraph coordinates. | Fast text rendering, coordinate-level citation mapping. | Neon PostgreSQL (`Document` table) | Derived; matches parent source lifecycle. |
| **Memory Graph** | Atomic factual assertions, entity tags, temporal validities. | Fast associative memory recall, personal context answering. | Neon PostgreSQL (`Memory`) + Supermemory Vector Index | Active while valid; marked `SUPERSEDED` when updated. |
| **Audit Logs** | Actor IDs, tool names, timestamps, IP hashes. | Security forensics, tamper detection, compliance. | Neon PostgreSQL (`AuditLog` table) | 90 days (Personal) / 365 days (Team). |

---

## 2. Third-Party Provider Data Exposure

To provide AI intelligence and external integrations, data must occasionally be processed by upstream providers:

1. **LLM Inference Providers (NVIDIA NIM / Anthropic / OpenAI)**:
   - *Data Sent*: Extracted memory chunks and user query prompts necessary to synthesize an answer.
   - *Safeguards*: Debo opts into **Zero Data Retention (ZDR)** agreements where available. Prompts are never used to train frontier foundation models.
2. **Memory Engine Provider (Supermemory)**:
   - *Data Sent*: Text chunks and metadata tags for semantic vector indexing.
   - *Safeguards*: Scoped strictly by workspace ID; zero cross-tenant sharing.
3. **Integration Gateways (Composio / Nango)**:
   - *Data Sent*: Tool invocation arguments (e.g. email recipient and body).
   - *Safeguards*: Scoped to authorized OAuth connections; credentials encrypted at rest.

---

## 3. Privacy Controls & Features

### 1. Private Mode (Ephemeral Interaction)
- Users can toggle **Private Mode** in the Web UI.
- In Private Mode, Ask Debo conversations are ephemeral: queries and responses are not written to long-term memory or conversation history tables.

### 2. Full Tenant Data Export (planned)
- The target capability is a **Complete Context Export** containing:
  - Original raw source files from Cloudflare R2.
  - Canonical relational metadata as JSON.
  - Memory facts and relationships as JSONL.
- This complete archive is not implemented yet. The current endpoint only exports journal entries and explicitly lists omitted stores.

### 3. Guaranteed Erasure (Right to Be Forgotten) (planned)
- The target capability is a durable, auditable purge workflow across Neon PostgreSQL, Cloudflare R2, Supermemory, and connected providers.
- This workflow is not implemented yet. The current workspace purge endpoint returns HTTP 501 and deletes no records until cross-store erasure can be performed safely.


## Current implementation limits — 2026-10-25

The currently exposed export control downloads only journal entries and enforces synchronous size limits; it is not the complete workspace archive specified above. Full workspace purge is unavailable and performs no deletions. See the [compliance matrix](./compliance-matrix.md) for the implementation status and verification requirements.
