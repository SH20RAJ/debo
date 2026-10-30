# Dependency Management & Registry

This registry records accepted architecture choices separately from the dependencies actually declared and locked by Debo. It is **not** a substitute for workspace `package.json` files or `bun.lock`: those files determine the dependency graph. A research/ADR selection or a lockfile occurrence alone does not prove direct declaration, runtime integration, or production verification.

No dependency may be added without an accepted ADR (or a change to an already accepted ADR), license/version review, an update to this registry, and reproducible install/test/build evidence.

## 1. Accepted baselines versus current repository evidence

| Domain / package | Accepted baseline | Current manifest and lockfile evidence on audited `main` | Source / integration assessment | Verification status |
|---|---|---|---|---|
| LangGraph JS — `@langchain/langgraph` | Accepted agent runtime (ADR-0004 / `AGENTS.md`) | Direct declaration `^1.4.19` in `packages/agent/package.json`; lockfile entry present | Imported/used by the agent graph. Native durable, tenant-bound Neon checkpointing is not established; the custom snapshot adapter is not a native LangGraph saver. | Repository tests and production behavior not verified. |
| LangChain Core — `@langchain/core` | Selective model/message integration and LangGraph peer | Direct declaration `^1.2.14` in `packages/agent/package.json`; lockfile entry present | No direct `@langchain/core` import was found in the inspected `packages/agent/src` files; it is present as a peer required by LangGraph. The reason node remains deterministic excerpt assembly, not model-backed synthesis. | Model/retrieval/citation evaluations not run. |
| Trigger.dev — `@trigger.dev/sdk` | Trigger.dev 4.x (ADR-0005 / `AGENTS.md`) | Direct declaration `^4.7.2` in `packages/workflows/package.json`; lockfile entry present | Workflow source exists; durable retries, schedules, and end-to-end task execution are not production-verified. | Tests not run. |
| Better Auth — `better-auth`, `@better-auth/api-key` | Better Auth as session/auth authority | Both declare `^1.7.7` in auth/web workspace manifests; lockfile entries present | Imported. Debo has a custom workspace-scoped API-key service. The built-in user-owned API-key CRUD route family is blocked before Better Auth dispatch by `isDisabledBetterAuthApiKeyPluginRoute`; regression coverage exists. | Auth migration/adapter compatibility and end-to-end flows remain unverified. |
| Next.js / React / BlockNote | Next.js App Router, React 19, BlockNote editor | `next ^16.3.8`, `react/react-dom ^19.3.0`, BlockNote packages `^0.55.0` in `apps/web/package.json`; lockfile entries present | Imported and used by the web app. | Browser journeys and production deployment not verified. |
| Drizzle / Neon | Neon PostgreSQL + Drizzle as canonical business-state store | `drizzle-orm ^0.39.3` in auth/db; `@neondatabase/serverless ^0.10.4`; `drizzle-kit ^0.30.5`; lockfile entries present | Imported and used. Schema/migration parity and atomic concurrency behavior still need repository and PostgreSQL tests. | Install, migration, integration, and production verification not run. |
| Zod | Runtime boundary validation | `^3.24.1` in agent/workflows/UI manifests; lockfile entry present | Imported/used at multiple boundaries. | Whole-project typecheck/tests not run. |
| AWS S3 SDK / R2 — `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | S3-compatible client for Cloudflare R2 | Both directly declared as `^3.750.0` in `packages/storage/package.json`; lockfile entries present | Storage adapter source exists; custom adapter presence is not proof of complete R2 lifecycle, signed-URL, tenant-isolation, or erasure integration. | Storage integration tests and production verification not run. |
| Docling / FastAPI / Pydantic | Isolated Python document worker | `apps/document-worker/requirements.txt` declares `docling>=2.140.0`, FastAPI, Pydantic, Uvicorn, and supporting packages | Worker source exists; dependency resolution and document pipeline are not verified in this run. | Python tests not run. |
| MCP SDK v2 — `@modelcontextprotocol/server`, `@modelcontextprotocol/client` | **Accepted and required by ADR-0007**; MCP 2026-07-28, Streamable HTTP + stdio | Neither package is directly declared in inspected workspace manifests; neither appears in `bun.lock`. The historical `@modelcontextprotocol/sdk` v1 row was stale. | Debo currently uses a custom MCP/JSON-RPC implementation. It is not the accepted SDK-based transport and must not be counted as complete protocol integration. | Migration and official-client protocol/security tests remain outstanding; no dependency added. |
| Supermemory SDK — `@supermemory/client` | Supermemory behind Debo's `MemoryProvider` abstraction | Not directly declared in inspected workspace manifests; no lockfile entry | A custom REST adapter exists. It is not evidence of a fully verified official SDK integration, provider consistency, or multi-store deletion. | End-to-end provider and privacy tests not run. |
| Composio — `@composio/core` | Composio as the action integration layer (accepted connector architecture) | Not directly declared in `packages/connectors/package.json`; no lockfile entry | Custom adapter/source exists; real authenticated actions, tenant binding, idempotency, and ambiguous-outcome recovery remain unverified. | End-to-end integration tests not run. |
| Nango — `@nangohq/frontend` | Nango where durable connector sync is required | Not directly declared in `packages/connectors/package.json`; no lockfile entry | Custom adapter/source exists; durable sync and token lifecycle are not verified. | End-to-end integration tests not run. |
| OpenUI Lang — `@openuidev/react-lang` | Evaluated/feature-flagged prototype only; subject to ADR-0018 and security gates | Not directly declared in manifests; no lockfile entry | Debo-owned renderer remains opt-in. No OpenUI POC is counted as complete. | Compatibility/license/security review, adversarial tests, and reproducible gates remain outstanding. |
| CopilotKit / assistant-ui | Not the current selected Debo presentation implementation; no accepted change authorizes adding them | Not directly declared; no lockfile entries | Absent. Debo-owned UI components and AG-UI are used instead. | Not integrated or production verified. |
| OpenTelemetry — `@opentelemetry/api` | Required observability baseline in `AGENTS.md` / ADR-0013 | Appears in `bun.lock`; direct declaration in inspected workspace manifests is not established | Lockfile presence is not proof of initialized instrumentation, trace propagation, redaction, or end-to-end telemetry. | Production tracing not verified. |
| LangSmith | Accepted tracing/evaluation baseline in architecture | Direct workspace declaration not established by inspected manifests/lockfile evidence | End-to-end tracing and measured evaluations are not established. | Not verified. |
| Sentry — `@sentry/nextjs` | Required observability target in `AGENTS.md` / ADR-0013 | No lockfile entry; not directly declared | Production error-reporting integration is absent/unverified. | Not integrated or production verified. |
| Playwright — `@playwright/test` | Accepted browser-testing approach in research/scorecard | Appears only as optional-peer metadata under Next.js in `bun.lock`; no resolved package entry or direct workspace declaration | No Playwright runtime or runnable browser suite is established. | Browser suite not executed. |
| Stagehand — `@browserbase/stagehand` | Evaluate/isolated only; no unsafe browser runtime by default | Not directly declared in inspected manifests; no lockfile entry | Real runtime remains absent/disabled; custom simulations must not be counted as integration. | Not integrated or production verified. |

## 2. Dependency inclusion and promotion checklist

Before adding or promoting a dependency:

- [ ] Align with `AGENTS.md`, architecture boundaries, accepted ADRs, and normative contracts.
- [ ] Verify the current upstream release, exact version, license, maintenance, and relevant security advisories from primary sources.
- [ ] Declare it in the correct workspace manifest and update `bun.lock`; never treat a transitive/peer lockfile entry as a direct dependency.
- [ ] Record the actual manifest range and resolved lockfile version separately.
- [ ] Demonstrate source imports and real runtime integration; a custom adapter or synthetic fallback is not proof of official SDK integration.
- [ ] Add tests for failure modes, authentication, tenant isolation, and provider ambiguity.
- [ ] Run frozen-lockfile installation, relevant tests, typecheck, lint, build, and required integration/browser gates.
- [ ] Record actual commit SHAs and evidence in `PROJECT_STATUS.md`; never mark a dependency production-verified without reproducible evidence.

## 3. Audit note — 2026-10-29

The prior registry mixed stale version ranges with packages that were not declared in current workspace manifests. This revision separates accepted architectural choices from the actual dependency graph and the status of runtime integration. It does **not** add or approve any dependency by itself. The prescribed Bun environment and repository test gates were unavailable during this audit, so all end-to-end and production-verification claims remain unverified.
