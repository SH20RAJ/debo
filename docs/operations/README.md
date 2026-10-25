# Debo Operations & Reliability Engineering

This directory defines operational runbooks, disaster recovery plans, backup policies, and local developer environment setups.

---

## Operations Documents Index

1. **[Production Build & Security Audit — 2026-10-25](production-build-audit-2026-10-25.md)** — current code findings, fixes pushed, required deployment configuration, and unverified gates.

1. **[Disaster Recovery & Backup Policy](file:///home/kunalkashyap8024/sop/debo/docs/operations/disaster-recovery.md)**
   - RTO and RPO objectives, PostgreSQL point-in-time recovery, R2 bucket versioning, memory re-indexing runbooks, and VPS rebuilding procedures.
2. **[Local Developer Environment Setup](file:///home/kunalkashyap8024/sop/debo/docs/operations/local-dev.md)**
   - Minimum required tooling, optional dependencies, offline simulation, and Docker Compose configurations.

## Production completion tracking

- [Production completion checklist](./production-completion-checklist.md) — persistent gap ledger and mandatory per-run audit workflow.
- [Latest production build/security audit](./production-build-audit-2026-10-25.md) — findings and verification evidence.
