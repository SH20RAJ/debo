# System architecture

## Principles
Modular TypeScript monorepo first; explicit trust boundaries; canonical data in Daksha Core; deterministic media work separated from probabilistic interpretation; replaceable providers.

## Components
- Clients: Next.js web first, Expo mobile later.
- Daksha Core: identity, tenancy, consent, journal/media metadata, memory, people, search, approvals, audit.
- Mastra: reasoning, agents, tools, and durable workflows.
- OpenBot: isolated browser/computer/terminal workspace, gated by Daksha policy.
- LiveKit: realtime audio sessions and voice-agent transport.
- Media workers: FFmpeg, transcription, diarization, frame and scene processing.
- Data: PostgreSQL + pgvector and private object storage.

## Trust boundaries
Clients only access authenticated APIs. Mastra uses typed Daksha tools. OpenBot receives bounded task context and scoped credentials. LiveKit agents receive session-scoped identity and tools. Workers use job-scoped storage access. No component receives broad database credentials without a specific need.

## Deployment
Web on Vercel or equivalent; Core/Mastra and media workers in containers; LiveKit agents separately deployed; managed PostgreSQL; private S3-compatible object storage; durable background workflows.
