## 2026-10-29 — Fail closed when the plan quota input is missing

- **Audited live `main` at start:** `7ffb8dbc3d3b3f55948e936a9e5d05e454523262`. **Implementation commit pushed directly to `main`:** [`b6ea235749537258b4c168941b6efa5d1a19795d`](https://github.com/SH20RAJ/debo/commit/b6ea235749537258b4c168941b6efa5d1a19795d). This is the exact code-bearing main tip after the implementation change and before this audit-record follow-up.
- **Finding (source-level; not runtime-reproduced):** the previous hardening rejected unknown plan strings, but `getPlanQuotas(plan: PlanType = 'free')` still converted an explicit runtime `undefined` into `free` before `isPlanType` could reject it. `assertPlanLimit` and `assertPlanFeature` inherit that behavior. This contradicted ADR-0017 and the normative plans specification requiring missing persisted tiers to fail closed.
- **Fix:** removed the implicit default from `getPlanQuotas`; runtime `undefined` now reaches the existing validator and is rejected. The intentional Free default remains only at the workspace-creation service boundary. Added regression assertions for missing plan values through `getPlanQuotas`, `assertPlanLimit`, and `assertPlanFeature`; clarified the normative plan specification. No dependency was added.
- **Regression evidence:** the implementation diff and test source were re-fetched from live `main`. Tests were authored but **NOT RUN**. Source assertions are not repository test passes.
- **Environment and gates:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; prescribed Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client, and Docker are unavailable. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, typecheck, lint, build, database/browser/security integration tests, and deployment verification are **NOT RUN**.
- **Current-head GitHub evidence for the implementation SHA:** combined status entries `0`; check runs `0`; workflow runs `0`. The last recorded workflow-dispatch attempt was rejected with HTTP 422 because GitHub Actions was disabled for the connected account; no dispatch was repeated here. CI success is **not established**.
- **Whole-project estimates:** implementation completion **48–51%**; production readiness **0–1%**. These are low-confidence engineering estimates, not measured metrics. This closes a narrow fail-closed helper gap; it does not establish production readiness.
- **Have all listed libraries been completely utilized? No.** Root/workspace manifests and `bun.lock` declare and source imports show Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, AWS S3/R2, and Docling/FastAPI/Pydantic; end-to-end integration, executed tests, and production verification remain unestablished. The official MCP SDK v2 is absent despite accepted ADR-0007; Supermemory/Composio/Nango use custom adapters without end-to-end production evidence; OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains disabled/absent; Sentry is absent from the inspected lockfile; Playwright appears in the lockfile but a direct workspace dependency is not established.
- **Open blockers:** restore verifiable GitHub Actions execution and required-check enforcement; accepted MCP SDK v2 migration; atomic OAuth refresh rotation; Better Auth/Drizzle compatibility and auth migration parity; API-key quota concurrency and workspace provisioning recovery; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and measured citation/retrieval evaluations; durable journal-to-Supermemory reconciliation; complete multi-store privacy export/erasure; genuine provider integrations, observability, and reproducible release gates.
- No secrets were added, no live database/provider was contacted, and nothing was deployed.

---

## 2026-10-29 — Fail closed on unknown or missing workspace plan tiers

- Reviewed live main at base 39d533d0479b7743bea510f0fdced32324795b59, including ADR-0017, the normative plan/security specifications, API-key and workspace services, and their regression tests.
- Finding: plan quota lookup silently mapped unknown runtime tiers to Free, while API-key creation/rotation and member invitation did not consistently validate the canonical persisted plan. This contradicted the fail-closed plan contract.
- Implementation commit: [2517fa67102c9e4d5e8ffe134b7cf7d7ab5f142a](https://github.com/SH20RAJ/debo/commit/2517fa67102c9e4d5e8ffe134b7cf7d7ab5f142a). Centralized the runtime tier predicate, rejected unknown values in quota lookup, added guards to workspace creation/invitation and API-key creation/rotation, and added regression tests plus a normative spec statement.
- Tests were authored but **NOT RUN**. Bun 1.4.2, local checkout, node_modules, PostgreSQL client, and Docker are unavailable; installation, test, typecheck, lint, build, integration, and deployment gates remain **NOT RUN**. Current-head status/check/workflow results are empty; live main metadata reports branch protection off. No pass is inferred.
- Whole-project estimates: implementation **47–50%**, production readiness **0–1%**; both are low-confidence estimates. **Have all listed libraries been completely utilized? No.**
- Remaining production blockers include CI execution/enforcement, accepted MCP SDK v2 migration, OAuth refresh atomicity, auth/migration compatibility, API-key quota concurrency, approval/execution lifecycle, durable tenant-bound checkpointing, measured model/citation evaluations, memory reconciliation, complete multi-store privacy operations, real provider integrations/observability, and reproducible release verification.

---

## 2026-10-29 — Reconcile the system overview with the accepted MCP transport

- **Audited live `main` at start:** `2babf0ce222f71ecaa85379720b2a54e9fbf9fd0`.
- **Finding (documentation contradiction):** `docs/architecture/system-overview.md` still described the MCP service as SSE/HTTP and claimed remote MCP clients maintain persistent SSE connections. That conflicts with `AGENTS.md`, accepted ADR-0007, `docs/specs/mcp-spec.md`, and `docs/contracts/mcp.md`, which select MCP 2026-07-28, Streamable HTTP for remote access, and stdio for local process integration; legacy HTTP+SSE must not be the primary transport.
- **Fix:** aligned the service target, deployable matrix, and protocol-lifecycle rationale with the accepted transport baseline. The separate web/AG-UI SSE flow is unchanged. No application code or dependency changed.
- **Verification:** fetched the current branch ref and relevant documents; exact-text assertions confirmed all three stale MCP-specific phrases were replaced while the unrelated AG-UI SSE reference remained. This is documentation/source inspection, not a repository test pass. The docs workflow and all runtime gates remain unexecuted; current-head GitHub status/check/workflow queries returned no runs/checks, and the existing audit ledger records that a previous workflow dispatch was rejected because Actions was disabled.
- **Whole-project estimates:** implementation completion **46–49%**; production readiness **0–1%**. Low-confidence estimates, not measured metrics. This documentation correction reduces architecture drift but does not implement the accepted MCP SDK migration or add verified runtime capability.
- **Have all listed libraries been completely utilized? No.** The official MCP SDK v2 remains absent and the custom server still uses the legacy initialization handshake. Major end-to-end integrations and production verification remain unestablished.
- **Open blockers:** restore verifiable CI execution and required-check enforcement; implement the accepted official MCP SDK v2 / modern protocol with tests; atomic OAuth refresh rotation; Better Auth/Drizzle and migration parity; API-key quota concurrency; workspace provisioning recovery; server-owned approval issuance/atomic consumption/idempotent execution and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and measured citation/retrieval evaluations; durable journal-to-Supermemory reconciliation; complete multi-store privacy export/erasure; genuine provider integrations, observability, and reproducible release gates.
- No live database/provider was contacted and nothing was deployed.

---

## 2026-10-29 — Pin CI actions to immutable commit SHAs

- **Audited live `main` at start:** `9ba906487a068ae0ec4a23aab69abedcb7d43f90`. **Workflow-hardening implementation commit pushed directly to `main`:** [`ba772d4d3b4fc0bad5892e2e6cf18c54485e3306`](https://github.com/SH20RAJ/debo/commit/ba772d4d3b4fc0bad5892e2e6cf18c54485e3306). This was the exact live main SHA immediately after the code push and before this audit-ledger update.
- **Finding (supply-chain/release-control risk; no exploit reproduced):** `.github/workflows/build-test.yml` and `.github/workflows/docs-check.yml` referenced actions through mutable major-version tags. `docs-check.yml` also lacked an explicit least-privilege `permissions` declaration. With main reported unprotected and no successful checks recorded, the repository had no demonstrated release enforcement.
- **Fix:** pinned `actions/checkout` to `11d5960a326750d5838078e36cf38b85af677262` (upstream `v4` ref), `oven-sh/setup-bun` to `0c5077e51419868618aeaa5fe8019c62421857d6` (upstream `v2` ref), and `actions/setup-python` to `a26af69be951a213d495a4c3e4e4022e16d87065` (upstream `v5` ref). Added `permissions: contents: read` to the docs workflow and a workflow regression step that rejects action references not pinned to a full 40-character commit SHA. No runtime dependencies were added.
- **Upstream SHA evidence:** the three immutable commits were resolved from the respective official repositories' `refs/tags/v4`, `refs/tags/v2`, and `refs/tags/v5` endpoints, then fetched by commit SHA. See [checkout commit](https://github.com/actions/checkout/commit/11d5960a326750d5838078e36cf38b85af677262), [setup-bun commit](https://github.com/oven-sh/setup-bun/commit/0c5077e51419868618aeaa5fe8019c62421857d6), and [setup-python commit](https://github.com/actions/setup-python/commit/a26af69be951a213d495a4c3e4e4022e16d87065).
- **Verification evidence/limitations:** the workflow diff was re-fetched from live main. The upstream tag targets were verified. The immutable-reference guard was authored but not executed. Local Node `v22.16.0`, Python `3.13.5`, and Git `2.47.3` are available; Bun `1.4.2`, a local checkout, `node_modules`, PostgreSQL client, and Docker are unavailable. `bun install --frozen-lockfile`, root tests, Python tests, typecheck, lint, build, database/browser integration tests, and deployment verification are **NOT RUN**.
- **Current CI evidence after the code push:** direct GitHub API queries for commit `ba772d4d3b4fc0bad5892e2e6cf18c54485e3306` returned zero workflow runs, zero check runs, and zero combined status entries (`state: pending`). The main branch metadata reports `protected: false`, and repository rulesets are empty. The branch-protection detail endpoint returned 403 to this integration, so its full configuration could not be inspected. CI success is **not established**; the pinning change does not itself restore branch protection or prove Actions execution.
- **Whole-project implementation estimate:** **49–52%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. This round reduces workflow supply-chain mutability and token permissions but adds no runtime-verified application capability.
- **Have all listed libraries been completely utilized? No.** Workspace manifests/lockfile and imports show Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic. End-to-end integration remains unverified; repository tests executed this run: none; production-verified integrations established this run: none. Supermemory/Composio/Nango use custom adapters without end-to-end production evidence. The custom MCP implementation remains in place despite accepted ADR-0007 specifying the official MCP SDK v2; OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains disabled/absent; Sentry is not present in the inspected lockfile and a direct Playwright workspace dependency is not established.
- **Unresolved blockers:** verify workflow execution and configure effective required-check enforcement; atomic OAuth refresh-token rotation; Better Auth/Drizzle peer compatibility and auth migration parity; workspace provisioning recovery; API-key quota races; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and measured citation/retrieval evaluation; journal-to-Supermemory idempotency/reconciliation; complete multi-store privacy export/erasure; end-to-end provider/workflow integrations and observability; remaining CSRF/protocol-state review; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No secrets were added, no live database/provider was contacted, and nothing was deployed.

---

## 2026-10-29 — Add an explicit same-origin boundary to OAuth consent submission

- **Audited live `main` at start:** `734717666e44a078accf1b96ac3c58401d965ddc`. **Implementation commit pushed directly to main:** [`ecc82538280e02bafd9b389f159afcf5cd110efc`](https://github.com/SH20RAJ/debo/commit/ecc82538280e02bafd9b389f159afcf5cd110efc).
- **Finding (source-level; not runtime-reproduced):** `POST /api/auth/oauth2/authorize` records or denies a user’s consent using a Better Auth browser session, but it resolved the session and parsed the JSON body without an explicit same-origin check. The JSON content-type triggers browser CORS preflight cross-origin, but relying on that implicit browser behavior alone left no explicit server-side origin boundary for this interactive consent mutation.
- **Fix:** the route now checks same-origin `Origin`, or same-origin `Referer` only when `Origin` is absent, before session resolution and body parsing. The route-specific check supplements PKCE and OAuth `state`; it does not replace them or blanket-wrap token, revocation, and discovery endpoints.
- **Regression coverage:** added OAuth consent submission to the cookie-session mutation route matrix, bringing it to 16 routes. Cross-origin requests must return HTTP 403 with no-store/nosniff headers before authentication or database work.
- **Normative alignment:** updated the security specification, HTTP API contract, and OAuth architecture to distinguish the interactive consent POST from other protocol endpoints while preserving protocol-specific protections.
- **Verification evidence:** live source, test, and documentation diffs were re-fetched after the implementation push. Repository tests are **NOT RUN**: prescribed Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client, and Docker are unavailable. Node `v22.16.0`, Python `3.13.5`, and Git `2.47.3` are present. Authored tests and source inspection are not repository test passes. Current-head status/check-runs and workflow connector results are empty; CI success is **not established**.
- **Whole-project implementation estimate:** **50–54%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. The change closes one explicit interactive-origin boundary gap but adds no runtime-verified production capability.
- **Have all listed libraries been completely utilized? No.** Manifests/lockfile and source show Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Python Docling/FastAPI/Pydantic. End-to-end integration, test execution, and production verification remain unestablished. Supermemory/Composio/Nango use custom adapters without end-to-end production evidence. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo’s renderer remains opt-in and Stagehand’s real runtime remains disabled/absent.
- **Unresolved blockers:** OAuth refresh-token atomicity; Better Auth/Drizzle peer compatibility and auth migration parity; workspace provisioning recovery; API-key quota races; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; measured citation/retrieval evaluation; journal-to-Supermemory idempotency/reconciliation; complete multi-store privacy export/erasure; end-to-end provider/workflow integrations and observability; remaining CSRF/protocol-state review; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No dependencies or secrets were added. No live database/provider was contacted and nothing was deployed.

---

## 2026-10-28 — Correct bounded-body regression handler isolation

- **Audited live `main` at start:** `d615acafacfb9de1b8b1ab821eccf7dc91658d05`. **Test-hardening commit pushed directly to main:** [`8fc2a9b8a9b89df0e779c4d9de8a055bb2a187ac`](https://github.com/SH20RAJ/debo/commit/8fc2a9b8a9b89df0e779c4d9de8a055bb2a187ac).
- **Finding (test reliability, source-level):** `apps/web/tests/bounded-mutation-body.test.ts` searched for the literal characters backslash+`n` when locating the next exported route handler, instead of searching for the newline separator. For handlers followed by another export, the source slice could include subsequent handlers, weakening the route-order assertion. No test was executed before or after this correction.
- **Fix:** corrected the delimiter to the actual newline escape so each static assertion is scoped to the requested handler. Added bounded-parser cases for a valid JSON body exactly at the byte ceiling, malformed `Content-Length`, invalid UTF-8, and a missing body. Existing oversized-stream, declared-size and malformed-JSON cases remain.
- **Verification evidence:** implementation diff and final test source were fetched from live main. The suite is **NOT RUN**: prescribed Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client and Docker are unavailable. Node `v22.16.0`, Python `3.13.5`, Git `2.47.3` are present. No standalone probe is counted as a repository test pass.
- **Current-head CI for implementation SHA:** combined commit statuses `0`; commit workflow connector `0`; repository Actions-runs endpoint `total_count: 0`. CI success is **not established**. No database/provider was contacted and nothing was deployed.
- **Whole-project implementation estimate:** **50–54%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. This round improves the reliability of security regression assertions but adds no verified runtime capability; prior estimates were adjusted downward slightly because the previous test locator did not isolate handler bodies correctly.
- **Have all listed libraries been completely utilized? No.** Manifests/lockfile show Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2 and Python Docling/FastAPI/Pydantic declarations with source imports. End-to-end integration, test execution and production verification remain unestablished. Supermemory/Composio/Nango use custom adapters without end-to-end production evidence. Official MCP SDK v2, OpenUI Lang, CopilotKit and assistant-ui remain absent; Debo's renderer stays opt-in and Stagehand's real runtime remains disabled/absent.
- **Unresolved blockers:** durable journal-to-Supermemory idempotency/reconciliation; OAuth refresh atomicity; workspace provisioning failure recovery; Better Auth/Drizzle compatibility and auth-migration parity; API-key quota races; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; measured citation/retrieval evaluation; complete multi-store privacy export/erasure; end-to-end provider/workflow integrations and observability; protocol-specific CSRF/state review; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No dependencies or secrets were added. The existing renderer remains opt-in; no deployment or live-provider call occurred.

---

## 2026-10-28 — Bound workspace and journal mutation JSON bodies

- **Audited live main at start:** `16a6ca69c1f4a2e1b796cf3599b2bacc026abb58`. **Implementation commit pushed directly to main:** [`c6a3c4b336be2a0c8a4ac7e62a716b54d90d1f21`](https://github.com/SH20RAJ/debo/commit/c6a3c4b336be2a0c8a4ac7e62a716b54d90d1f21). The live branch reference was re-fetched and confirmed at the implementation SHA before this audit-ledger update.
- **Finding (source-level; not runtime-reproduced):** workspace creation, workspace switching, journal creation, and journal update parsed request bodies with unbounded `request.json()`. This left memory consumption dependent on upstream platform limits rather than an explicit application byte ceiling.
- **Fix:** workspace create/switch now use `readBoundedJsonBody` with a 16 KiB actual streamed-byte limit; journal create/update use a 2 MiB limit. `Content-Length` remains only an early-rejection hint, and the helper counts actual stream bytes. Journal/workspace object shapes and relevant field types are validated before mutation. The existing CSRF, session, tenant and journal role checks remain before parsing. Oversized bodies return HTTP 413; malformed JSON/object shapes and invalid field types return HTTP 400. No database/provider was called and no deployment was performed.
- **Regression coverage added:** `apps/web/tests/bounded-mutation-body.test.ts` exercises the bounded parser for oversized/malformed bodies and statically checks that the four handlers apply their limits after authorization and before mutation dispatch. Test source was reviewed after push; the suite was **NOT RUN**.
- **Normative documentation:** `docs/specs/security-spec.md` and `docs/contracts/http-api.md` now specify the 16 KiB workspace and 2 MiB journal mutation ceilings and the streamed-byte requirement.
- **Whole-project implementation estimate:** **51–55%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. The body-boundary fix closes one resource-exhaustion gap; the historical `0/112` checklist count was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Root/workspace manifests and `bun.lock` show declared Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2 and Python Docling/FastAPI/Pydantic. Source imports exist, but end-to-end provider/workflow/checkpoint integrations are not fully verified; tests executed this run: none; production-verified libraries: none established. Supermemory/Composio/Nango use custom REST adapters without end-to-end production evidence. Official MCP SDK v2, OpenUI Lang, CopilotKit and assistant-ui remain absent; Debo's renderer remains opt-in and Stagehand's real runtime remains disabled/absent.
- **Environment:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; prescribed Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client and Docker unavailable. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, PostgreSQL/browser/security integration tests and deployment verification: **NOT RUN**.
- **Current-head CI:** combined commit-status entries `0`; commit-workflow connector returned `0` (it only includes PR-triggered runs); the repository Actions-runs endpoint returned `total_count: 0` in this check. CI success is **not established**.
- **Unresolved blockers:** journal-to-Supermemory partial-commit/idempotent reconciliation; non-atomic OAuth refresh replacement; personal-workspace provisioning failure handling; Better Auth/Drizzle compatibility and auth-migration parity; API-key quota races; approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; genuine model-backed reasoning and measured citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end provider/workflow integrations; production observability; protocol-specific CSRF/state coverage; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No secrets were added. No live database/provider was contacted, and nothing was deployed.

---

## 2026-10-28 — Correct Bearer token parsing in the cookie-session CSRF discriminator

- Audited live `main` at `7b4b05cf833d5247670ec22e9859e87ab607b41d`. Credential-precedence implementation: [`76e2ae5c0fa3a7edd225398b296936cced4833ce`](https://github.com/SH20RAJ/debo/commit/76e2ae5c0fa3a7edd225398b296936cced4833ce); post-push regex correction: [`610067475385d3427a2b324fb00a823ea894369f`](https://github.com/SH20RAJ/debo/commit/610067475385d3427a2b324fb00a823ea894369f).
- **Post-push review correction:** diff inspection caught an over-escaped whitespace regex in the first implementation, which would fail to strip the `Bearer ` prefix and keep recognized explicit credentials inside the CSRF guard. The follow-up corrected it to the intended `/^Bearer\s+/i` pattern. This was a source-review correction; the repository test suite was not run.
- **Finding/final behavior:** unsupported or malformed Authorization values can fall through to cookie-session authentication in `DeboAuthMiddleware`. The CSRF discriminator now mirrors that behavior: only the actual explicit credential paths recognized by the resolver suppress cookie-session origin validation; empty/unsupported Authorization values remain guarded. A non-empty trimmed `x-api-key` still takes precedence and fails closed through API-key verification rather than session fallback.
- **Regression coverage:** tests cover unsupported Bearer/Basic/lowercase bearer values returning HTTP 403 and supported `debo_live_` / `debo_oat_` credential shapes selecting their explicit path. Existing empty/whitespace credential and 14 mutation-route checks remain present. Tests are authored but **NOT RUN**.
- **Normative documentation:** `docs/specs/security-spec.md` and `docs/contracts/http-api.md` reflect the resolver's credential precedence.
- **Implementation completion estimate:** **52–57%**; **production readiness:** **0–1%**. Low-confidence engineering estimates, not measured metrics; existing `0/112` checklist count was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Manifest/lockfile declarations and imports do not establish end-to-end integration, test execution, or production verification. Custom Supermemory/Composio/Nango adapters remain unverified; official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo renderer stays opt-in; Stagehand's real runtime remains absent/disabled.
- **Verification:** live source, test, security spec, HTTP contract, status and audit records re-fetched. Runtime: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, DB integration/concurrency, browser/security tests and deployment verification **NOT RUN**.
- **CI:** status and workflow lookups for the implementation commit returned no entries; CI success is not established.
- **Remaining blockers:** non-atomic OAuth refresh replacement; personal-workspace provisioning failure handling; Better Auth/Drizzle and auth-migration compatibility; API-key quota races; server-owned approval issuance/atomic consumption/idempotent execution; native durable tenant-bound LangGraph checkpoints; measured citation/retrieval evaluations; complete multi-store privacy export/erasure; genuine provider integrations; production observability; protocol-specific CSRF/state verification; reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

---

## 2026-10-28 — Keep unsupported Authorization values inside the cookie-session CSRF guard

- Audited live `main` at `7b4b05cf833d5247670ec22e9859e87ab607b41d`; implementation commit pushed directly to `main`: [`76e2ae5c0fa3a7edd225398b296936cced4833ce`](https://github.com/SH20RAJ/debo/commit/76e2ae5c0fa3a7edd225398b296936cced4833ce).
- **Finding (source-level; not runtime-reproduced):** `hasBrowserSessionCredential()` exempted any non-empty Authorization header. `DeboAuthMiddleware` only consumes supported `Bearer debo_live_...` / `Bearer debo_oat_...` values; unsupported or malformed Authorization values fall through to session-cookie authentication. A cross-origin mutation with a valid session cookie and `Authorization: Basic ...` or `Bearer arbitrary` could therefore skip the origin guard while still authenticating by cookie.
- **Fix:** the origin-guard discriminator now mirrors middleware precedence. A non-empty trimmed `x-api-key` selects API-key verification; otherwise only the exact `Bearer ` prefix with a supported Debo token family suppresses cookie-session origin validation. Unsupported Authorization values remain guarded. Whitespace-only `x-api-key` values that survive parsing also remain guarded because middleware can fall back to the cookie.
- **Regression coverage authored:** unsupported Bearer, Basic, and lowercase bearer values return HTTP 403; supported first-party API-key/OAuth token formats and non-empty `x-api-key` select their explicit auth path. Tests are authored but **NOT RUN**.
- **Normative docs:** security spec and HTTP API contract aligned with actual credential precedence.
- **Implementation completion estimate:** **52–57%**; **production readiness:** **0–1%**. Low-confidence engineering estimates, not measured metrics. Existing `0/112` checklist count not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Manifest/lockfile declarations and imports do not establish end-to-end integration, executed tests, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo-owned renderer remains opt-in; Stagehand's real runtime remains absent/disabled.
- **Environment:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, PostgreSQL integration/concurrency, browser/security tests, and deployment verification **NOT RUN**.
- **CI:** current implementation SHA status/workflow lookups returned zero entries; CI success is not established.
- **Remaining blockers:** non-atomic OAuth refresh replacement; personal-workspace provisioning failure handling; Better Auth/Drizzle and auth-migration compatibility; API-key quota races; server-owned approval issuance/atomic consumption/idempotent execution; native durable tenant-bound LangGraph checkpoints; measured citation/retrieval evaluations; complete multi-store privacy export/erasure; genuine provider integrations; production observability; broader protocol-specific CSRF/state verification; reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

---

## 2026-10-28 — Fail closed on ambiguous session workspace selection

- Audited live `main` at `605297ad52c120aab1232ab8521c766a5487938c`; final corrected implementation state was re-fetched at `56cca19de4f4ae45ba1700f12edd412c03c6017f`.
- Finding: when a valid session lacked `activeWorkspaceId`, middleware used unordered `LIMIT 1` membership selection and could bind the session to an arbitrary tenant.
- Decision/implementation: permit automatic selection only when exactly one membership exists; reject ambiguous membership and require explicit workspace selection. Authenticate the session independently in the workspace-switch route so the user can recover without an already-selected tenant. Session identity remains derived from the database; target membership is revalidated by the workspace service.
- Commits: `815a4a7677f4165e64eb0ddadfad0bcff1e25bfe`, `c2e86ca6e32c69b7d4d09c6bb139b9f105978752`, `56cca19de4f4ae45ba1700f12edd412c03c6017f`. Post-push review caught and corrected an omitted route update and over-escaped regexes in follow-up commits; no force-push was used.
- Regression tests authored for single membership, ambiguous membership, explicit active workspace, and session identity without active workspace. Tests were not run because Bun and workspace dependencies are unavailable.
- Implementation estimate **48–53%**; production readiness **0–1%**; library utilization **No**. No live database/provider was contacted; nothing was deployed.

---

## 2026-10-28 — Fail closed on API-key re-enablement until quota reservation exists

- Audited live `main` at `8e43b9f708fe21b79aaca191a9da8df3b8b8b84b` and re-read the current API-key service, mutation regression tests, accepted ADR-0017, the security specification, plan specification, and current audit/status records.
- **Finding:** `updateApiKey({ enabled: true })` could re-enable a disabled key without reserving active-key quota. The known non-atomic creation quota preflight makes this unsafe to permit.
- **Change:** the update SQL now requires the row to already be enabled when the request includes `enabled: true`. Disabling and ordinary metadata/scope updates remain available. This deliberately blocks disabled-to-enabled transitions until a database-enforced quota reservation and PostgreSQL concurrency tests are available.
- **Verification limits:** regression coverage was added but not executed; Bun, PostgreSQL tooling, Docker, and a local checkout are unavailable. This is a fail-closed guard, not a claim that active-key quota races are solved.
- **Implementation completion estimate:** 53–58%; **production readiness:** 0–2%. These are low-confidence estimates; the change closes one unsafe transition but does not complete a production subsystem.
- **Have all listed libraries been completely utilized? No.** See the current project status and production audit inventory; dependency declarations/source imports do not establish end-to-end integration or production verification.

## 2026-10-28 — Reuse canonical role hierarchy in authentication middleware

- Reviewed live `main` at `0f4c4bd953ce08424a8820c2b6221641c8b28d91`; implementation commit: [`10ef00458b9103cae757696d5bbd062826b16a26`](https://github.com/SH20RAJ/debo/commit/10ef00458b9103cae757696d5bbd062826b16a26).
- Replaced the duplicate auth middleware role map (which omitted `viewer`) with `ROLE_HIERARCHY` from `@debo/permissions`; added focused role-threshold regression tests. Tests/typecheck/build were not run because Bun is unavailable.
- Corrected prior migration-audit wording: migration `0001_oauth_provider_security.sql` does add `users.email_verified` and `users.image`. Missing `accounts`/`verifications`, session `token`/`updated_at`, and API-key schema/migration parity remain unresolved. No database was contacted and no migration was attempted.

---

## 2026-10-27 — Serialize OAuth client mutations against membership revocation

- Audited live `main` at `0641b761693341d1d2bbee7fb9ba16e42b25349a`; reviewed AGENTS.md, accepted ADR-0019, OAuth architecture, security spec, and HTTP contract.
- Finding: route-layer role checks were not revalidated inside OAuth client registration/deletion mutations, leaving a time-of-check/time-of-use window during membership revocation.
- Implementation: [`7809e3a0945cef9a2ea5c6d1f2eebfe5bca05ea5`](https://github.com/SH20RAJ/debo/commit/7809e3a0945cef9a2ea5c6d1f2eebfe5bca05ea5) adds workspace/membership row locks and current-role predicates to the insert/delete statements; [`117e58c60e4c83199932bfad75bf47f6e4df11a2`](https://github.com/SH20RAJ/debo/commit/117e58c60e4c83199932bfad75bf47f6e4df11a2) removes unused imports caught in review.
- Regression tests and normative docs were updated. Bun is unavailable, so tests/typecheck/lint/build and PostgreSQL concurrency tests were not run. Treat this as source-level hardening only, not production verification.

---

## 2026-10-27 — Align runtime plan quota constants with accepted ADR-0017

- Reviewed live `main` at `8ae2914278fc2f0f14f5fcef2a4a53e3f9d30473`, then compared `docs/adr/ADR-0017-billing-plans-and-quotas.md`, `docs/specs/plans-spec.md`, `packages/auth/src/plans.ts`, and the plan quota tests.
- The accepted ADR and normative spec agreed, while runtime constants diverged. Aligned Free/Pro/Enterprise workspace limits, active-key quotas, RPM and audit retention to the accepted policy in implementation commit [`2e015b9a6aed9565cac1c4589776a1c418c20399`](https://github.com/SH20RAJ/debo/commit/2e015b9a6aed9565cac1c4589776a1c418c20399). Updated regression expectations accordingly.
- Tests, typecheck, lint and build were not run because Bun is unavailable. This resolves the source constant mismatch but not end-to-end plan enforcement: legacy key rate limits are persisted, active-key creation can race, and re-enabling keys lacks quota reservation. Readiness remains NOT VERIFIED.

---

## API-key metadata visibility boundary — 2026-10-26

- First-party API keys are user-bound credentials even when their resource scope is workspace-bound. Workspace-wide key enumeration is privileged metadata and must not be exposed to ordinary members or viewers.
- API-key listing now requires member-or-higher session context. Owners/admins can list workspace keys; members are limited by canonical creator `referenceId` in both the database query and response mapping. Existing mutation routes continue to require admin/owner for update, revoke, and rotation.
- This is a least-privilege visibility correction; it does not change API-key resource scopes, grant new routes to API keys, or claim production verification.

---

## Current audit override — bounded privacy-export serialization and cutoff enforcement (2026-10-26)

- Reviewed live `main` at base SHA `55a3f1fe2aaa5862e5523fcecf4c80d1e4d4c8b6`; implementation commit: [`4c3220bc55ea0054da8df78ce9bb32f71f207ac6`](https://github.com/SH20RAJ/debo/commit/4c3220bc55ea0054da8df78ce9bb32f71f207ac6), pushed directly to `main` using a fast-forward-only ref update.
- Finding: the bounded journal export trusted repository adapters to honor the exclusive `createdBefore` cutoff and serialized each row before checking its byte budget. It also retained repository-owned object references after validating their workspace and size, so later mutation could invalidate those checks.
- Change: independently recheck the cutoff at the export boundary; validate and snapshot top-level journal fields through own data descriptors; preflight strict JSON depth/node/byte bounds before serialization; reject accessors, `toJSON` hooks, cycles, sparse arrays, symbols, custom prototypes and non-JSON values; and store a detached JSON snapshot only after the actual serialized byte count matches the preflight estimate. Added regressions for adapter cutoff violations, hook/accessor non-execution and post-page mutation.
- Documentation: aligned the normative privacy specification and HTTP API contract. This remains a journal-only, best-effort export; it does not implement a transactionally consistent snapshot, complete workspace export, or cross-store purge.
- Verification: source and post-push diff reviewed. Regression tests, typecheck, lint, production build, Python tests, browser/PostgreSQL integration and deployment were **NOT RUN**. Node `v22.16.0` and Python `3.13.5` are available; Bun is absent and local GitHub DNS resolution fails. At the implementation SHA, combined status returned no entries and the workflow-run query returned zero runs; absence of checks is not a pass.
- Production readiness remains **NOT VERIFIED**. No checklist item is promoted to verified, and no deployment or external provider call was performed.

---

## Current audit override — workflow scheduler fail-closed boundary and payload isolation (2026-10-26)

- Reviewed live `main` at base SHA `8b6abf412f56d38617c0315097eb1961efa2433a`; implementation commit: [`1905ef46255f45151632388ab87a825c6b8151fb`](https://github.com/SH20RAJ/debo/commit/1905ef46255f45151632388ab87a825c6b8151fb). After the implementation push, the live `main` ref was verified at that SHA before this separate audit-documentation follow-up.
- Finding: `WorkflowScheduler` kept schedules in a process-local map but allowed schedule reads, writes, and execution in production/staging, despite lacking durable schedule persistence and a real Trigger.dev scheduling adapter. It also retained caller-owned payload references and returned shallow copies, allowing mutations of the input object, returned records, or executor payload to alter future scheduled parameters. Recursion depth was coerced with `Number()`, and invalid maximum depths were accepted.
- Change: mark the scheduler as ephemeral; fail closed with service-unavailable semantics for all in-memory schedule reads, mutations, execution, and sync attempts outside explicit `development`/`test`; reuse the bounded workflow canonicalizer to accept strict JSON records only (1 MiB, 20,000 nodes, depth 64), clone on ingress/list/return/dispatch, and reject accessors, unsafe keys, cycles, non-JSON values, and over-budget payloads. Validate recursion depths without coercion. Added focused scheduler regression tests and a package-level `test` script so Turbo's root test task discovers the workflow suite; updated the normative workflow spec.
- Verification: post-commit source/diff review completed. The new tests and existing workflow suite are **NOT RUN**; typecheck, lint, build, Python tests, integration tests, and deployment are **NOT RUN**. Node `v22.16.0` and Python `3.13.5` are available; Bun is absent and local GitHub DNS resolution fails. The commit has zero reported status entries and zero associated workflow runs; absence of checks is not a pass.
- Production readiness remains **NOT VERIFIED**. No durable Trigger.dev scheduler, database-backed schedule state, or production execution path was enabled. No deployment or external provider calls were performed.

---

## Latest audit run — Supermemory tenant/source metadata and search filters (2026-10-26)

- Reviewed live `main` base `a13f242a6821c8710cd4ee2a55744ac9c0a763b8`.
- Adapter now rejects explicit provider workspace mismatches and conflicting source IDs, applies `types` / `sourceId` / `minConfidence` filters locally, and preserves original creator metadata.
- Focused regression tests were added but **NOT RUN**. Bun is absent; typecheck, lint, build, Python tests, live provider integration, cross-workspace probes, and deployment remain **NOT RUN**. No provider API was contacted.
- Readiness remains **NOT VERIFIED**. Implementation commit: [`afb453322aa2a2dec91fd28f2c5cb16991492739`](https://github.com/SH20RAJ/debo/commit/afb453322aa2a2dec91fd28f2c5cb16991492739), pushed directly to `main` from reviewed base `a13f242a6821c8710cd4ee2a55744ac9c0a763b8` with a fast-forward-only ref update. Tests remain unexecuted; no checklist verification is inferred from authored tests.

---

## 2026-10-26 — Proxy OIDC discovery and JWKS to the canonical auth service

- Reviewed live `main` at `61a563f3d96fb762818dc5b306fca093ca4b1f1e`.
- Removed gateway-generated OIDC discovery metadata that advertised HS256 and a placeholder `kty: oct` JWKS. The canonical OAuth implementation uses RS256 and a configured public RSA JWK.
- The gateway now proxies discovery and JWKS paths to the configured trusted auth/web origin and returns 503 when the upstream is missing or invalid. Added regression coverage for upstream path preservation, RS256 metadata, public-only key material, and fail-closed configuration.
- Tests, typecheck, lint, build, Python/browser/OAuth integration and deployment remain **NOT RUN**. Bun is unavailable and local GitHub DNS resolution fails; the reviewed base had no status entries and zero workflow runs. Readiness remains **NOT VERIFIED**.
- Implementation commit: [`742632df1bf03199ee433592d6ce587f172dad95`](https://github.com/SH20RAJ/debo/commit/742632df1bf03199ee433592d6ce587f172dad95), pushed directly to `main` without a candidate branch or force-push.

---

## Current audit override — atomic OAuth consent revocation (2026-10-26)

- Rechecked live `main` at reviewed base SHA `da389fcd2de5b68711450de7b8145df642a6004f`; the branch ref compared identical to this base immediately before the change. Read `AGENTS.md`, the system/agent/OAuth architecture documents, ADR index and relevant accepted ADRs, OAuth/security specs, HTTP/MCP contracts, roadmap, `PROJECT_STATUS.md`, and the current audit report.
- Finding: `OAuthConsentService.revokeConsent` performed token-row UPDATE and consent-row DELETE as separate statements. The configured `@neondatabase/serverless` + Drizzle Neon HTTP client has no interactive transaction boundary, so a delete failure after a successful update could leave a partially applied revocation.
- Change: replaced both operations with one parameterized data-modifying CTE statement. It revokes active tokens and deletes consent for the exact user/client/workspace tuple atomically; PostgreSQL rolls back both effects if the statement fails. Access-token verification and refresh continue to require canonical consent, closing races independently.
- Added focused unit regression coverage asserting a single SQL statement contains both operations and the exact tenant/client parameters, and that statement failures propagate rather than returning success.
- Verification: tests are authored but **NOT RUN**; typecheck, lint, build, OAuth/PostgreSQL integration, browser smoke tests and deployment are **NOT RUN**. Bun is unavailable; local `git ls-remote` cannot resolve `github.com`. The reviewed base had no status entries or workflow runs, which is not a pass. No new commit CI pass is assumed.
- Readiness remains **NOT VERIFIED**. The implementation and audit notes are included in this main-branch commit; its resulting SHA is recorded in Git history and in the run summary.

---

## Current audit override — OAuth consent revocation and token invalidation (2026-10-26)

- Reviewed live `main` base SHA: `135852006945eaf22c7f5b9a65bb367957e1a3f5`; inspected the OAuth token, consent, authorization-code, client-registration, route, contract and test implementations before changing code.
- Finding: the canonical consent service had a `revokeConsent` method but no authenticated web endpoint. Deleting consent did not revoke existing token rows, and access-token validation / refresh rotation did not re-check the current user-client-workspace consent record. A previously issued refresh token could therefore remain usable after consent was removed by an internal caller.
- Change: added a browser-session-only `DELETE /api/oauth/consents?clientId=...` endpoint that derives user/workspace from the verified session, validates exactly one client ID, returns private responses, and does not disclose database errors. Consent revocation first revokes active access/refresh token rows for the exact user, client and workspace, then removes the consent row. Token issuance, refresh and access-token verification now require a canonical consent row granting every token scope; absent, malformed, revoked or insufficient consent fails closed.
- Added regression coverage for token issuance without consent, immediate rejection of existing access tokens after consent removal, revocation order/failure behavior, endpoint authentication, parameter validation and private error handling.
- Implementation changes and regression tests are source-reviewed only. Bun is absent and local GitHub DNS resolution fails. Tests, typecheck, lint, build, browser/OAuth integration, PostgreSQL integration and deployment remain **NOT RUN**. GitHub status and workflow-run queries for the reviewed base returned no status entries/runs; this is not a pass.
- Production readiness remains **NOT VERIFIED**. Implementation commits: [`4e6c2f55a4251073a46a26d2c24e636b209467bb`](https://github.com/SH20RAJ/debo/commit/4e6c2f55a4251073a46a26d2c24e636b209467bb) (consent revocation and token invalidation) and [`862ebd9a20755cb4b132f7a655eff859f5ea0f9c`](https://github.com/SH20RAJ/debo/commit/862ebd9a20755cb4b132f7a655eff859f5ea0f9c) (malformed persisted scope rejection). Both code commits are on `main`; verification remains NOT VERIFIED.

---

## 2026-10-26 — Correct source-key control-character validation (reviewed base `6e9dab9114f891421801bc0801a2602efd0de28f`)

- Replaced an over-escaped control-character regex with an explicit character-code check and added a newline filename regression assertion.
- No test/build pass is claimed; readiness remains NOT VERIFIED.

## 2026-10-26 — Keep untrusted source titles out of MCP responses (reviewed base `815fd38731baffa87c3c9f36dd59b3dde8d85824`)

- Removed source titles from preview output to avoid returning caller-controlled metadata as unmarked model context. Only canonical source ID and short-lived preview URL are returned.
- Added storage-key control-character rejection and regression assertions. Tests/build gates were not run; readiness remains NOT VERIFIED.

## 2026-10-26 — Canonical MCP source-preview authorization (reviewed base `612ae895407bfa1e360bea4cf25e2ee8c1ff9d94`)

- Replaced caller-derived object-key signing with a canonical Neon source lookup scoped by source ID and authenticated workspace. Only ready rows with a validated stored key may be signed; caller filenames are rejected.
- Wired optional R2 config into the MCP app; partial credentials fail startup and source preview remains disabled unless both storage and lookup exist.
- Implementation commit: [`b4ce2645bdab04b4c08ab3b0cdf68d6a8b94bf40`](https://github.com/SH20RAJ/debo/commit/b4ce2645bdab04b4c08ab3b0cdf68d6a8b94bf40). Regression tests were authored but not run because Bun is absent and local GitHub DNS fails. Readiness remains NOT VERIFIED.

## 2026-10-26 — First-party API-key scope policy (reviewed base `6e3583d191cf2403cd3ac78e4a084fe0eed77c56`)

- Added a closed API-key scope allowlist, read-only default for newly created keys, explicit default-deny HTTP method/path authorization, and additive scope checks.
- Carried API-key scopes into MCP dispatch, filtered tool discovery and enforced capability checks at execution. Removed write-capable MCP memory tools from discovery/dispatch, disabled destructive journal deletion, and removed unimplemented PATCH/destructive DELETE grants from OAuth route policy until approval/executor verification.
- Added regression tests and updated security/API/MCP contracts. The implementation commit contains these changes and the current status/audit entry; its exact SHA is available from live GitHub commit metadata after the ref update.
- Verification remains NOT VERIFIED: Bun is absent, local GitHub DNS fails, and no tests/typecheck/lint/build/integration/deployment result was produced.

## 2026-10-26 — Atomic first-party API-key rotation (reviewed base `3716b978b4616536a714365cb3922bec00878b93`)

- Reviewed live `main` base `3716b978b4616536a714365cb3922bec00878b93`; the intervening commit since the prior API-key HTTP-boundary audit only isolated test module mocks and did not change rotation behavior.
- Replaced separate revoke-then-create API-key rotation with a single parameterized PostgreSQL CTE statement. The old active row is deleted only when the replacement insert can occur in that same statement, so an insertion failure rolls back the deletion. Current owner/admin membership, workspace plan, active-key quota, active/unexpired state, and stored scope-array bounds are rechecked in the mutation.
- Disabled or expired keys cannot be reactivated. Omitted `expiresInDays` preserves the existing absolute expiry; supplied expiry is validated to 1–3650 days. API-key IDs now use a cryptographically random ULID-form identifier (`key_` plus 26 Crockford Base32 characters), aligning newly generated IDs with the data-spec ULID contract.
- Added regression coverage for one-statement rotation, expiry preservation, invalid expiry rejection and disabled-key non-reactivation; updated HTTP API and security specifications. The full scope allowlist and route-by-route API-key capability enforcement remain open.
- Tests, typecheck, lint, build, Python tests, browser smoke, PostgreSQL integration and deployment were NOT run: Bun is unavailable, local GitHub DNS resolution fails, current-head status/check entries are empty, and the latest returned workflow failure is on stale SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` from 2026-09-24. - Contract conflict discovered during the audit: ADR-0017 and the normative plans spec list Free/Pro active API-key quotas as 5/25 and rate limits as 100/600 RPM, while `packages/auth/src/plans.ts` and its tests currently use 3/15 and 60/300 RPM (and also differ on workspace counts and Free retention). Rotation reuses `getPlanQuotas` and does not introduce a second quota source, but billing/plan compliance remains NOT VERIFIED. No quota values were changed; a product/ADR/spec reconciliation is required before further quota changes.
Readiness remains **NOT VERIFIED**; no checklist item was promoted to verified.
- Atomic-rotation implementation commit: [`c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3`](https://github.com/SH20RAJ/debo/commit/c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3). This follow-up also aligns new key IDs with the ULID contract and records the existing plan-quota discrepancy. No verification or readiness claim is inferred from the commit.

## 2026-10-26 — First-party API key management boundary (reviewed base 2e3d68bd21383832318de7565113951b6a7c4f57)

- Hardened API-key creation, update, rotation, listing and revocation HTTP boundaries with streamed JSON limits, strict field/type validation, bounded values, no-store/nosniff response headers and sanitized error mapping.
- Malformed rotation requests now fail before the service is called; existing role checks and tenant-scoped service operations are preserved.
- Regression tests were authored but not run because Bun is unavailable and local GitHub DNS fails. This is source-level hardening only; readiness remains NOT VERIFIED. The implementation commit is the cohesive main-branch commit titled “fix(security): harden first-party API key management boundary”.

## 2026-10-26 — Supervisor checkpoint bypass correction (reviewed base `22429e296c3a17bdc6eb5e2d8ce28b56ba900fb9`)

- The supervisor graph bypassed the shared production checkpoint resolver and constructed an in-memory checkpointer directly. The shared resolver also accepted an arbitrary adapter based only on its public durability marker.
- Implementation commit: [`c8462b6316745b160c6999e074e457572f849787`](https://github.com/SH20RAJ/debo/commit/c8462b6316745b160c6999e074e457572f849787).
- Both graph constructors now use the resolver; production construction remains disabled until a real Neon-backed native LangGraph saver and restart/concurrency/tenant-isolation evidence exist.
- Regression tests were added but not executed. No readiness score changed; see `PROJECT_STATUS.md` and the production audit report for environment and CI evidence.

## 2026-10-26 — Approval audit append-only guard and expiry authorization (reviewed base `896c22e40193b74a8b67db333b30d3038a8901a8`)

- Implementation commit: [`ea3f8224011fedae65e836436ab515188f02e73f`](https://github.com/SH20RAJ/debo/commit/ea3f8224011fedae65e836436ab515188f02e73f).
- Added a database trigger guard against ordinary direct UPDATE/DELETE/TRUNCATE of `tool_approval_events`, retaining nested FK cascades for explicit tenant erasure. A privileged database owner can still alter/disable triggers; least-privilege DB role separation remains open.
- Closed a contract gap by rechecking the operation's required role during lazy expiry transitions.
- Regression assertions were authored but not run. PostgreSQL integration, migration, build gates and deployment remain unverified; no readiness score changed.

## 2026-10-26 — Approval lifecycle SQL primitives (reviewed base `b5b4e05c88491b2b2bf3021f45961c52019f1f06`)

- Added server-only approval issuance, decision, lazy expiry and atomic consumption primitives to `@debo/agent`, using one PostgreSQL statement for each state transition and corresponding event append to remain compatible with the existing Neon HTTP driver.
- No ADR status changed: the service is groundwork only, not connected to a route/graph/executor, and no production action policy is enabled. External writes remain disabled pending idempotent execution and reconciliation.
- Verification remains blocked by missing Bun, unresolved local GitHub DNS, and disabled GitHub Actions. See the current entry in `PROJECT_STATUS.md` and the production audit report.

# Changelog of Architectural Decisions

This ledger records all formal architectural decisions, status transitions, and structural milestones chronologically.

---

## 2026-10-04 — Phase 0 Clean-Room Baseline Established (`f724e9e32223ea31961142c0df044b4022084031`)

### Clean-Room Reset Executed
- **Action**: Complete removal of legacy application code, obsolete configurations, and deprecated frameworks (Mastra, CopilotKit-only bindings, unstructured API routes).
- **Audit**: Verified working tree clean of legacy implementation code; repository baseline established.

### Architecture Decision Records Formally Accepted
- **ADR-0001 (Repository Strategy)**: Accepted Bun Workspaces + Turborepo monorepo architecture.
- **ADR-0002 (Language Strategy)**: Accepted TypeScript as primary platform language; Python isolated to `apps/document-worker`.
- **ADR-0003 (Memory Engine)**: Accepted Supermemory core wrapped behind `MemoryProvider` contract.
- **ADR-0004 (Agent Runtime)**: Accepted LangGraph JS as compiled cyclic state graph engine.
- **ADR-0005 (Workflow Runtime)**: Accepted Trigger.dev v3 for durable execution and background pipelines.
- **ADR-0006 (Agent UI)**: Accepted AG-UI protocol with custom calm editorial Radix/Tailwind components.
- **ADR-0007 (MCP)**: Accepted official Model Context Protocol TypeScript SDK at `mcp.debo.life`.
- **ADR-0008 (Connectors)**: Accepted Composio for agent actions and Nango for data sync.
- **ADR-0009 (Database)**: Accepted Neon Serverless PostgreSQL with Drizzle ORM.
- **ADR-0010 (Storage)**: Accepted Cloudflare R2 for zero-egress immutable object storage.
- **ADR-0011 (Document Processing)**: Accepted Docling for high-fidelity OCR, table extraction, and bounding boxes.
- **ADR-0012 (Deployment)**: Accepted hybrid deployment (Vercel Web + Cloudflare Edge + VPS Workers).
- **ADR-0013 (Observability)**: Accepted OpenTelemetry + LangSmith + Sentry.
- **ADR-0014 (Security)**: Accepted Deterministic Zero-Trust RBAC/ABAC with Non-LLM Authority invariant.
- **ADR-0015 (Multi-Tenancy)**: Accepted User -> Workspace -> Membership tenant hierarchy.

### Documentation & Skills Baseline
- Installed foundational agent skills: `impeccable` (impeccable design system) and `improve-codebase-architecture`.
- Established master rulebook `AGENTS.md` and normative specifications in `docs/specs/*`.
