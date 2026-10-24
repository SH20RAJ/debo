# Comprehensive Open Source (OSS) Integration Scorecard

**Evaluation Date:** October 25, 2026  
**Auditor:** Lead Engineering Agent & OSS Research Specialist  
**Methodology:** Research-Before-Architecture; strict compliance with `AGENTS.md` and ADR baselines.  
**Scoring Criteria:** 
- **Adopt**: Accepted as primary baseline; actively installed and wired.
- **Adapt**: Architectural pattern adopted; implemented internally to avoid unsafe runtime or language baggage.
- **Defer**: Evaluated; viable alternative kept on watchlist, but not currently installed.
- **Reject**: Incompatible with Debo's language baseline, multi-tenant security model, or license requirements.

---

## 1. Executive Summary & Architecture Baseline Alignment

Debo enforces a strict **Single-Responsibility Component Model**. To prevent dependency bloat, code drift, and conflicting runtime layers, Debo selects exactly one canonical technology per architectural domain. No second agent framework, workflow runner, vector database, or telemetry platform is added without an accepted Architecture Decision Record (ADR) backed by empirical benchmarks.

---

## 2. Comprehensive 18-Domain OSS Evaluation Matrix

The table below provides a rigorous evaluation of all 18 primary technology domains:

| # | Domain | Candidate & Primary Package | Evaluated Date | Upstream URL | License | Activity / Release Status | Runtime Support | Multi-Tenancy Fit | Operational Burden | Decision | Rationale & Trade-offs | Exit Strategy |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **1** | **Generative UI** | **OpenUI Lang** (`@openuidev/react-lang`) | 2026-10-25 | [openui.com](https://www.openui.com/) | MIT / Apache 2.0 | Active (Regular 2026 releases) | Node.js / React 19 Client | High; component allowlist enforced | Low; client renderer + server prompt | **PROTOTYPE (Feature Flag)** | Best-in-class streaming AST parser for generative React UI. Replaces markdown with interactive evidence cards and tables without raw HTML risk. | Disable feature flag; fall back cleanly to calm Markdown text renderer. |
| **2** | **Agent Orchestration** | **LangGraph JS** (`@langchain/langgraph`) | 2026-10-25 | [github.com/langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | MIT | Very Active (v0.2.x+ LTS) | TypeScript / Node.js / Bun | High; checkpoint state keyed by `workspaceId` | Low; library within `@debo/agent` | **ADOPT (Baseline)** | Satisfies ADR-0004. Provides deterministic cyclic state graphs, checkpointing, and `interrupt()` human approval gates without heavy runtime overhead. | StateGraph logic maps cleanly to pure state reducers or temporal workflows. |
| **3** | **Model Integrations** | **LangChain JS Core** (`@langchain/core`) | 2026-10-25 | [github.com/langchain-ai/langchainjs](https://github.com/langchain-ai/langchainjs) | MIT | Active (LTS maintenance) | TypeScript / Bun | High; pure message envelopes | Low; lightweight client adapters | **ADOPT (Selective)** | Provides standardized message formats (`BaseMessage`, `AIMessage`, `HumanMessage`) and model wrappers across OpenAI, Anthropic, and Ollama. | Standard fetch-based REST model calls. |
| **4** | **React AI Streaming** | **AI SDK** (`ai`) & **assistant-stream** | 2026-10-25 | [sdk.vercel.ai](https://sdk.vercel.ai) | Apache 2.0 | Very Active (v3.x / v4.x) | Next.js App Router / React 19 | High; server-sent event streams | Low; standard protocol | **ADOPT (Standard)** | Industry standard for streaming UI completions and tool call payloads into React 19 hooks (`useChat`, `readDataStream`). | Standard Web Streams API (`ReadableStream`). |
| **5** | **Chat UI Primitive** | **AG-UI Protocol** + **assistant-ui** | 2026-10-25 | [github.com/assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | MIT | Very Active | React 19 / Radix UI | High; decoupled presentation layer | Low; customizable UI primitives | **ADOPT (AG-UI Primary)** | Satisfies ADR-0006. AG-UI defines the protocol boundary; assistant-ui provides unstyled headless primitives styled via Debo's Tailwind tokens. | Custom React 19 component library in `@debo/ui`. |
| **6** | **Action Connectors** | **Composio** (`@composio/core`) | 2026-10-25 | [github.com/ComposioHQ/composio](https://github.com/ComposioHQ/composio) | Apache 2.0 | Active | Node.js / TypeScript | Medium; requires tenant credential wrapping | Moderate; external API key / OAuth | **ADOPT (Wrapped)** | Satisfies ADR-0008. Provides 100+ production SaaS integrations (GitHub, Slack, Google Drive) with structured schemas and managed auth. | Custom OpenAPI / MCP tool client wrappers. |
| **7** | **Durable Workflows** | **Trigger.dev** (`@trigger.dev/sdk`) | 2026-10-25 | [github.com/triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) | Apache 2.0 | Very Active (v4.x LTS) | Node.js / Bun Worker | High; tasks explicitly passed `workspaceId` | Moderate; runs in `apps/worker` | **ADOPT (v4.x Baseline)** | Satisfies ADR-0005. Code-first durable execution with real-time streaming, retries, and long sleep cycles without Temporal infrastructure complexity. | Inngest or BullMQ on Redis. |
| **8** | **Agent Traces & Evals**| **LangSmith** + **Langfuse** (Alternative) | 2026-10-25 | [langfuse.com](https://langfuse.com) / [smith.langchain.com](https://smith.langchain.com) | MIT (Langfuse) / Proprietary SaaS | Active | OpenTelemetry / Node.js | High; tenant tags attached to traces | Low-Moderate | **ADOPT (LangSmith Baseline)** | Satisfies ADR-0013. Seamless integration with LangGraph. Langfuse kept as active OSS self-host escape hatch if prompt privacy mandates change. | Native OpenTelemetry tracing to standard collector. |
| **9** | **E2E Browser Tests** | **Playwright** (`@playwright/test`) | 2026-10-25 | [github.com/microsoft/playwright](https://github.com/microsoft/playwright) | Apache 2.0 | Highly Active (Microsoft LTS) | Node.js CLI / CI | High; multi-browser session cookies | Moderate in CI (headless Chromium) | **ADOPT (Standard)** | Essential for authentic user verification: login flows, session cookie handling, BlockNote rich-text typing, and tenant cross-contamination checks. | Cypress or Puppeteer. |
| **10** | **UI Components** | **shadcn/ui** + **Radix UI** + **Tailwind v4**| 2026-10-25 | [ui.shadcn.com](https://ui.shadcn.com) | MIT | Very Active | React 19 / Web | High; pure accessible UI components | Zero; vendored code in `@debo/ui` | **ADOPT (Design Core)** | Provides accessible, unstyled primitives (Dialog, Popover, Dropdown, Tabs) styled with Debo's calm "Warm Paper" design system tokens. | Pure CSS / Radix primitives. |
| **11** | **Schema Validation** | **Zod** (`zod`) | 2026-10-25 | [github.com/colinhacks/zod](https://github.com/colinhacks/zod) | MIT | Highly Active (v3.24.x LTS) | Universal JS/TS | High; schema-level boundary enforcement | Zero; runtime library | **ADOPT (Core)** | Canonical validation library across all network boundaries, API routes, environment variables, tool inputs, and database schemas. | Valibot or ArkType. |
| **12** | **Vector Retrieval** | **Supermemory** + **pgvector** (Fallback) | 2026-10-25 | [github.com/supermemoryai/supermemory](https://github.com/supermemoryai/supermemory) | MIT | Active | TypeScript SDK / REST | High; scoped container IDs (`workspaceId`) | Low; hosted or containerized | **ADOPT (Behind Provider)** | Satisfies ADR-0003. Fast, memory-optimized associative retrieval. `pgvector` extension on Neon is preserved as instant zero-egress fallback. | Switch `MemoryProvider` implementation to Neon `pgvector`. |
| **13** | **Document Parsing** | **Docling** (Python Worker) | 2026-10-25 | [github.com/docling-project/docling](https://github.com/docling-project/docling) | MIT | Highly Active (IBM Research) | Python 3.12 (Isolated VPS Worker) | High; jobs isolated per workspace | Moderate; 4GB RAM VPS container | **ADOPT (Isolated Worker)** | Satisfies ADR-0011. Superior layout analysis, table structure extraction, and markdown export for complex academic/enterprise PDFs. | MarkItDown (Microsoft) or Unstructured. |
| **14** | **Observability** | **OpenTelemetry JS** + **Sentry** | 2026-10-25 | [opentelemetry.io](https://opentelemetry.io) | Apache 2.0 | Universal Standard | Node.js / Bun / Edge | High; tenant tags on span contexts | Low-Moderate | **ADOPT (Baseline)** | Satisfies ADR-0013. Vendor-neutral distributed tracing across HTTP requests, LangGraph node execution, and database queries with PII redaction. | Prometheus + Jaeger collector. |
| **15** | **Model Context Protocol**| **MCP TypeScript SDK** (`@modelcontextprotocol/sdk`) | 2026-10-25 | [github.com/modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT | Very Active (Anthropic Standard) | TypeScript / Node.js | High; authenticated via `authResolver` | Low; library in `@debo/mcp` | **ADOPT (Protocol Core)** | Satisfies ADR-0007. Official implementation of MCP 2026-07-28 protocol, exposing Debo memory to external agent hosts (Claude Desktop, Cursor). | Custom JSON-RPC 2.0 server over HTTP/SSE. |
| **16** | **Browser Agent** | **Stagehand** (`@browserbase/stagehand`) | 2026-10-25 | [github.com/browserbase/stagehand](https://github.com/browserbase/stagehand) | Apache 2.0 | Active | Node.js / Playwright | High; per-job isolated sessions | High; browser worker infrastructure | **EVALUATE / ISOLATED** | AI-native browser automation with natural language `act()`, `extract()`, and `observe()`. Must run in isolated VPS container with SSRF filtering. | Plain Playwright scripts or Browserbase cloud. |
| **17** | **Background Data Sync**| **Nango** (`@nangohq/frontend`) | 2026-10-25 | [github.com/NangoHQ/nango](https://github.com/NangoHQ/nango) | Elastic License 2.0 / MIT | Active | Node.js / Cloud | High; multi-tenant OAuth token manager | Moderate; external sync service | **ADOPT (Connectors)** | Satisfies ADR-0008. Reliable continuous data sync and continuous OAuth token refresh for external sources (Google Drive, Notion). | Custom OAuth token refresh loop in Trigger.dev. |
| **18** | **Security Scanning** | **Semgrep** + **GitHub CodeQL** + **Bun Audit**| 2026-10-25 | [github.com/semgrep/semgrep](https://github.com/semgrep/semgrep) | LGPL / Apache 2.0 (Rules) | Highly Active | CI / CLI | High; repository-wide scan | Low in CI | **ADOPT (CI Gate)** | Static analysis for AST-level security vulnerabilities, SQL injection, path traversal, hardcoded secrets, and vulnerable dependencies. | Trivy or Snyk. |

---

## 3. Rejected & Deferred Candidates

To maintain documentation integrity, the following popular open-source packages were explicitly evaluated and rejected or deferred:

1. **CowAgent (`zhayujie/CowAgent`) [REJECT AS RUNTIME, ADAPT AS PATTERN]**:
   - *Reason*: Monolithic Python architecture; requires unrestricted local operating system shell access (`bash -c`), posing severe RCE and cross-tenant leakage hazards in multi-tenant cloud environments.
   - *Resolution*: Adapted its planner, skill manifest (`SKILL.md`), and layered memory patterns directly into Debo's TypeScript LangGraph JS and Trigger.dev architecture.
2. **wandb/openui (`github.com/wandb/openui`) [REJECT]**:
   - *Reason*: Emits unconstrained raw HTML, CSS, and JSX intended for prototype web generation, introducing massive XSS and layout-breaking risks inside a private chat stream.
   - *Resolution*: Selected modern OpenUI Lang (`thesysdev`) with closed component allowlists.
3. **Temporal.io [DEFER / REJECT]**:
   - *Reason*: Excessive operational complexity (requires managing Cassandra/PostgreSQL cluster, temporal server daemons, and gRPC workers).
   - *Resolution*: Trigger.dev 4.x provides zero-overhead code-first workflows directly in TypeScript.
4. **BullMQ / Redis [REJECT AS WORKFLOW ENGINE]**:
   - *Reason*: Simple queue semantics lack durable execution graphs, time travel, step checkpointing, and execution visualization required for long-running AI workflows.
5. **ChromaDB / Milvus / Qdrant [REJECT AS EXTRA DATABASE]**:
   - *Reason*: Adding a dedicated vector database cluster introduces substantial hosting overhead and synchronization complexity.
   - *Resolution*: Neon PostgreSQL native `pgvector` extension and Supermemory container abstraction satisfy all recall requirements without extra infrastructure.

---

## 4. Adoption Gate Checklist

Before any candidate transitions from `PROTOTYPE` or `EVALUATE` to fully accepted production code:
- [ ] Inspect upstream repository commit frequency (must have activity within 90 days).
- [ ] Confirm permissive license (MIT, Apache 2.0, BSD-2/3, ISC).
- [ ] Verify zero high/critical severity CVEs in `npm audit` / `bun audit`.
- [ ] Verify clean TypeScript definitions without implicit `any` leaks.
- [ ] Pass 100% of tenant boundary isolation fuzzing tests.
- [ ] Record exact version and git commit SHA in `docs/engineering/dependencies.md`.
- [ ] Implement and verify isolated rollback / exit strategy.

---

## 5. Summary of Primary Architectural Selections

- **Core Web Application**: Next.js 16 (App Router) + React 19 + Better Auth 1.7.7
- **Database & State**: Neon Serverless PostgreSQL + Drizzle ORM
- **Object Storage**: Cloudflare R2 (`@aws-sdk/client-s3`)
- **Agent Reasoning**: LangGraph JS (`@langchain/langgraph`)
- **Background Workflows**: Trigger.dev 4.x (`@trigger.dev/sdk`)
- **Document Worker**: Docling (Python 3.12 isolated worker)
- **External Protocol**: Model Context Protocol (MCP 2026-07-28)
- **Generative UI (Evaluating)**: OpenUI Lang (`@openuidev/react-lang` behind feature flag)
