# Implementation plan

1. **Architecture lock:** review requirements, trust boundaries, licenses, Mastra/OpenBot/AG-UI compatibility, LiveKit deployment, and costs.
2. **Foundation:** pnpm/Turborepo, Next.js, Core API, Better Auth, Drizzle/PostgreSQL, typed contracts, audit, CI.
3. **Text journal:** CRUD, search, Mastra companion, source-linked memory, memory inspector/edit/delete.
4. **Audio:** private uploads, durable processing, transcription, diarization, transcript search.
5. **Video:** FFmpeg, scenes/keyframes, OCR, transcript alignment, timestamped search.
6. **People:** manual tags, anonymous speaker labels, private clustering, opt-in enrollment and confirmation.
7. **Jarvis:** LiveKit sessions, streaming STT/TTS, optional save-to-journal, scheduled calls.
8. **Agents:** OpenBot isolated deployment, Mastra adapter, read-only tools, then approved writes.
9. **Intelligence:** life search, graph queries, recaps, timeline, project workflows.

A milestone is complete only when acceptance criteria, tests, privacy/security gates, documentation, and environment verification pass. Documentation alone is not implementation.
