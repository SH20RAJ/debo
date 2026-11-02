# Normative Specification: Relational Data Schema

This document is a normative specification using RFC 2119 language.

---

## 1. Database & Schema Invariants

1. **Relational Authority**: Neon Serverless PostgreSQL MUST be the sole canonical source of truth for business data, tenancy, and audit logs.
2. **Type Safety**: All tables, relations, and enums MUST be authored in TypeScript schema files in `@debo/db` using Drizzle ORM.
3. **Primary Key Standard**: All entity primary keys MUST be 26-character Universally Unique Lexicographically Sortable Identifiers (ULIDs) prefixed by entity type (e.g. `usr_`, `wsp_`, `src_`, `mem_`).
4. **Tenant Foreign Key**: Every table representing workspace context MUST contain an indexed, non-nullable foreign key column `workspace_id` referencing `workspaces.id` with `ON DELETE CASCADE`.
5. **Audit Columns**: All tables MUST contain `created_at` (timestamp with timezone, default now) and `updated_at` columns.


## 2. Tenant-Consistent Relational References

A workspace ID on a child row MUST identify the same tenant as every workspace-owned parent referenced by that row. Separate foreign keys to a parent ID and to `workspaces.id` do not prove that the two references belong together.

- Source chunks MUST reference a source in the same workspace.
- Source-linked memories and journal records MUST reference a source in the same workspace.
- Citations MUST reference a source in the same workspace; when a chunk is present, that chunk MUST belong to the cited source and workspace.
- Prefer composite unique keys and composite foreign keys (or equivalent database-enforced constraints) that bind parent ID and `workspace_id`. Application query predicates remain mandatory additional controls.
- Before adding constraints, migrations MUST detect and explicitly reconcile existing mismatched rows. They MUST NOT silently rewrite a workspace ID or reassign source ownership.
- Source, Document, Media, and SourceChunk tables and lifecycle values MUST match the canonical entity definitions in `docs/data-model/entities.md`.
