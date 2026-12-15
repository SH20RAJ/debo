# Recommended implementation roadmap

This is a prioritized proposal. Dates and estimates should be added only after the repository is scaffolded and the first vertical slice has been measured.

## Phase 0 — Verify the foundation

**Goal:** establish a clean, reproducible baseline before adding features.

- Review the current repository and old/2 backup; do not force-push or delete the backup.
- Choose a supported Node.js LTS version and pin it.
- Create pnpm workspace and Turbo only when the first shared package exists.
- Set up formatting, strict TypeScript, Zod, lint, unit tests, build, and GitHub Actions.
- Add environment validation and safe .env.example.
- Create a threat model, data classification, and first ADRs.

**Exit criteria:** clean install, typecheck, lint, unit test, build, migration validation, and CI all pass from a fresh checkout.

## Phase 1 — A reliable text journal

- Implement auth/session handling and user-scoped data access.
- Add journal CRUD, drafts, tags, search, export, and deletion.
- Add audit events for sensitive changes.
- Add a minimal responsive UI and accessible empty/error/loading states.
- Keep persistence independent from model provider availability.

**Exit criteria:** a user can create, edit, search, export, and delete entries; another user cannot access them; tests cover every operation.

## Phase 2 — Companion and source-linked memory

- Integrate Mastra behind a server-side service boundary.
- Add a small set of read-only Daksha tools.
- Store memory records and their evidence in PostgreSQL.
- Add pgvector only after a baseline full-text/metadata search exists.
- Provide memory review, correction, rejection, and deletion.
- Add evaluations for groundedness, retrieval relevance, and citation/source coverage.

**Exit criteria:** questions return only authorized context, generated claims link to sources, and incorrect memories can be corrected or removed.

## Phase 3 — Voice notes and durable processing

- Add signed private uploads and upload verification.
- Add durable idempotent processing jobs.
- Normalize audio with FFmpeg; transcribe through a provider adapter.
- Persist timestamped transcript segments.
- Add anonymous session-local diarization if there is a demonstrated user need.
- Surface processing progress, retry, cancel, and deletion.

**Exit criteria:** valid recordings become searchable transcripts; corrupt/oversized uploads fail safely; retries do not duplicate data; user deletion removes derivatives.

## Phase 4 — Video and personal timeline

- Extract audio, thumbnails, keyframes, and scene boundaries.
- Run vision/OCR selectively on representative frames.
- Align transcript and scene records on the same timebase.
- Create events and timeline candidates with source/timecode provenance.
- Start with manual people tagging; defer biometric identity matching.

**Exit criteria:** users can search spoken content and selected scene annotations and jump to the exact source moment.

## Phase 5 — Realtime Jarvis voice

- Run a LiveKit Agents proof of concept with one supported Node.js agent path.
- Add streaming STT/TTS adapters, interruption, turn-taking, and push-to-talk.
- Reuse the same authenticated Daksha tools and memory policy as chat.
- Make session retention an explicit choice.
- Add opt-in schedules and quiet hours only after cancellation and permission paths are verified.

**Exit criteria:** voice interactions are reliable under provider disconnects, and no session is retained or called without explicit user configuration.

## Phase 6 — Governed computer actions

- Prototype OpenBot in a separate environment.
- Review MIT application source vs separately licensed Intelligence features and all service terms.
- Connect through a narrow task adapter.
- Start with read-only browser tasks; then add low-risk writes behind approval.
- Add domain/network/filesystem restrictions, short-lived credentials, task cancellation, and result verification.

**Exit criteria:** denied actions fail closed, approved actions run only within scope, results are audited, and ambiguous retries do not repeat side effects.

## Phase 7 — Distribution and sustainable operations

- Publish a stable quickstart, demo, privacy explanation, feature matrix, and changelog.
- Recruit a small user cohort and measure repeated capture/recall.
- Complete backup restore, deletion, tenant isolation, security, and incident drills.
- Establish support/community channels and a transparent issue triage process.

**Exit criteria:** a new user can onboard without developer help, core tasks work in a documented environment, and production claims have evidence.

## Explicitly defer

- Multiple competing agent frameworks.
- Separate vector database before scale/benchmark evidence.
- Automatic cross-recording facial identity matching.
- Unrestricted shell/computer control.
- Autonomous financial or consequential external actions.
- Always-on recording or unsolicited calling.
- Multi-tenant enterprise administration before core single-user trust and reliability are proven.
