# Frameworks and repositories

Research snapshot: 15 December 2026. The links below are candidate components and reference implementations, not a recommendation to install everything.

## Recommended baseline

| Area | Primary candidate | Why it fits Daksha | Decision |
|---|---|---|---|
| Web application | [Next.js](https://github.com/vercel/next.js) | React App Router, server rendering, route handlers, broad ecosystem | Adopt for the web client; keep pages/components free of database workflows |
| Agent runtime | [Mastra](https://github.com/mastra-ai/mastra) | TypeScript-native agents, tools, workflows, model routing, MCP support, evals and tracing | Primary agent SDK; use deterministic workflows where the path is known |
| Canonical data | [PostgreSQL](https://www.postgresql.org/) + [Drizzle](https://github.com/drizzle-team/drizzle-orm) | Relational integrity, migrations, tenant-scoped queries, typed TypeScript schema | Adopt |
| Semantic retrieval | [pgvector](https://github.com/pgvector/pgvector) | Keep embeddings beside source records and relational permissions; exact and approximate search | Start here; evaluate a dedicated vector DB only after measured need |
| Durable jobs | [Inngest](https://www.inngest.com/docs) | TypeScript-oriented durable functions, step retries, observability | Preferred first proof of concept; test side-effect idempotency |
| Realtime voice | [LiveKit Agents](https://github.com/livekit/agents) | Realtime audio/video rooms and Python or Node.js agent programs | Add in the voice milestone, not the first MVP |
| Computer workspace | [OpenBot](https://github.com/CopilotKit/OpenBot) | Self-hostable workspace, agent interoperability, permissions and audit surfaces | Evaluate as an isolated executor; see license caveat below |
| Media processing | [FFmpeg](https://github.com/FFmpeg/FFmpeg) | Mature audio/video conversion, extraction, and normalization | Use in a constrained worker; inspect exact build/license configuration |
| Local speech option | [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | C/C++ implementation of Whisper inference, useful for private/offline experiments | Optional STT adapter; benchmark latency, quality, device support, and model license |
| Speaker diarization | [pyannote.audio](https://github.com/pyannote/pyannote-audio) | Speaker diarization research/tooling | Evaluate as a separately deployed service; review individual pretrained model terms |

## Agent frameworks: choose one orchestration center

### Mastra — recommended

Repository: https://github.com/mastra-ai/mastra  
Docs: https://mastra.ai/docs

Mastra is TypeScript-first and documents agents, tools, workflows, framework integrations, and an interactive Studio. Its workflow abstraction is useful for predictable pipelines such as upload → normalize → transcribe → index. Its current docs also warn that a default in-memory store loses data on restart; configure persistent storage before relying on agent state.

Use it for:
- User-facing companion reasoning and tool selection.
- Structured, schema-validated tools that call Daksha Core.
- Multi-step workflows with explicit branching, retries, and suspension/approval.
- Model-provider adapters and local development in Studio.

Do not use an agent to perform deterministic work that belongs in ordinary code. The LLM must not choose authorization scope or bypass a policy check.

### Alternatives to benchmark, not run in parallel

- [LangGraph JS](https://github.com/langchain-ai/langgraphjs): useful when explicit graph state, checkpoints, and graph-oriented execution are central. Choose it instead of Mastra only if a focused proof of concept demonstrates a material advantage.
- [PydanticAI](https://github.com/pydantic/pydantic-ai): attractive for a Python-first agent service; it introduces another primary runtime if the rest of the product is TypeScript.
- [Vercel AI SDK](https://github.com/vercel/ai): useful UI/model-streaming primitives; do not treat it as a replacement for the durable job engine or Daksha's policy layer.

## Agent workspace and protocols

| Project | Potential use | Boundary / caveat |
|---|---|---|
| [OpenBot](https://github.com/CopilotKit/OpenBot) | Browser/computer task workspace, governance UI, operator-facing workflow | The application source is MIT; CopilotKit Intelligence is separately licensed. Read current licensing/deployment docs before production adoption. Do not assume the full product stack is MIT. |
| [Goose](https://github.com/aaif-goose/goose) | Desktop-agent UX and local tool execution reference; possible optional user-facing local client | A separate Rust application, not a small TypeScript library. Prefer learning from its extension/runtime design before attempting deep embedding. |
| [AG-UI](https://github.com/ag-ui-protocol/ag-ui) | Standardized agent-to-user-interface event protocol | Adopt only if its event model solves a real cross-runtime need; a protocol does not provide identity, authorization, or data ownership. |
| [Model Context Protocol](https://github.com/modelcontextprotocol) | Tool/resource interoperability across compatible clients and servers | Every MCP tool still needs server-side authorization, tenant scoping, input validation, rate limits, and audit. |

## Memory, search, and retrieval

- [pgvector](https://github.com/pgvector/pgvector): recommended first vector layer. It supports exact and approximate nearest-neighbor search, multiple distance functions, and indexes such as HNSW and IVFFlat. Measure recall/latency on Daksha-shaped data before tuning.
- [Mem0](https://github.com/mem0ai/mem0): a strong reference and optional adapter for extracting, updating, and retrieving agent memories. Evaluate its Python/runtime boundary, persistence model, data export/deletion behavior, and model/provider cost before adopting it. Do not let an external memory service become the sole source of truth.
- [Qdrant](https://github.com/qdrant/qdrant): candidate if vector workload outgrows Postgres or requires dedicated vector operations. Do not introduce it alongside pgvector before benchmarks show why.
- [LlamaIndex](https://github.com/run-llama/llama_index): useful retrieval/data-ingestion reference, especially for Python document pipelines; avoid adopting a second orchestration layer just to get basic chunking/search.

Memory should first be relational and inspectable: memory item, owner, source, source span/timecode, confidence, extraction model/version, created/updated time, and user correction/deletion state. Embeddings are derived indexes, never permissions.

## Media, audio, and identity

- [FFmpeg](https://github.com/FFmpeg/FFmpeg): decode/normalize media, extract audio and keyframes, create thumbnails. FFmpeg license obligations depend on build configuration and enabled libraries; review the actual distributed build.
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp): local transcription candidate. The repository's MIT license does not automatically settle the license of every downloaded model or dataset.
- [pyannote.audio](https://github.com/pyannote/pyannote-audio): diarization option. Review the license and access terms for each model checkpoint separately; project code and model weights can have different terms.
- [PySceneDetect](https://github.com/Breakthrough/PySceneDetect): scene-boundary detection candidate; compare it with lightweight FFmpeg scene filters for cost and simplicity.
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR): OCR candidate for text visible in video/image frames; run only when it materially improves search.
- Avoid making automatic face recognition a launch dependency. Start with manual tags and anonymous, session-local diarization; identity association must be a distinct, explicit, revocable opt-in with a deletion path.

## Developer experience and product foundations

| Need | Candidate | Recommendation |
|---|---|---|
| Monorepo task graph | [Turborepo](https://github.com/vercel/turborepo) + [pnpm](https://github.com/pnpm/pnpm) | Adopt when more than one app/package is active; keep workspace small |
| Validation/contracts | [Zod](https://github.com/colinhacks/zod) | Use at API, tool, job, and provider boundaries |
| Authentication | [Better Auth](https://github.com/better-auth/better-auth) | Evaluate against the required OAuth/session/tenant model; test account linking and revocation |
| Browser tests | [Playwright](https://github.com/microsoft/playwright) | Use for the critical capture → search → approval → deletion journeys |
| Unit tests | [Vitest](https://github.com/vitest-dev/vitest) | Fast default for TypeScript packages |
| Error telemetry | [Sentry](https://github.com/getsentry/sentry-javascript) | Redact journal content, transcripts, names, media URLs, and credentials |
| LLM tracing/evals | [Langfuse](https://github.com/langfuse/langfuse) or [Phoenix](https://github.com/Arize-ai/phoenix) | Select one first; use synthetic or explicitly consented fixtures |
| Prompt regression | [promptfoo](https://github.com/promptfoo/promptfoo) | Evaluate grounding, tool selection, injection resistance, and refusal behavior |
| API mocks | [MSW](https://github.com/mswjs/msw) | Simulate provider failures and slow responses in tests |

## License and adoption gate

Before adding any third-party code, model, dataset, browser executor, or hosted service, record:
1. Exact repository and pinned version/commit.
2. License of code, model weights, datasets, plugins, and generated assets separately.
3. Whether commercial use, redistribution, white-labeling, and self-hosting are permitted.
4. Telemetry, data-retention, and subprocessors.
5. Security advisories, maintenance activity, release cadence, and open high-severity issues.
6. Removal plan and data export/deletion behavior.

A package being open source does not make a hosted API free, privacy-preserving, or license-compatible.
