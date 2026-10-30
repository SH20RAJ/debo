# Comprehensive Open Source (OSS) Integration Scorecard

**Evaluation Date:** October 29, 2026  
**Auditor:** Lead Engineering Agent & OSS Research Specialist  
**Methodology:** Research-Before-Architecture; strict compliance with `AGENTS.md` and ADR baselines.  
**Decision vocabulary (architecture, not runtime verification):** 
- **Adopt**: Accepted architectural baseline under an ADR; this does not prove direct declaration, source wiring, tests, or production verification.
- **Adapt**: Architectural pattern implemented internally; a custom adapter is not equivalent to an official SDK or a complete production integration.
- **Defer**: Evaluated but not accepted or installed as a direct runtime dependency.
- **Reject**: Incompatible with Debo's language baseline, multi-tenant security model, or license requirements.

---

## 1. Executive Summary & Architecture Baseline Alignment

Debo enforces a strict **Single-Responsibility Component Model**. To prevent dependency bloat, code drift, and conflicting runtime layers, Debo selects exactly one canonical technology per architectural domain. No second agent framework, workflow runner, vector database, or telemetry platform is added without an accepted Architecture Decision Record (ADR) backed by empirical benchmarks.

**Implementation evidence warning (2026-10-29):** this scorecard records architectural choices and candidates, not a complete runtime inventory. Workspace manifests, `bun.lock`, source imports, executed tests, and production evidence must be checked separately. A lockfile occurrence alone is not a direct dependency, and an Adopt decision does not mean end-to-end integration is complete.

The current repository evidence for high-risk integrations is summarized in Section 2A and cross-referenced with `docs/engineering/dependencies.md`.

---

## 2. Comprehensive 18-Domain OSS Evaluation Matrix

The table below provides a rigorous evaluation of all 18 primary technology domains:

| # | Domain | Candidate & Primary Package | Evaluated Date | Upstream URL | License | Activity / Release Status | Runtime Support | Multi-Tenancy Fit | Operational Burden | Decision | Rationale & Trade-offs | Exit Strategy |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **1** | **Generative UI** | **OpenUI Lang** (`@openuidev/react-lang`) | 2026-10-29 | [openui.com](https://www.openui.com/) | MIT / Apache 2.0 | Upstream candidate; package absent from workspace manifests and lockfile | Node.js / React 19 Client | Official runtime not integrated; Debo-owned renderer remains opt-in | Low-Medium; bounded client renderer + security review | **DEFER (ADR-0018 proposed)** | The current repository uses Debo-owned renderer code, not the official OpenUI Lang runtime. Keep it disabled/opt-in until a bounded POC passes compatibility, license, security, adversarial-test, and reproducible-build gates. | Disable feature flag; fall back cleanly to calm Markdown text renderer. |
| **2** | **Agent Orchestration** | **LangGraph JS** (`@langchain/langgraph`) | 2026-10-29 | [github.com/langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | MIT | Manifest `^1.4.19`; lockfile resolves `1.4.19` (repository pin, not an upstream latest claim) | TypeScript / Node.js / Bun | Native durable tenant-bound Neon saver not implemented; production resolver fails closed | Low; library within `@debo/agent` | **ADOPT (Runtime; durability incomplete)** | Satisfies ADR-0004 as the selected graph runtime. LangGraph exposes checkpoint and interrupt APIs, but Debo's native durable tenant-bound Neon saver and wired approval lifecycle are not implemented. Do not infer production durability from library capabilities. | StateGraph logic maps cleanly to pure state reducers or temporal workflows. |
| **3** | **Model Integrations** | **LangChain JS Core** (`@langchain/core`) | 2026-10-29 | [github.com/langchain-ai/langchainjs](https://github.com/langchain-ai/langchainjs) | MIT | Manifest `^1.2.14`; lockfile entry present | TypeScript / Bun | No direct import was found in inspected agent source; package is a LangGraph peer, while model-backed reasoning and provider failover remain unestablished | Low; lightweight core package | **ADOPT (Selective; model integration incomplete)** | Provides message/model abstractions, but the current reason node emits deterministic retrieved excerpts. The package declaration does not establish genuine model-backed synthesis or provider failover. | Standard fetch-based REST model calls. |
| **4** | **React AI Streaming** | **AI SDK** (`ai`) & **assistant-stream** | 2026-10-29 | [sdk.vercel.ai](https://sdk.vercel.ai) | Apache 2.0 | `ai` appears in the lockfile but is not directly declared in workspace manifests; `assistant-stream` is absent | Next.js App Router / React 19 | Current routes do not establish `useChat` / `readDataStream` integration | Low; standard protocol | **DEFER (direct integration absent)** | Do not treat a lockfile occurrence as direct dependency or proof of AI SDK streaming integration. Verify the actual route and browser path before marking this domain integrated. | Standard Web Streams API (`ReadableStream`). |
| **5** | **Chat UI Primitive** | **AG-UI Protocol** + **assistant-ui** | 2026-10-29 | [github.com/assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | MIT | AG-UI is the accepted protocol target; `assistant-ui` is absent from workspace manifests and lockfile | React 19 / Radix UI | Debo-owned presentation components are used; official assistant-ui primitives are not integrated | Low; custom UI is owned by Debo | **ADOPT (AG-UI Primary; assistant-ui optional/absent)** | Satisfies ADR-0006 for the protocol boundary. The ADR makes assistant-ui optional; do not describe it as installed or wired. | Custom React 19 component library in `@debo/ui`. |
| **6** | **Action Connectors** | **Composio** (`@composio/core`) | 2026-10-29 | [github.com/ComposioHQ/composio](https://github.com/ComposioHQ/composio) | Apache 2.0 | Official package absent from workspace manifests and lockfile; custom REST adapter source exists | Node.js / TypeScript | Tenant credential isolation and end-to-end provider actions unverified | Moderate; external API / OAuth boundary | **ADOPT (ADR target; custom adapter only)** | ADR-0008 selects Composio as the target platform, but the current custom adapter is not proof of official SDK integration or working production actions. | Official Composio integration after accepted implementation and verification. |
| **7** | **Durable Workflows** | **Trigger.dev** (`@trigger.dev/sdk`) | 2026-10-29 | [github.com/triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) | Apache 2.0 | Manifest `^4.7.2`; lockfile entry present | Node.js / Bun Worker | Workflow source exists; durable retries, schedules, and task execution not production-verified | Moderate; runs in `apps/worker` | **ADOPT (v4.x target; runtime unverified)** | Satisfies ADR-0005 as the selected workflow runtime. The declared SDK and source files do not establish deployed durable execution, retries, or schedules. | Inngest or BullMQ on Redis. |
| **8** | **Agent Traces & Evals** | **LangSmith** + **Langfuse** (Alternative) | 2026-10-29 | [langfuse.com](https://langfuse.com) / [smith.langchain.com](https://smith.langchain.com) | MIT (Langfuse) / Proprietary SaaS | No direct workspace declaration for either; a `langsmith` lockfile occurrence is not integration evidence | OpenTelemetry / Node.js | End-to-end traces, tenant tags, and evaluation datasets unverified | Low-Moderate | **ADOPT (ADR target; not wired)** | ADR-0013 selects LangSmith, but current manifests do not directly declare LangSmith/Langfuse and no production trace/evaluation path is verified. | Native OpenTelemetry tracing to standard collector. |
| **9** | **E2E Browser Tests** | **Playwright** (`@playwright/test`) | 2026-10-29 | [github.com/microsoft/playwright](https://github.com/microsoft/playwright) | Apache 2.0 | `@playwright/test` appears only as optional-peer metadata under Next.js in `bun.lock`; no resolved package entry or direct workspace declaration exists | Node.js CLI / CI | Browser suite not executed; login and tenant-isolation journeys unverified | Moderate in CI (headless Chromium) | **ADOPT (target; suite unverified)** | Browser testing is a required verification gate, but a lockfile occurrence does not prove a runnable suite or passing browser checks. | Cypress or Puppeteer. |
| **10** | **UI Components** | **shadcn/ui** + **Radix UI** + **Tailwind v4**| 2026-10-25 | [ui.shadcn.com](https://ui.shadcn.com) | MIT | Very Active | React 19 / Web | High; pure accessible UI components | Zero; vendored code in `@debo/ui` | **ADOPT (Design Core)** | Provides accessible, unstyled primitives (Dialog, Popover, Dropdown, Tabs) styled with Debo's calm "Warm Paper" design system tokens. | Pure CSS / Radix primitives. |
| **11** | **Schema Validation** | **Zod** (`zod`) | 2026-10-25 | [github.com/colinhacks/zod](https://github.com/colinhacks/zod) | MIT | Highly Active (v3.24.x LTS) | Universal JS/TS | High; schema-level boundary enforcement | Zero; runtime library | **ADOPT (Core)** | Canonical validation library across all network boundaries, API routes, environment variables, tool inputs, and database schemas. | Valibot or ArkType. |
| **12** | **Vector Retrieval** | **Supermemory** + **pgvector** (Fallback) | 2026-10-29 | [github.com/supermemoryai/supermemory](https://github.com/supermemoryai/supermemory) | MIT | Custom REST adapter; official SDK absent; pgvector fallback not established | TypeScript SDK / REST | Tenant isolation and provider behavior require end-to-end verification | Low; hosted or containerized | **ADOPT (behind provider; integration incomplete)** | Satisfies ADR-0003 as the provider abstraction target. Custom REST calls do not establish complete retrieval/indexing or erasure, and the documented pgvector fallback is not verified as configured. | Switch `MemoryProvider` to a tested Neon pgvector implementation if accepted and implemented. |
| **13** | **Document Parsing** | **Docling** (Python Worker) | 2026-10-25 | [github.com/docling-project/docling](https://github.com/docling-project/docling) | MIT | Highly Active (IBM Research) | Python 3.12 (Isolated VPS Worker) | High; jobs isolated per workspace | Moderate; 4GB RAM VPS container | **ADOPT (Isolated Worker)** | Satisfies ADR-0011. Superior layout analysis, table structure extraction, and markdown export for complex academic/enterprise PDFs. | MarkItDown (Microsoft) or Unstructured. |
| **14** | **Observability** | **OpenTelemetry JS** + **Sentry** | 2026-10-29 | [opentelemetry.io](https://opentelemetry.io) | Apache 2.0 | `@opentelemetry/api` appears in the lockfile but is not directly declared; Sentry packages are absent | Node.js / Bun / Edge | Production instrumentation, PII redaction, and error reporting unverified | Low-Moderate | **ADOPT (ADR target; instrumentation incomplete)** | ADR-0013 defines the target stack; current manifests and source evidence do not establish production OTel instrumentation or Sentry reporting. | Prometheus + Jaeger collector. |
| **15** | **Model Context Protocol** | **MCP TypeScript SDK v2** (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`) | 2026-10-29 | [github.com/modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT | Required by ADR-0007; both v2 packages absent from manifests and lockfile | TypeScript / Node.js | Current custom JSON-RPC transport is not the accepted SDK-based implementation | Low; dedicated adapter boundary | **MIGRATION REQUIRED (not integrated)** | ADR-0007 and the normative spec require MCP 2026-07-28, official SDK v2, Streamable HTTP, and stdio. The current custom server must not be counted as official SDK integration. | Migrate to official SDK v2 and retain only spec-compliant adapter boundaries. |
| **16** | **Browser Agent** | **Stagehand** (`@browserbase/stagehand`) | 2026-10-25 | [github.com/browserbase/stagehand](https://github.com/browserbase/stagehand) | Apache 2.0 | Active | Node.js / Playwright | High; per-job isolated sessions | High; browser worker infrastructure | **EVALUATE / ISOLATED** | AI-native browser automation with natural language `act()`, `extract()`, and `observe()`. Must run in isolated VPS container with SSRF filtering. | Plain Playwright scripts or Browserbase cloud. |
| **17** | **Background Data Sync** | **Nango** (official SDK / sync platform) | 2026-10-29 | [github.com/NangoHQ/nango](https://github.com/NangoHQ/nango) | Elastic License 2.0 / MIT | Official Nango package absent from manifests and lockfile; custom REST adapter source exists | Node.js / Cloud | Durable multi-tenant sync and provider token lifecycle unverified | Moderate; external sync service | **ADOPT (ADR target; sync unverified)** | ADR-0008 selects Nango for continuous synchronization where required. The custom adapter is not proof of official SDK integration or reliable production sync. | Custom OAuth token refresh loop in Trigger.dev. |
| **18** | **Security Scanning** | **Semgrep** + **GitHub CodeQL** + **Bun Audit** | 2026-10-29 | [github.com/semgrep/semgrep](https://github.com/semgrep/semgrep) | LGPL / Apache 2.0 (Rules) | No dedicated security-scanning workflow is present in the inspected `.github/workflows` directory | CI / CLI | Repository-wide scan is not evidenced as an enforced CI gate | Low in CI | **PLANNED (CI gate not evidenced)** | Static analysis is a desired release control, but the current workflow inventory only contains build/test and documentation checks; no Semgrep/CodeQL/Bun-audit gate is evidenced. | Trivy or Snyk. |

---


## 2A. Current repository implementation evidence (2026-10-30)

This inventory is based on all workspace `package.json` files, `bun.lock`, inspected source, accepted ADRs, and available verification evidence. It separates direct declaration, lockfile occurrence, source use, end-to-end integration, executed tests, and production verification.

| Technology | Declaration / lockfile evidence | Source and runtime evidence | Verification |
|---|---|---|---|
| LangGraph JS | Direct `^1.4.19`; lockfile resolves `1.4.19` | Imported/used by the agent graph; native durable tenant-bound Neon saver is not implemented and production resolution fails closed | Tests not run; production durability not verified |
| Better Auth | Direct `^1.7.7` in auth/web workspaces; lockfile present | Imported; custom session resolver reads the incoming cookie value as a raw DB token instead of using Better Auth session verification; signed-cookie compatibility needs integration tests | Tests not run; authentication end-to-end unverified |
| MCP SDK v2 | Required by ADR-0007; server/client packages absent from manifests and lockfile | Custom MCP/JSON-RPC implementation remains | SDK migration and protocol/security tests outstanding |
| OpenUI Lang / assistant-ui / CopilotKit | Absent from manifests and lockfile | Debo-owned renderer is custom and opt-in; ADR-0018 remains proposed | Bounded compatibility/license/security POC and adversarial/build gates not passed |
| Composio / Nango / Supermemory | Official SDK packages absent; custom adapters are present | Real provider operations and durable sync are not established by adapter source alone | End-to-end provider tests not run |
| LangSmith / Langfuse / OpenTelemetry / Sentry | No direct workspace declarations for the target observability stack; lockfile occurrences alone are insufficient; Sentry absent | Production tracing, tenant-safe PII redaction, error reporting, and retrieval evaluations unverified | Tests/evaluations not run |
| Playwright / security scanners | `@playwright/test` appears only as Next.js optional-peer metadata; no resolved package entry or direct workspace declaration; no dedicated Semgrep/CodeQL/Bun-audit workflow found | Browser/security suites are not evidenced as executed/enforced | No browser/security gate pass recorded |
| Trigger.dev | Direct `^4.7.2`; lockfile present | Workflow source exists; durable scheduling/retries and production task execution unverified | Tests not run |
| AWS S3 SDK / R2 | Direct S3 SDK declarations and lockfile entries present | Storage adapter exists; full tenant-bound lifecycle and erasure not verified | Integration tests not run |
| Docling / FastAPI / Pydantic | Declared in `apps/document-worker/requirements.txt` | Worker source exists; dependency resolution and end-to-end document pipeline unverified | Python tests not run |

Do not interpret an Adopt decision, a package manifest entry, or a lockfile occurrence as proof of a production integration. The current dependency registry at `docs/engineering/dependencies.md` remains the cross-reference for the broader workspace inventory.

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
