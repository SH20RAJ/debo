# Daksha research and execution playbook

**Daksha (formerly Debo.life)** · Research snapshot: 15 December 2026

This folder turns framework, repository, developer-experience, reliability, and go-to-market research into implementation decisions. It is a decision aid, not a claim that any listed integration is implemented or production-ready.

## Read in this order

1. [Frameworks and repositories](FRAMEWORKS_AND_REPOSITORIES.md) — candidate projects, recommended uses, boundaries, and license caveats.
2. [Integration architecture](INTEGRATION_ARCHITECTURE.md) — how components should connect without surrendering canonical data or security authority.
3. [Developer productivity](DEVELOPER_PRODUCTIVITY.md) — repository structure, coding-agent workflow, CI, testing, and feedback loops.
4. [Reliability, security, and cost](RELIABILITY_SECURITY_AND_COSTS.md) — operational requirements for a trustworthy personal assistant.
5. [Marketing and distribution](MARKETING_DISTRIBUTION.md) — positioning, launch sequence, content, community, and monetization.
6. [Implementation roadmap](IMPLEMENTATION_ROADMAP.md) — staged work and measurable exit criteria.
7. [Decision log](DECISION_LOG.md) — what to adopt now, defer, or reject.
8. [Sources](SOURCES.md) — primary project documentation and repositories.

## Core recommendation

Build a coherent TypeScript-first product, not a pile of agents:

- Next.js App Router for the product UI.
- A small, explicit Daksha Core API for identity, tenancy, consent, canonical records, permissions, approvals, and audit.
- PostgreSQL + Drizzle as the system of record; add pgvector for retrieval when needed.
- Mastra for agent/tool/workflow composition, with deterministic workflows for repeatable jobs.
- Inngest as the first durable job/workflow candidate; prove retry and idempotency semantics before production use.
- Private S3-compatible object storage and isolated media workers using FFmpeg.
- LiveKit Agents only when realtime voice becomes a committed milestone.
- OpenBot only as a separately isolated computer/browser workspace after licensing and security review.

Do not combine multiple agent frameworks, workflow engines, vector databases, or memory products at the start. Use adapters where provider portability has real value; avoid abstraction layers that have no second implementation.

## Evidence and status discipline

- Research was compiled on 15 December 2026. Vendor features, prices, package APIs, repository activity, and license terms can change.
- Official docs and source repositories are preferred. Re-check the exact tag/commit, package license, model/weight license, hosted-service terms, and security advisories before adopting a dependency.
- A repository being popular or open source does not make every model, hosted feature, image, plugin, or commercial service under it open source.
- Proposed architecture and roadmap items remain proposals until code, tests, deployment evidence, and user-facing behavior are verified.
- Treat all personal journals, transcripts, recordings, imported documents, and external tool output as private, untrusted data.
