# Research decision log

Status: proposed decisions for implementation review. These do not imply dependencies have been installed or features implemented.

| Decision | Recommendation | Why | Revisit when |
|---|---|---|---|
| Primary language | TypeScript/Node.js | Matches the web stack and reduces context switching | A media/ML component is materially better as an isolated Python service |
| Web UI | Next.js App Router | Mature React ecosystem and server/client separation | A real deployment constraint appears |
| Agent runtime | Mastra | TypeScript-first agent, workflow, tool, and eval capabilities | A benchmarked alternative materially improves reliability or cost |
| Workflow engine | Inngest proof of concept | Durable steps/retries without immediately operating a heavy workflow cluster | Self-hosting, throughput, deterministic replay, or long-running requirements point to Temporal |
| Database | PostgreSQL + Drizzle | Relational source of truth and typed access | A measured data workload needs another store |
| Vector search | pgvector | Avoid another database while volume is modest; keep metadata and permission filters close | Search latency/recall/scale measurements justify Qdrant |
| Memory library | Own canonical memory schema; evaluate Mem0 as optional adapter | User-visible provenance, correction, export, and deletion must remain under Daksha control | A controlled evaluation shows a clear quality/maintenance gain |
| Voice | LiveKit Agents | Realtime media sessions and Node/Python agent support | A simpler browser-only push-to-talk MVP can launch first |
| Computer execution | OpenBot in isolation | Provides a workspace and integration surface, but adds operational and licensing complexity | Exact deployment/license and threat model are approved |
| Local desktop agent | Goose as reference, not a dependency | Separate Rust runtime; broad overlap with existing agent responsibilities | A standalone local app becomes a priority |
| Speech-to-text | Provider adapter; compare managed STT and whisper.cpp | Optimize for quality, latency, language coverage, cost, and privacy | Real user recordings and hardware benchmarks are available |
| Diarization | Anonymous session-local labels first | Solves speaker separation without asserting identity | User demand and privacy review justify more |
| Biometric recognition | Disabled by default; do not ship in MVP | Sensitive data and consent/legal burden are high | Legal, privacy, security, and user research gates pass |
| Agent UI protocol | Internal typed contracts first; consider AG-UI | Prevent premature protocol coupling | Multiple agent runtimes/UIs need interoperability |
| Tool protocol | MCP adapters where externally useful | Reuse tools across compliant clients | Avoid exposing privileged tools without policy wrappers |

## Dependency budget

The initial active stack should remain close to:
- Next.js + TypeScript.
- PostgreSQL + Drizzle.
- Better Auth (after auth/security proof of concept).
- Mastra.
- Inngest or a small durable worker solution (choose one).
- Private object storage.
- Zod, Vitest, Playwright, GitHub Actions.

Do not add LiveKit, OpenBot, Mem0, Qdrant, LangGraph, Temporal, and multiple analytics platforms together. Introduce each as a separate, measured decision.

## Open questions before implementation

- Which Node.js LTS version is currently supported by the chosen Next.js, Mastra, LiveKit, and deployment targets?
- Which hosting provider and data region best match the privacy and cost model?
- What is the preferred managed/local STT route for Indian languages and code-switching?
- Which model providers support the quality, structured tool calls, regional availability, retention, and pricing needs?
- What retention defaults and consent records are appropriate for live voice and uploaded media?
- Which OpenBot deployment capabilities can be used without separately licensed components?
- What is the measurable threshold for moving vector search out of PostgreSQL?
