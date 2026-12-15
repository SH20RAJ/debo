# Daksha

**Daksha (formerly Debo.life)** is a personal intelligence system for journaling, multimodal memory, voice companionship, and governed agentic work.

Capture experiences through text, audio, images, video, and conversations. Turn them into private, searchable, source-linked memories. Ask a contextual AI companion to reflect, plan, and carry out explicitly authorized tasks.

## Product pillars
- **Journal:** text, voice, photo, video, and live conversation capture.
- **Memory:** source-linked memories, people, events, projects, and a personal timeline.
- **Jarvis:** real-time voice conversations and opt-in scheduled calls.
- **Agents:** reasoning, planning, and durable workflows powered by Mastra.
- **Computer workspace:** browser/computer execution through OpenBot with scoped permissions, approvals, and audit.

## Architecture
```text
Web / Mobile / Desktop
       |
Daksha Core API (identity, consent, data ownership, policy)
       |
       +-- Journal & media ingestion --> private object storage
       |       +-- FFmpeg / scene extraction
       |       +-- transcription / diarization
       |       +-- frame analysis / OCR
       |       '-- user-confirmed people matching
       |
       +-- Memory & search --> PostgreSQL + pgvector
       |       +-- provenance
       |       +-- people / events / projects
       |       '-- personal timeline
       |
       +-- Mastra --> reasoning, agents, tools, workflows
       +-- OpenBot --> isolated browser/computer execution
       '-- LiveKit --> realtime voice sessions and voice agents
```

Daksha Core owns canonical data, privacy, authorization, consent, and audit. Mastra reasons and orchestrates. OpenBot executes bounded computer tasks. LiveKit transports realtime audio. Media workers perform deterministic processing.

## Proposed stack

| Area | Technology |
|---|---|
| Language/runtime | TypeScript / Node.js 24 LTS |
| Workspace | pnpm / Turborepo |
| Web | Next.js App Router, React, Tailwind, shadcn/ui |
| Mobile later | Expo / React Native |
| Backend | Hono + domain packages |
| Agents | Mastra |
| Computer workspace | OpenBot |
| Agent UI protocol | AG-UI where compatible |
| Voice | LiveKit Agents |
| Database/ORM | PostgreSQL (Neon initially) / Drizzle |
| Vector search | pgvector |
| Auth | Better Auth |
| Background workflows | Inngest |
| Media | Cloudflare R2/S3, FFmpeg, optional Cloudflare Stream |
| STT/TTS | Provider adapters (Deepgram/Whisper; Cartesia/ElevenLabs) |
| Integrations | MCP + Composio |
| Validation | Zod |
| Observability | OpenTelemetry, Sentry, Langfuse, PostHog |
| Testing | Vitest, Playwright, contract and security tests |
| Hosting | Vercel web; Railway/container workers; managed PostgreSQL/storage |

Verify versions, compatibility, licenses, and costs before implementation. Avoid adopting every vendor in the first milestone.

## Documentation
Start at [docs/README.md](docs/README.md) for product, architecture, requirements, journaling, voice/video, memory, people, agent boundaries, privacy, deployment, and implementation plans.

## Repository status
This is a documentation-first restart. The previous implementation is preserved on `old/2`; that branch must remain untouched. The default branch intentionally contains specifications, not application code.

- [x] Documentation-first foundation.
- [ ] Architecture and privacy review.
- [ ] Monorepo scaffold and CI.
- [ ] Identity, consent, and data isolation.
- [ ] Text journal and source-linked memory.
- [ ] Audio journal and transcription.
- [ ] Video journal and scene search.
- [ ] People memory with user confirmation.
- [ ] Jarvis voice runtime.
- [ ] Mastra + OpenBot integration.

No functionality should be described as implemented until it exists and is verified.

## Principles
User data belongs to the user. Memories must be inspectable, editable, source-linked, and deletable. Recording and calling are visible and opt-in. Biometric identification is off by default. A speaker label is not a real-world identity. The model is never the authorization authority. Consequential computer actions require policy checks and appropriate approvals.

## License
See [LICENSE](LICENSE). Review third-party framework and service licenses independently.
