# Deployment

## Environments
Local (synthetic data), preview (isolated), staging (production-like), production (strict access and monitoring).

## Proposed topology
- Next.js web: Vercel or equivalent.
- Core API + Mastra: Node.js container on Railway or another container platform.
- Media workers: separate containers with resource limits.
- LiveKit agents: separate Node.js workers.
- PostgreSQL: managed Neon with backups/PITR.
- Object storage: private R2/S3.
- Workflows: Inngest Cloud or reviewed self-hosting.

## Operations
Separate secrets per environment; reviewed migrations; pooling; bounded concurrency; short-lived URLs; least privilege; health/readiness checks; graceful shutdown; restore drills; queue and cost dashboards.

Release gates include auth, tenant isolation, media privacy, deletion, approvals, observability, and recovery tests.
