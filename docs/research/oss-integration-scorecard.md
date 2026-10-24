# OSS Integration Scorecard — Debo

**Evidence checked:** 2026-10-25. This is an engineering assessment for implementation planning, not a benchmark and not a claim that all projects are installed. Packages and licenses must be rechecked at the version selected for the lockfile.

## Decision principles

1. Fix the real build, authentication bypasses and tenant isolation before adding AI capabilities.
2. Keep TypeScript as the product language; isolate Python document processing and any optional external runtimes.
3. One primary component per responsibility. Do not add a second agent runtime, job system, vector provider, connector framework or telemetry stack without measured need.
4. Use OSS for a defined gap, not for a feature checklist. Check exact licenses, maintenance, releases, dependencies, runtime support, security posture and rollback before adoption.
5. Keep user data and permissions in Debo-controlled server logic. Models and generated UI are untrusted.
6. Add dependencies in small commits and run frozen install, typecheck, lint, unit/security tests and production build after each integration.

## Shortlist

| Capability | Candidate / source | Recommendation | Why / caveat |
|---|---|---|---|
| Generative UI | [OpenUI Lang](https://www.openui.com/docs) · [Renderer](https://www.openui.com/docs/openui-lang/renderer) | **Prototype, feature-flagged** | Strong fit for component-bounded interfaces. Use only a Debo-owned allowlist, safe fallback and server-authorized typed actions. Verify npm package license/version before install. |
| Agent orchestration | [LangGraph JS](https://github.com/langchain-ai/langgraphjs) | **Keep as primary** | Matches existing ADR-0004 and supports graph-based agent flows. Re-check actual implementation and persistence before claiming production readiness. MIT license shown by upstream repository. |
| Model/retriever/tool integrations | [LangChain JS](https://github.com/langchain-ai/langchainjs) | **Add focused modules only as needed** | Reuse model/retriever adapters that reduce implementation effort. LangGraph can be used without LangChain; avoid layering abstractions without benefit. |
| Interactive conversation UI | [assistant-ui](https://github.com/assistant-ui/assistant-ui) | **Optional; verify current UI first** | MIT, composable React primitives. ADR-0006 already permits it when material. Avoid replacing existing AG-UI boundary or adding duplicate UI state layers. |
| External actions | [Composio](https://github.com/ComposioHQ/composio) | **Use existing selection** | Reuse connector work where actually implemented. Revalidate per-user authorization, credential tenancy and license for selected SDK/components. |
| Durable jobs | [Trigger.dev](https://github.com/triggerdotdev/trigger.dev) | **Keep accepted runtime** | AGENTS.md calls for Trigger.dev 4.x. Do not add Inngest, Temporal or BullMQ in parallel absent a measured gap and ADR. |
| UI and API regression | [Playwright](https://github.com/microsoft/playwright) | **Add/use for actual production paths** | Browser tests are essential for real login, logout, private routes, tenant isolation and persisted edits. Check whether the repo already has it before adding. |
| UI primitives | [shadcn/ui](https://github.com/shadcn-ui/ui), existing Radix/Tailwind | **Reuse existing design system** | Keep Debo tokens and accessible primitives. Do not generate a second parallel component library. |
| Schema validation | [Zod](https://github.com/colinhacks/zod) | **Use existing baseline** | Reuse schemas at UI, API, graph-state and tool boundaries rather than adding a duplicate validator. |
| Source document parsing | [Docling](https://github.com/docling-project/docling) | **Keep isolated Python worker** | Preserves document layout/OCR capabilities. Evaluate [MarkItDown](https://github.com/microsoft/markitdown) only if cheap format conversion is an uncovered need; not an automatic replacement. |
| Memory/retrieval | Existing [Supermemory](https://github.com/supermemoryai/supermemory) adapter; [pgvector](https://github.com/pgvector/pgvector) as possible fallback | **Keep provider abstraction; benchmark before fallback** | Neon remains canonical. Avoid dual-writing to a second vector system without evaluation data. |
| Observability/evals | OpenTelemetry + existing LangSmith + Sentry; [Langfuse](https://github.com/langfuse/langfuse) alternative | **Keep current baseline; evaluate only for a specific gap** | Multiple tracing systems can duplicate cost and leak sensitive prompts. Redact private memory and documents by default. |
| MCP | [Official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | **Keep standard protocol boundary** | Version and transport need to match ADR-0007 and actual host clients. Every MCP tool must authorize independently. |
| Browser automation | [Stagehand](https://github.com/browserbase/stagehand) | **Isolated worker only; evaluate** | Browser automation should not run in the edge web handler. Apply SSRF restrictions, egress allowlists and approval gates. |
| Agent harness patterns | [CowAgent](https://github.com/zhayujie/CowAgent) | **Adapt patterns; do not import whole app** | MIT per upstream README; Python-heavy local-agent architecture and powerful shell/browser tools do not fit safely inside Debo's TypeScript web app. |
| Source and dependency security | GitHub CodeQL, Semgrep, secret scanners and dependency audit | **Use minimum effective CI set** | Select tools based on current licensing, support and CI compatibility. Avoid overlapping noisy scanners that nobody triages. |

## Keep, prototype, defer, reject

- **Keep:** Better Auth, LangGraph JS, Neon/Drizzle, R2, current memory provider abstraction, Trigger.dev, MCP SDK, AG-UI, OpenTelemetry/LangSmith/Sentry and existing connector decisions, subject to evidence that the implementation matches the ADRs.
- **Prototype:** OpenUI Lang with an allowlisted component library; Playwright coverage if not already present; CowAgent-inspired typed planner/skill patterns implemented inside Debo.
- **Defer:** a full CowAgent deployment, arbitrary skill marketplace execution, extra graph database, additional scheduler, parallel agent frameworks, extra tracing platform, new chat framework or extra document converter until an actual gap is demonstrated.
- **Reject:** unbounded model-generated code execution; unreviewed remote installer execution; any component that treats model output or cookie presence as authorization; blanket installation of every listed project.

## Adoption gate checklist

For each dependency, record official repository/docs, exact version/tag/SHA, license and notices, current release and maintenance, runtime and peer compatibility, transitive dependency/security findings, tenant isolation model, test results, bundle/operational impact, cost, and rollback/exit strategy. Never claim an empirical performance improvement without a repeatable Debo benchmark.

## Sources

- https://www.openui.com/docs
- https://github.com/zhayujie/CowAgent
- https://github.com/langchain-ai/langgraphjs
- https://github.com/langchain-ai/langchainjs
- https://github.com/assistant-ui/assistant-ui
- https://github.com/ComposioHQ/composio
- https://github.com/triggerdotdev/trigger.dev
- https://github.com/microsoft/playwright
- https://github.com/shadcn-ui/ui
- https://github.com/colinhacks/zod
- https://github.com/docling-project/docling
- https://github.com/microsoft/markitdown
- https://github.com/pgvector/pgvector
- https://github.com/langfuse/langfuse
- https://github.com/modelcontextprotocol/typescript-sdk
- https://github.com/browserbase/stagehand
