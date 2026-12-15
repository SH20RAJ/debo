# Technology stack

Proposed baseline. Verify current versions, compatibility, licensing, and cost before implementation.

| Layer | Selection |
|---|---|
| Language/runtime | TypeScript, Node.js 24 LTS |
| Workspace | pnpm, Turborepo |
| Web | Next.js App Router, React, Tailwind, shadcn/ui |
| Mobile later | Expo / React Native |
| Backend | Hono + domain packages |
| Validation | Zod |
| Agent runtime | Mastra |
| Computer workspace | OpenBot |
| Agent UI protocol | AG-UI where compatible |
| Voice | LiveKit Agents |
| Database/ORM | PostgreSQL (Neon initially), Drizzle |
| Vector search | pgvector |
| Auth | Better Auth |
| Jobs | Inngest |
| Storage | Cloudflare R2 or S3 |
| Video | FFmpeg, PySceneDetect; optional managed streaming |
| STT | Deepgram or Whisper adapter |
| Diarization | Deepgram or NVIDIA NeMo adapter |
| TTS | Cartesia or ElevenLabs adapter |
| Vision/OCR | Multimodal model adapter; PaddleOCR if needed |
| Integrations | MCP and Composio |
| Observability | OpenTelemetry, Sentry, Langfuse, PostHog |
| Tests | Vitest, Playwright, contract/security tests |
| Hosting | Vercel web; Railway/container services and workers |

Start small: Next.js, Mastra, PostgreSQL/Drizzle, Better Auth, Inngest, R2, Zod, tests. Add LiveKit, OpenBot, and specialized video/biometric services as separate milestones. Keep biometrics disabled by default.
