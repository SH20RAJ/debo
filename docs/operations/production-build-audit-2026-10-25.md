## 2026-10-29 — Reconcile dependency registry; revalidate API-key rate-limit blocker

- **Audited live `main` at start:** `3258b7803547e62af7fbee5482fa2b170bc853ae`. The live branch endpoint, latest commits, and implementation/audit diffs were re-fetched; the branch still pointed to this SHA before this documentation-only update.
- **New documentation/governance finding:** `docs/engineering/dependencies.md` listed stale version ranges and described packages as approved even when they were not directly declared in workspace manifests or present in `bun.lock`. Examples: LangGraph `^0.2.0` vs manifest `^1.4.19`; Better Auth `^1.1.0` vs `^1.7.7`; Drizzle `^0.38.0` vs `^0.39.3`; Trigger.dev `^4.0.0` vs `^4.7.2`; S3 SDK `^3.700.0` vs `^3.750.0`; Docling `^2.0.0` vs `>=2.140.0`. The registry also listed the MCP v1 SDK and official Supermemory/Composio SDKs despite accepted ADR-0007 requiring MCP SDK v2 and the corresponding official packages being absent from the inspected manifests/lockfile.
- **Documentation correction:** `docs/engineering/dependencies.md` now separates accepted architecture decisions from direct manifest declarations, lockfile presence, source use, end-to-end integration, tests, and production verification. No package was added and no ADR was changed.
- **Revalidated open application finding:** `DeboApiKeyService.verifyApiKey()` resets `requestCount` only when `lastRequest` is older than `now - 60s`, while each admitted request advances `lastRequest`. This is an inactivity-reset counter, not the normative rolling 60-second window. It can over-restrict sustained low-rate clients. The issue remains unresolved because a correct rolling-window design requires reviewed database state/algorithm and concurrency tests; no speculative auth/schema edit was made.
- **Boundary check:** the built-in Better Auth API-key CRUD route family is currently blocked before Better Auth dispatch by `isDisabledBetterAuthApiKeyPluginRoute`; the source test covers standard and nested-encoded paths. This is not reported as an open bypass. The test was inspected but not executed.
- **Whole-project estimates:** implementation completion **44–47%**; production readiness **0–1%**. These are low-confidence engineering estimates, not measured metrics; the registry discrepancy and still-open rate-limit defect lower confidence in whole-project completion claims.
- **Have all listed libraries been completely utilized? No.** Manifest/lock/source inventory is recorded in the registry. Major gaps remain: official MCP SDK v2 absent despite ADR-0007; Supermemory/Composio/Nango use custom adapters without end-to-end evidence; OpenUI Lang/CopilotKit/assistant-ui absent; Stagehand runtime absent/disabled; Sentry absent; OTel is in the lockfile but production instrumentation is unverified; Playwright is present in the lockfile but a direct workspace declaration and executed browser suite are not established.
- **Verification:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; prescribed Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client, and Docker are unavailable. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, typecheck, lint, build, database/browser/security tests, and deployment verification were **NOT RUN**. No test/build/CI pass is claimed.
- **Current-head GitHub evidence at audit start:** status entries `0`; check runs `0`; workflow runs `0`; `main` reported unprotected; rulesets empty. The previous dispatch rejection (HTTP 422, Actions disabled for the connected account) remains historical evidence; no dispatch was retried. CI success is not established.
- No application code, dependency, secret, repository setting, or deployment was changed. No live database/provider was contacted.

---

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

- **Audited live main at start:** 39d533d0479b7743bea510f0fdced32324795b59. **Implementation commit pushed directly to main:** [2517fa67102c9e4d5e8ffe134b7cf7d7ab5f142a](https://github.com/SH20RAJ/debo/commit/2517fa67102c9e4d5e8ffe134b7cf7d7ab5f142a). This was the exact main tip after the code/spec change and before this audit-ledger follow-up.
- **Finding (plan-integrity / fail-closed gap):** getPlanQuotas() silently fell back to Free for unknown runtime plan values. API-key creation and rotation cast the canonical database plan to PlanType without runtime validation, and workspace member invitation relied on a type cast. This contradicted accepted ADR-0017 and the normative security/plans specifications, which require canonical plan tiers and fail-closed handling for unknown or missing persisted plans.
- **Fix:** exported one runtime isPlanType guard from @debo/auth/plans; made getPlanQuotas reject unknown values instead of silently returning Free; validated the plan before workspace creation, member invitation, API-key creation, and API-key rotation can proceed. Existing explicit Free defaults remain for workspace creation only. No dependency was added and no privilege was granted.
- **Regression coverage authored:** unknown plan values fail through getPlanQuotas / assertPlanLimit; invalid plan workspace creation fails before database access; missing persisted plan blocks invitation; API-key create/rotate reject invalid plans without executing a mutation. The normative plans specification now states that persisted missing/unknown tiers must not inherit Free quotas. **These tests were not executed.**
- **Verification limitations:** implementation and test diffs were re-fetched from live main; exact source assertions passed during patch preparation. This is source inspection, not a repository test pass. Runtime recheck: Node v22.16.0, Python 3.13.5, Git 2.47.3; prescribed Bun 1.4.2, local checkout, node_modules, PostgreSQL client, and Docker are unavailable. bun install --frozen-lockfile, bun run test, bun run test:python, typecheck, lint, build, database/browser integration, and deployment are **NOT RUN**.
- **CI evidence:** current-head combined status entries: 0; check runs: 0; workflow runs returned for this SHA: 0. Live branch metadata reports protected: false and required status checks off. CI success is **not established**; no dispatch or deployment was attempted in this run.
- **Whole-project estimates:** implementation completion **47–50%**; production readiness **0–1%**. Low-confidence estimates, not measured metrics. The narrow fail-closed gap is addressed in source, but the broader auth, execution, privacy, integration, and release blockers remain.
- **Have all listed libraries been completely utilized? No.** The workspace manifests and bun.lock declare/import Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests, and production verification are not established. The official MCP SDK v2 remains absent despite accepted ADR-0007; Supermemory/Composio/Nango remain custom adapters without end-to-end production evidence; OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains disabled/absent; Sentry is absent from the inspected lockfile and a direct Playwright workspace dependency is not established.
- **Open blockers:** restore verifiable GitHub Actions execution and required-check enforcement; implement the accepted official MCP SDK v2 / modern protocol with tests; atomic OAuth refresh rotation; Better Auth/Drizzle compatibility and auth migration parity; API-key quota concurrency; workspace provisioning recovery; server-owned approval issuance/atomic consumption/idempotent execution and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and measured citation/retrieval evaluations; durable journal-to-Supermemory reconciliation; complete multi-store privacy export/erasure; genuine provider integrations, observability, and reproducible release gates.
- No secrets were added, no live database/provider was contacted, and nothing was deployed.

---

## 2026-10-29 — Align MCP GET/DELETE behavior with the 2026-07-28 transport

- **Audited live `main` at start:** `27424caa3a48601a4259be26d7d2d8ce1ba214b8`. **Implementation commit pushed directly to `main`:** [`406f357f8a416b96983b33f924d8dcc09f730242`](https://github.com/SH20RAJ/debo/commit/406f357f8a416b96983b33f924d8dcc09f730242). This was the exact `main` tip after the code/spec commit and before this audit-ledger update.
- **Finding (protocol-compliance gap; no exploit reproduced):** `packages/mcp/src/server.ts` returned a synthetic metadata JSON object for `GET /mcp` and advertised `Allow: GET, POST`. The accepted ADR-0007 and MCP 2026-07-28 baseline use Streamable HTTP; that revision removes the standalone GET stream endpoint and requires GET/DELETE to return HTTP 405. Official reference: https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/transports/streamable-http.mdx
- **Fix:** `/mcp` now accepts POST only; GET and DELETE return 405 with `Allow: POST`. The separate `GET /health` liveness endpoint is unchanged. This is a narrow protocol hardening fix, **not** completion of the accepted official MCP SDK v2 migration.
- **Regression coverage:** added a test to `apps/mcp/tests/mcp.test.ts` asserting GET and DELETE both return 405, `Allow: POST`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and the generic method error. The test was authored and re-fetched but **not executed**.
- **Normative alignment:** updated `docs/specs/mcp-spec.md`, `docs/contracts/mcp.md`, and `docs/research/mcp-sdk.md` with the current GET/DELETE behavior and a fresh research check date. No dependency was added.
- **Verification limitations:** source assertions passed during patch preparation, but these are not repository tests. Runtime recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, local checkout, `node_modules`, PostgreSQL client, and Docker are unavailable. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, typecheck, lint, build, database/browser integration tests, and deployment verification are **NOT RUN**.
- **CI finding:** an explicit dispatch of the existing `build-test.yml` workflow on `main` returned HTTP 422: “GitHub Actions has been disabled for this user.” The repository lists both configured workflows as active, but this does not mean Actions execution is enabled. Current commit check runs: 0; current-head workflow runs: 0; combined statuses: 0. CI success is **not established**. No deployment was attempted.
- **Whole-project implementation estimate:** **49–52%**; **production readiness:** **0–1%**. These are low-confidence estimates, not measured metrics. The narrow transport behavior now matches the current GET/DELETE rule, but the custom MCP wire implementation still contradicts ADR-0007's requirement to use the official TypeScript SDK v2.
- **Have all listed libraries been completely utilized? No.** Workspace manifests/lockfile and source imports show Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests, and production verification are not established. Supermemory/Composio/Nango remain custom adapters without end-to-end production evidence. The official MCP SDK v2 remains absent; OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains disabled/absent; Sentry is absent from the inspected lockfile and a direct Playwright workspace dependency is not established.
- **Unresolved blockers:** re-enable GitHub Actions and verify actual workflow runs; establish effective required-check enforcement; migrate custom MCP transport to the accepted official SDK v2 with protocol/security tests; atomic OAuth refresh rotation; Better Auth/Drizzle compatibility and auth migration parity; workspace provisioning recovery; API-key quota races; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and measured citation/retrieval evaluations; journal-to-Supermemory idempotency/reconciliation; complete multi-store privacy export/erasure; end-to-end provider integrations and observability; reproducible install/test/typecheck/lint/build/browser/deployment evidence.
- No secrets were added, no live database/provider was contacted, and nothing was deployed.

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

## 2026-10-28 — Guard disabled journal deletion against cross-origin session requests

- **Audited live main at start:** `7693f54891e511c6ea556448dc95ec59b8244ac7`. **Implementation commit pushed directly to main:** [`bb71c1281535d97c99b866bb9772fa89e2141307`](https://github.com/SH20RAJ/debo/commit/bb71c1281535d97c99b866bb9772fa89e2141307). Verified main immediately after the code push pointed to that implementation commit.
- **Finding (source-level; not runtime-reproduced):** `apps/web/src/app/api/journal/[id]/route.ts` handled `DELETE` by resolving the authenticated tenant before returning HTTP 501, but unlike other cookie-authenticated mutation handlers it did not call `rejectCrossOriginSessionMutation()` first. Deletion remains disabled and the handler performs no mutation; the defect was a mismatch with the normative origin-validation boundary and a future-enable safety gap.
- **Fix:** the journal DELETE handler now runs the shared cookie-session origin guard before `resolveTenantContext()`. Invalid/missing browser origin context is rejected with HTTP 403 before authentication-dependent database/service access. Valid same-origin requests retain the existing fail-closed HTTP 501 behavior; no deletion capability was enabled.
- **Regression coverage:** added journal deletion to the shared cookie-session mutation route matrix, increasing the audited route list from 14 to 15. The route-level case expects cross-origin session requests to be rejected with the standard no-store/security headers. Test source was reviewed but tests were **NOT RUN**.
- **Normative documents:** `docs/specs/security-spec.md` and `docs/contracts/http-api.md` now explicitly include journal deletion in the origin boundary even while deletion remains unavailable.
- **Whole-project implementation estimate:** **50–54%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. The change closes one security-contract gap; it does not resolve the broader journal-to-Supermemory partial-commit/idempotency issue or the other major release blockers. The historical `0/112` checklist count was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace declarations and imports do not prove end-to-end integration, test execution, or production verification. Major declarations include Next.js/React, Better Auth, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Python Docling/FastAPI/Pydantic. Supermemory/Composio/Nango remain custom REST adapters without verified end-to-end production evidence; official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent. Debo's renderer stays opt-in; Stagehand's real runtime remains absent/disabled.
- **Environment recheck:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, PostgreSQL integration/concurrency, browser/security tests, and deployment verification **NOT RUN**.
- **GitHub CI:** at implementation SHA `bb71c1281535d97c99b866bb9772fa89e2141307`, combined status entries, check runs, and associated workflow runs returned zero. Repository-wide Actions history reports 283 historical runs; latest returned run is a failure dated 2026-09-24, not evidence of current-head failure. CI success is **not established**.
- **Unresolved blockers:** journal-to-memory durable idempotent reconciliation; non-atomic OAuth refresh replacement; personal-workspace provisioning failure handling; Better Auth/Drizzle compatibility and auth-migration parity; API-key quota races; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; native durable tenant-bound Neon LangGraph checkpoints; measured citation/retrieval evaluations; complete multi-store privacy export/erasure; genuine provider/workflow integrations; production observability; protocol-specific CSRF/state coverage; reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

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

## Current audit override — empty credential headers cannot bypass cookie-session origin validation (2026-10-28)

- **Main SHA at start of this audit run:** `aed1b73c3e0120c79a4e6e633d5904630e70b002`.
- **Implementation commit pushed directly to main:** [`782b4e56c45eac33773e8ccf8c3faf4b4f6b3ac5`](https://github.com/SH20RAJ/debo/commit/782b4e56c45eac33773e8ccf8c3faf4b4f6b3ac5). This was the verified live `main` head immediately before this audit-ledger update.
- **Finding (source-level; not runtime-reproduced):** `hasBrowserSessionCredential()` treated the mere presence of an `Authorization` or `x-api-key` header as an explicit machine credential. The downstream auth resolver treats an empty header value as absent and can continue with the valid session cookie. Thus a cross-origin request carrying the session cookie plus an empty credential header could skip the origin guard while still using cookie authentication.
- **Fix:** the browser-session discriminator now exempts a request from the origin guard only when `Authorization` or `x-api-key` has a non-empty trimmed value. Empty/whitespace-only values remain subject to cookie-session origin validation.
- **Regression coverage authored:** empty and whitespace-only `Authorization` and `x-api-key` headers must still receive HTTP 403 for a cross-origin cookie-session mutation. Existing non-empty explicit-credential behavior remains covered.
- **Normative docs aligned:** `docs/specs/security-spec.md` and `docs/contracts/http-api.md` now state that empty/whitespace-only credential headers MUST NOT suppress the origin guard.
- **Implementation completion estimate:** **51–56%**; **production readiness:** **0–1%**. These are low-confidence engineering estimates, not measured metrics. The existing `0/112` checklist count was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace declarations/imports do not prove complete end-to-end integration, executed tests, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains absent/disabled.
- **Verification:** implementation, regression tests, security spec and HTTP contract were re-fetched from live GitHub. Tests were authored but **not executed**. Runtime recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, database integration/concurrency, browser/security tests, and deployment verification **NOT RUN**.
- **CI:** at the time checked, the implementation SHA had zero check runs and zero workflow runs returned for that exact SHA. CI success is not established.
- **Unresolved blockers:** broader CSRF-token/protocol-specific protection review; non-atomic OAuth refresh replacement; personal-workspace provisioning failure handling; Better Auth/Drizzle and auth-migration compatibility; API-key quota races; server-owned approval issuance/atomic consumption/idempotent execution; native durable tenant-bound LangGraph checkpoints; measured citation/retrieval evaluations; complete multi-store privacy export/erasure; genuine provider integrations; production observability; and reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — privacy-purge origin guard and Referer edge coverage (2026-10-28)

- **Main SHA at start of this audit run:** `8855983ff401dd25cba59aa2b4a847b02a5b158d`.
- **Implementation commits pushed directly to main:** [privacy-purge guard and origin coverage](https://github.com/SH20RAJ/debo/commit/577606d4e32b24ff242e4bcf918f89e75b7c27b5) and [malformed/cross-origin Referer regression cases](https://github.com/SH20RAJ/debo/commit/eb18e1d5581027bdb6008d3816e4bac9c32e3a82).
- **Finding/fix:** `POST /api/privacy/purge` lacked the shared origin guard despite accepting ambient session cookies. It now rejects invalid/missing browser origin context before owner/session resolution, while remaining HTTP 501 and performing no deletion.
- **Coverage/docs:** the cookie-session suite now includes privacy purge plus same-origin Referer fallback, opaque Origin precedence, malformed Origin, missing Origin/Referer, cross-origin Referer, and malformed Referer cases. Security specification and HTTP API contract now explicitly include the disabled privacy-purge endpoint in the origin boundary.
- **Implementation estimate:** **50–55%**; **production readiness:** **0–1%** (low-confidence estimates; no runtime gates passed in this run). Existing `0/112` checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Declarations/imports do not prove end-to-end integration, executed tests, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand's real runtime remains absent/disabled.
- **Verification:** live source, tests, specs/contracts and diffs were re-fetched from GitHub. Regression tests were authored but **not executed**. Environment recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, DB integration/concurrency, browser/security tests, and deployment verification **NOT RUN**.
- **CI:** current implementation commits had no recorded combined status entries; the workflow connector returned no associated runs (it only exposes pull-request-triggered runs). CI success is not established.
- **Unresolved blockers:** repo-wide CSRF-token and protocol-specific protection audit; non-atomic OAuth refresh replacement; swallowed personal-workspace provisioning failures; Better Auth/Drizzle compatibility and auth-migration mismatch; API-key quota races; approval issuance/atomic consumption/idempotent execution; native durable tenant-bound LangGraph checkpoints; measured grounding evaluations; complete multi-store privacy export/erasure; genuine provider integrations; observability; and reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — privacy-purge origin guard and CSRF edge coverage (2026-10-28)

- **Main SHA audited at start:** `8855983ff401dd25cba59aa2b4a847b02a5b158d`.
- **Implementation commit pushed directly to main:** [`577606d4e32b24ff242e4bcf918f89e75b7c27b5`](https://github.com/SH20RAJ/debo/commit/577606d4e32b24ff242e4bcf918f89e75b7c27b5).
- **Finding:** `POST /api/privacy/purge` accepted ambient Better Auth session cookies without the shared same-origin guard, contrary to the normative security specification, even though the endpoint is currently owner-only and returns HTTP 501 without deleting data.
- **Fix:** applied `rejectCrossOriginSessionMutation()` before owner/session resolution in the purge route. The endpoint remains unavailable and performs no deletion.
- **Regression coverage:** added the purge route to the cookie-session mutation suite; added cases for same-origin Referer fallback only when Origin is absent, opaque/null Origin taking precedence over Referer, malformed Origin, and missing Origin/Referer. Updated the security spec and HTTP API contract to explicitly include privacy purge in the guarded boundary while it remains unavailable.
- **Implementation completion estimate:** **50–55%** (low-confidence estimate; one more cookie-authenticated mutation boundary is guarded and origin edge coverage expanded). **Production readiness:** **0–1%**. Existing `0/112` checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace declarations/imports do not establish full end-to-end integration, executed tests, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo-owned renderer remains opt-in; Stagehand's real runtime remains absent/disabled.
- **Verification:** source/spec/contract diffs were inspected and re-fetched from GitHub. Tests were authored but **not executed**. Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, database integration/concurrency, browser/security tests, and deployment checks **NOT RUN**. No live DB/provider was contacted and nothing was deployed.
- **CI limitation:** the current implementation commit's combined status endpoint returned no status entries and its workflow connector returned no associated runs; that connector only exposes pull-request-triggered runs. CI success is not established.
- **Remaining blockers:** repo-wide CSRF-token completeness and protocol-specific protections still need audit; OAuth refresh consumption/replacement is not atomic; personal-workspace provisioning writes are separate and errors are swallowed; Better Auth/Drizzle compatibility and auth migrations remain mismatched; API-key quota creation can race; approval issuance/atomic consumption/idempotent execution, native durable tenant-bound LangGraph checkpoints, measured grounding evaluations, complete multi-store privacy export/erasure, genuine provider integrations, observability, and reproducible release evidence remain unresolved.
- No deployment or live-provider operation occurred.

---

## Current audit override — cookie-session mutation origin enforcement (2026-10-28)

- **Main SHA audited at start:** `47fbdc6aeba839c47da84378bfcef90e7fd9f330`.
- **Implementation commit pushed directly to main:** [`22b33e483ee7829144ac5ffedc0523a87a0587d6`](https://github.com/SH20RAJ/debo/commit/22b33e483ee7829144ac5ffedc0523a87a0587d6). The implementation SHA was re-fetched as live `main` before this documentation-only follow-up.
- **Finding (source-level; not runtime-reproduced):** the prior same-origin defense covered only `POST /api/workspaces/switch`. Other app-owned state-changing routes accepted ambient Better Auth session cookies without the same explicit origin check, including workspace creation, journal create/update, API-key create/update/revoke/rotate, chat/UI actions, OAuth client registration/deletion, and OAuth consent revocation.
- **Fix:** centralized `rejectCrossOriginSessionMutation()` in `apps/web/src/lib/csrf.ts`. It checks only ambient browser-session cookies; explicit Authorization and `x-api-key` credentials continue through their own auth/scope policies. The helper prefers `Origin`, uses `Referer` only when Origin is absent, and rejects opaque/null, malformed, cross-origin, or missing-both context with HTTP 403 before body parsing or application service/database access. Applied to the state-changing app-owned routes listed above. Better Auth handlers and OAuth protocol endpoints remain under their protocol-specific protections.
- **Normative docs aligned:** `docs/specs/security-spec.md` and `docs/contracts/http-api.md` now state the app-route origin boundary and exclusions. This is defense in depth; it does **not** prove completion of any separate CSRF-token requirement.
- **Regression coverage authored:** `apps/web/tests/cookie-session-csrf.test.ts` covers helper decisions and cross-origin rejection across 13 route handlers (workspace create/switch, journal create/update, API-key create/revoke/update/rotate, UI actions, chat, OAuth client register/delete, and consent revoke). **Tests were not executed.**
- **Whole-project implementation estimate:** **50–55%** (low-confidence engineering estimate; several cookie-authenticated mutation boundaries now share a fail-closed origin guard, while major auth/data/integration blockers remain). **Production readiness:** **0–1%**. Existing `0/112` checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace declarations and source imports do not establish end-to-end integration, test execution, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete official integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in; Stagehand simulation remains disabled and the real runtime is absent. Direct production observability and browser-suite execution remain unverified.
- **Verification limitations:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, database integration/concurrency tests, browser/security tests, and deployment checks **NOT RUN**. The implementation commit has zero recorded status entries and zero associated workflow runs; CI success is not established. The branch-protection endpoint returned HTTP 403, so its full configuration could not be inspected.
- **Remaining blockers:** any separate repository-wide CSRF-token requirement; OAuth refresh consumption/replacement is not atomic; personal-workspace provisioning writes are separate and errors are swallowed; Better Auth/Drizzle peer ranges and auth migrations remain mismatched; active API-key creation can race quotas; approval issuance/consumption and idempotent executors, native durable tenant-bound LangGraph checkpointing, measured model-grounding evaluations, complete multi-store privacy export/erasure, genuine provider integrations, observability, and reproducible release evidence remain unresolved.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — cookie-authenticated workspace-switch CSRF boundary (2026-10-28)

- **Main SHA audited at start:** `a78b8f54f4d4261db5118bc5eddd42ac646802f8`.
- **Implementation commit pushed directly to main:** [`b17a98519ceed3a76e1072f9353ecb40806c7649`](https://github.com/SH20RAJ/debo/commit/b17a98519ceed3a76e1072f9353ecb40806c7649).
- **Finding (source-level; not runtime-reproduced):** `POST /api/workspaces/switch` mutates a session's active workspace using a Better Auth cookie but did not validate browser origin context. Separately, `resolveSessionIdentity()` used an unanchored cookie-name match, so a malformed cookie name containing `better-auth.session_token=` as a substring could be treated as a session cookie candidate.
- **Fix:** added a same-origin request validator that prefers `Origin` and falls back to `Referer` only when Origin is absent. Cookie-authenticated workspace-switch requests now reject cross-origin, opaque/null, malformed, or missing-both origin context with HTTP 403 before service/database access. Session cookie parsing now requires a cookie-name boundary and supports the documented `__Secure-` / `__Host-` prefixes. Security spec and HTTP API contract were updated. This is a route-specific origin defense, not completion of the repository-wide CSRF-token requirement.
- **Regression coverage authored:** same-origin Origin, same-origin Referer fallback, cross-origin/null/missing/malformed cases, route-level cross-origin rejection before service access, malformed cookie-name rejection, and secure-prefixed session cookie acceptance. **Tests were not executed.**
- **Whole-project implementation estimate:** **49–54%** (low-confidence engineering estimate; one cookie-authenticated mutation boundary and session-cookie parsing path are hardened, while broad auth persistence and integration blockers remain). **Production readiness:** **0–1%**. Existing `0/112` checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace declarations and imports do not prove end-to-end integration, test execution, or production verification. Custom Supermemory/Composio/Nango adapters are not counted as complete official integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo-owned renderer remains opt-in; Stagehand simulation remains disabled and the real runtime is absent. Direct production observability and browser-suite execution remain unverified.
- **Verification limitations:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL client, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, database integration/concurrency tests, browser/security tests, and deployment checks **NOT RUN**. The implementation commit has zero recorded status entries and zero check runs; Actions returned zero workflow runs for this SHA. `main` is unprotected and required status checks are disabled. CI success is not established.
- **Remaining blockers:** repository-wide CSRF-token enforcement for other cookie-authenticated mutations remains incomplete/unverified; OAuth refresh consumption/replacement is not atomic; personal-workspace provisioning writes are separate and errors are swallowed; Better Auth/Drizzle peer ranges and auth migrations remain mismatched; active API-key creation can race quotas; approval issuance/consumption and idempotent executors, native durable tenant-bound LangGraph checkpointing, measured model-grounding evaluations, complete multi-store privacy export/erasure, genuine provider integrations, observability, and reproducible release evidence remain unresolved.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — deterministic session workspace selection (2026-10-28)

- **Main SHA audited at start:** `605297ad52c120aab1232ab8521c766a5487938c`.
- **Implementation state SHA verified after corrective follow-ups:** `56cca19de4f4ae45ba1700f12edd412c03c6017f`.
- **Implementation commits pushed directly to main:**
  - [`815a4a7677f4165e64eb0ddadfad0bcff1e25bfe`](https://github.com/SH20RAJ/debo/commit/815a4a7677f4165e64eb0ddadfad0bcff1e25bfe) — middleware guard, regression tests, and normative spec updates.
  - [`c2e86ca6e32c69b7d4d09c6bb139b9f105978752`](https://github.com/SH20RAJ/debo/commit/c2e86ca6e32c69b7d4d09c6bb139b9f105978752) — made workspace switching independent of active tenant resolution.
  - [`56cca19de4f4ae45ba1700f12edd412c03c6017f`](https://github.com/SH20RAJ/debo/commit/56cca19de4f4ae45ba1700f12edd412c03c6017f) — corrected over-escaped session credential regexes found during post-push review.
- **Finding (source-level; not runtime-reproduced):** when `activeWorkspaceId` was null, `packages/auth/src/middleware.ts` queried user memberships with an unordered `LIMIT 1`. A user with multiple memberships could be bound to an arbitrary tenant. The old workspace-switch route called `resolveTenantContext()` first, which would prevent recovery once ambiguous context was rejected.
- **Fix:** added `resolveSessionIdentity()` to validate the database-backed session without requiring an active workspace; auto-selection now queries at most two memberships, selects/caches only the unique membership, and returns 403 for multiple memberships without mutating session state. `apps/web/src/app/api/workspaces/switch/route.ts` now uses that session-only identity and then calls the existing service method to verify target membership and update the active workspace. Security spec and HTTP contract now explicitly define this behavior.
- **Regression coverage authored:** session identity without active workspace; single-membership auto-selection/cache; ambiguity rejection with no cache update; explicit active workspace selection. **No test was executed this run.**
- **Whole-project implementation estimate:** **48–53%** (low-confidence engineering estimate; one important tenant-context ambiguity is addressed, while authentication persistence, integration, and runtime verification remain unresolved). **Production readiness:** **0–1%**. Existing `0/112` checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare/source-use major UI, auth, database, agent, workflow, storage, and document-processing libraries, but end-to-end integration, test execution, and production verification are not established. Custom Supermemory/Composio/Nango REST adapters are not counted as full official integrations. Official MCP SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in. Stagehand simulation remains disabled and its real runtime is absent. Direct production observability and browser-suite execution are unverified.
- **Library inventory:**

| Library/subsystem | Declared | Source use | End-to-end integrated | Tests executed this run | Production verified |
|---|---|---|---|---|---|
| Next.js, React, BlockNote, Mantine, Radix UI, Tailwind | Yes | Yes | Browser journeys unverified | No | No |
| Better Auth + API-key plugin | Yes | Yes | Provisioning, peer compatibility, migration parity unresolved | No | No |
| Drizzle ORM + Neon | Yes | Yes | Schema/migration and transaction behavior unverified | No | No |
| LangGraph JS + LangChain Core | Yes | Yes | Native durable tenant-bound checkpointing unverified | No | No |
| Trigger.dev 4.x | Yes | Yes | Durable execution/scheduling unverified | No | No |
| AWS S3 SDK / Cloudflare R2 | Yes | Adapter source exists | Full storage lifecycle unverified | No | No |
| Docling / FastAPI / Pydantic | Python requirements | Worker source exists | Worker/artifact pipeline unverified | No | No |
| Supermemory | Custom REST adapter; official SDK absent | Yes | Provider operations and tenant isolation unverified | No | No |
| Composio / Nango | Custom REST adapters; intended official SDK integration absent | Yes | End-to-end operations unverified | No | No |
| Stagehand | Real runtime absent; simulation disabled | Fail-closed adapter | Not integrated | No | No |
| Official MCP TypeScript SDK v2 | Absent; custom MCP adapter exists | Custom implementation | Official protocol integration unverified | No | No |
| OpenUI Lang / CopilotKit / assistant-ui | Absent; Debo-owned renderer exists | Custom renderer | Official runtime absent; renderer opt-in | No | No |
| OpenTelemetry / LangSmith | Related packages in lockfile; direct instrumentation unverified | Partial/unverified | End-to-end tracing unverified | No | No |
| Sentry | Not in inspected lockfile | Unverified | Not established | No | No |
| Playwright | Direct workspace dependency not established; appears as optional peer | Unverified | Browser suite not executed | No | No |

- **Runtime:** Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`. Bun `1.4.2`, PostgreSQL tooling, Docker, local checkout, and `node_modules` are unavailable.
- **Verification:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, PostgreSQL integration/concurrency tests, browser/security tests, and deployment checks **NOT RUN**. The current implementation head `56cca19de4f4ae45ba1700f12edd412c03c6017f` has zero check runs and zero commit-status entries; no workflow run is associated with that SHA. The latest visible repository-wide push workflow is a failure dated 2026-09-24. CI success is not established. Branch-protection details could not be retrieved because the endpoint returned HTTP 403.
- **Remaining blockers:** OAuth refresh rotation still consumes the old token separately from replacement issuance; personal-workspace provisioning uses separate writes and swallows errors; Better Auth/Drizzle peer mismatch and auth schema/migration drift; API-key creation quota race; approval issuance/atomic consumption and real idempotent executors; native durable tenant-bound LangGraph checkpointing; genuine model-backed reasoning and measured citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end provider integrations; production observability; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — OAuth token service role allowlist follows canonical hierarchy (2026-10-28)

- **Main SHA audited for this documentation update:** `d8da99a1248b61dab39be0f9c27ca524b67a7b03`.
- **Implementation commit:** [`92ed7e9c05e56489f1e958aca851ef2db72a3aa1`](https://github.com/SH20RAJ/debo/commit/92ed7e9c05e56489f1e958aca851ef2db72a3aa1).
- **Finding:** `packages/auth/src/oauth/token-service.ts` duplicated the tenant role set in `VALID_TENANT_ROLES`. Current roles included viewer, but a future canonical role addition could leave OAuth token issuance, refresh, and access-token verification out of sync with `@debo/permissions`.
- **Fix:** derive accepted roles from `ROLE_HIERARCHY` and add a regression test that verifies an access token for every role in the canonical hierarchy.
- **Whole-project implementation estimate:** **51–56%** (low-confidence engineering estimate). **Production readiness:** **0–1%**. Existing **0/112** checklist evidence was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Declared/imported libraries are not all verified end-to-end. Supermemory/Composio/Nango use custom REST adapters without verified end-to-end behavior. Official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo-owned renderer remains opt-in; Stagehand simulation is disabled and the real runtime is absent; direct production observability and browser-suite execution remain unverified.
- **Verification:** regression test authored but **not run**. Runtime recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL tooling, Docker, local checkout, and `node_modules` unavailable. Frozen install, JS/Python tests, typecheck, lint, build, PostgreSQL integration/concurrency tests, browser/security tests, and deployment checks **NOT RUN**. GitHub API returned zero visible Actions runs/checks for the audited head; CI success is not established. Branch object reported `protected: false`; branch-protection endpoint returned 403 to this integration.
- **Remaining blockers:** non-atomic/swallowed personal-workspace provisioning; Better Auth/Drizzle peer mismatch; account/verification/session/API-key migration drift; API-key quota race; approval issuance/atomic consumption and real idempotent executors; native durable tenant-bound LangGraph checkpointing; model-backed grounding/evaluations; complete multi-store privacy export/erasure; genuine provider integrations; observability and reproducible release evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — MCP viewer role rejected by duplicated runtime allowlists (2026-10-28)

- **Main SHA audited at start:** `f1e62bfb89ecb50c4fb8ad6abb279372d7c0190c`.
- **Implementation commit pushed directly to main:** `861a264eb7b9f553070b37292abaf8b45770491c` — https://github.com/SH20RAJ/debo/commit/861a264eb7b9f553070b37292abaf8b45770491c.
- **Finding (source-level; not runtime-reproduced):** `packages/auth/src/resolver.ts` and `packages/auth/src/tokens.ts` each maintained a role allowlist containing owner/admin/member/guest but omitting the canonical `viewer` role. This contradicted `TenantRole`, `ROLE_HIERARCHY`, accepted ADR-0015, ADR-0014, the security specification, and the MCP specification. Signed-token issuance/verification rejected viewer claims, and canonical membership resolution rejected a database-owned viewer role. This denied legitimate read-only viewer identity; it did not grant extra privileges.
- **Fix:** both runtime validators now derive accepted role names from `ROLE_HIERARCHY` instead of duplicating a list. Added a regression case in `packages/auth/tests/auth.test.ts` proving a signed viewer identity resolves to the database-owned viewer role. Existing tests for canonical role rebinding and rejecting missing membership remain in place. MCP tool scopes remain a separate capability gate.
- **Whole-project implementation estimate:** **50–55%** (low-confidence engineering estimate; a real role-model inconsistency is fixed, but authentication persistence and other production subsystems remain unresolved). **Production readiness:** **0–1%**. The existing **0/112** checklist record was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace manifests/lockfile and source imports show use of Next.js/React/UI packages, Better Auth/API-key, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests, and production verification are not established. Supermemory, Composio, and Nango use custom REST adapters without verified end-to-end behavior. Official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in. Stagehand's simulation remains disabled and the real runtime is absent. Direct production OpenTelemetry/LangSmith/Sentry instrumentation is unverified; Playwright is in the lockfile but browser tests have not run.
- **Verification/limitations:** live `main`, recent commits/diffs, `AGENTS.md`, architecture index/system overview/agent harness, ADR-0009 and ADR-0014–0017, security/MCP specs, HTTP/MCP/approval contracts, research index and MCP SDK research, roadmap/phases/backlog/definition of done, manifests, lockfile, status and audit files were reviewed. Post-push source diff confirms both role allowlists derive from the canonical hierarchy and the viewer regression test is present. The test was **authored but not executed**. Runtime: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun `1.4.2`, PostgreSQL tooling, Docker, local checkout, and `node_modules` are unavailable. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, PostgreSQL integration/concurrency tests, browser/security tests, and deployment checks were **NOT RUN**. The implementation commit has zero status entries; no workflow run is associated with current main, and the newest repository-wide Actions run is the failed `Verify Debo` run from 2026-09-24. This is not evidence of a passing CI run.
- **Other open blockers rechecked:** personal-workspace provisioning still uses separate writes in an after-hook and swallows errors; Better Auth 1.7.7/Drizzle peer ranges remain mismatched with the locked ORM/Kit versions; accounts/verifications and session/API-key migration parity remain unresolved; active API-key creation can race the plan quota; approval/executor integration, native durable tenant-bound LangGraph checkpointing, model-backed grounding/evaluations, complete multi-store privacy erasure/export, real provider integrations, observability, and reproducible release gates remain unverified.
- **Next safe milestone:** align the remaining role validators/allowlists with canonical roles (this round addresses the MCP token/resolver paths), then restore the prescribed runtime and validate authentication/migration behavior. Do not deploy or call live providers.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — personal workspace provisioning is non-atomic and failures are swallowed (2026-10-28)

- **Main SHA audited at start:** `1d8e3d34cda74747865e5363e2a2d299f9ff3b76`.
- **Finding (source-level; not runtime-reproduced):** `packages/auth/src/better-auth.ts` provisions a personal workspace in `databaseHooks.user.create.after` using two separate writes: insert `workspaces`, then insert `workspace_members`. A surrounding `catch` only logs the error and returns normally. If the first write fails, the newly created user can remain without a personal workspace; if the second fails, a workspace can remain without its expected owner membership. The hook runs after user creation, so merely rethrowing is not sufficient to make signup and provisioning atomic.
- **Architecture/source-of-truth impact:** conflicts with accepted ADR-0015 (workspace-centric tenancy), ADR-0016 (Better Auth with Debo-owned canonical workspace membership), the security spec's deterministic tenant resolution, and Phase 2 exit criteria requiring successful personal-workspace provisioning. The schema currently shows ordinary workspace/member indexes; any retry design must also verify uniqueness/idempotency guarantees rather than blindly repeating inserts.
- **Disposition:** no application-code change was made. Bun 1.4.2, a local checkout/node_modules, PostgreSQL tooling, and Docker are unavailable. It would be unsafe to guess whether this Better Auth post-create hook can be made transactionally atomic with the user insert. A safe remediation must provide an idempotent transaction for workspace + owner membership, a deliberate repair/retry path for users whose post-create hook failed, clear signup semantics, and tests for both insert failures, retries, and concurrent provisioning. Throwing from the current after-hook alone is not a complete fix.
- **Whole-project implementation estimate:** **49–54%** (low-confidence engineering estimate; a foundational user lifecycle can leave partially provisioned identity/tenant state). **Production readiness:** **0–1%** (authentication persistence and release evidence remain unverified). The existing **0/112** checklist record was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare and source-use Next.js/React/UI packages, Better Auth/API-key, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests, and production verification are not established. Supermemory, Composio, and Nango use custom REST adapters without verified end-to-end behavior. The official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; Debo's renderer remains opt-in. Stagehand's simulation is disabled and the real runtime is absent. Direct production OpenTelemetry/LangSmith/Sentry instrumentation is unverified; Playwright is in the lockfile but browser tests have not run.
- **Verification/limitations:** inspected the live `main` ref, the latest commit and diff, `AGENTS.md`, architecture index/system overview/agent harness, accepted ADR-0009 and ADR-0014–0017, security and privacy specs, HTTP API contract, research index, roadmap/phases, backlog/definition of done, package manifests, `bun.lock`, `PROJECT_STATUS.md`, and this audit report. Runtime recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun, PostgreSQL client, Docker, local checkout, and `node_modules` are absent. `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, PostgreSQL integration/concurrency tests, browser/security smoke tests, and deployment checks were **NOT RUN**. The current commit has no recorded status entries; the available commit-workflow wrapper returned no runs (it only surfaces PR-triggered runs), and the repository Actions API returned `total_count: 0` at inspection. This is not evidence of a passing CI run.
- **Next safe milestone:** design the provisioning lifecycle around the actual Better Auth hook semantics and Drizzle transaction capabilities; add failure/retry/concurrency tests, then run the prescribed frozen install, typecheck, full tests, and fresh-install/upgrade checks against disposable PostgreSQL. Do not deploy or call live providers.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — Better Auth/Drizzle compatibility gate (2026-10-28)

- **Main SHA audited at start:** 1b927b4f3bd011ef6afa44beb2cb57ce6132a9cd.
- **Confirmed dependency mismatch:** better-auth and @better-auth/api-key are declared at ^1.7.7; packages/auth and packages/db declare drizzle-orm ^0.39.3, while packages/db declares drizzle-kit ^0.30.5. bun.lock resolves 0.39.3 and 0.30.6. The versioned [Better Auth v1.7.7 package manifest](https://github.com/better-auth/better-auth/blob/v1.7.7/packages/better-auth/package.json) specifies peer ranges drizzle-orm ^0.45.2 or >=1.0.0-rc.1 <2.0.0, and drizzle-kit >=0.31.4 or >=1.0.0-beta.1. The locked versions are outside those ranges. This is a compatibility/release blocker, **not a reproduced runtime failure**; upstream marks these peer dependencies optional and no install/typecheck/runtime test ran.
- **Tooling drift:** root @better-auth/cli is declared ^1.4.21 and locked to 1.4.21 while runtime Better Auth is 1.7.7. Review actual use and schema-generation compatibility before changing it.
- **Authentication migration blockers remain:** migrations do not create accounts or verifications; user_sessions schema and migration disagree on token and updated_at; the api_keys migration does not provide all fields expected by the current schema. Migration 0001_oauth_provider_security.sql does add users.email_verified and users.image, so those columns are not outstanding defects.
- **Quota status:** disabled-key re-enablement remains fail-closed. Creation still performs an advisory count followed by INSERT ... SELECT that rechecks current workspace/role/plan but does not atomically enforce the active-key count; concurrent creation can exceed plan quota.
- **Implementation completion:** **51–56%** (low-confidence estimate; confirmed dependency incompatibility and unresolved authentication persistence lower confidence). **Production readiness:** **0–2%**. Existing checklist record remains **0/112 requirements verified**, not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Manifests/lockfile and source show use of Next.js/React/UI packages, Better Auth/API-key, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2 and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests and production verification are not established. Supermemory, Composio and Nango use custom REST adapters without verified end-to-end behavior. Official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit and assistant-ui are absent; Debo's renderer remains opt-in. Stagehand simulation is disabled and the real runtime is absent. Direct production OpenTelemetry/LangSmith/Sentry instrumentation is unverified; Playwright is in the lockfile but browser tests have not run.
- **Verification/limitations:** live main, recent commits/diffs, AGENTS.md, architecture, ADR-0009 and ADR-0014–0019, relevant security/plans/privacy/agent/connector/data/deployment specs, approval/checkpoint/provider contracts, research, roadmap/backlog/definition-of-done, manifests, bun.lock, status/audit, API-key service, Better Auth config and migrations were reviewed. Upstream compatibility was checked against the versioned v1.7.7 package manifest. **No code or dependency changes were made this round.** bun install --frozen-lockfile, bun run test, bun run test:python, bun run typecheck, bun run lint, bun run build, PostgreSQL concurrency/fresh-install/upgrade tests, browser/security tests and deployment checks were **NOT RUN** because Bun 1.4.2, PostgreSQL tooling, Docker, local checkout and node_modules are unavailable. Commit status is empty and Actions API returned zero runs; this does not establish CI success.
- **Next safe milestone:** align Better Auth 1.7.7 with supported Drizzle ORM/Kit versions, regenerate bun.lock with Bun, then run frozen install/typecheck/tests and fresh-install/upgrade tests against disposable PostgreSQL. Preserve explicit legacy-session invalidation/rotation handling. Do not hand-edit the lockfile or deploy.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — fail closed on API-key re-enablement without atomic quota reservation (2026-10-28)

- **Main SHA audited at start:** `8e43b9f708fe21b79aaca191a9da8df3b8b8b84b`.
- **Implementation commit / main SHA after code push:** [`c11e0b29e91884db76d3083f5e81ef657d2a286c`](https://github.com/SH20RAJ/debo/commit/c11e0b29e91884db76d3083f5e81ef657d2a286c).
- **Finding:** `updateApiKey({ enabled: true })` could reactivate a disabled API key without an atomic active-key quota reservation. The separate creation quota preflight also remains race-prone, so re-enabling was not safe to permit.
- **Change:** the conditional update now requires `api_keys.enabled = true` when `enabled: true` is requested. Already-enabled keys can receive idempotent enabled updates; disabled keys cannot be re-enabled until a database-enforced reservation is implemented. Disabling keys and ordinary metadata/scope updates remain available. The mutation test fixture now provides the workspace-plan lookup used by the service, and a regression test asserts the enabled-state predicate and fail-closed no-row behavior.
- **Normative updates:** `docs/specs/security-spec.md` defines this temporary fail-closed gate; `docs/specs/plans-spec.md` explicitly records that concurrent key creation remains unresolved and re-enablement is intentionally unavailable pending quota reservation and PostgreSQL concurrency tests.
- **Implementation completion estimate:** **53–58%** (low-confidence source-presence estimate; this closes one unsafe transition but does not complete a production subsystem). **Production readiness:** **0–2%**. The existing checklist record remains **0/112 requirements verified**; it was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare and source-use Next.js/React/UI packages, Better Auth/API-key, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Docling/FastAPI/Pydantic, but end-to-end integration, executed tests, and production verification are not established. Supermemory, Composio, and Nango use custom REST adapters without verified end-to-end provider behavior. The official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui are absent; the Debo-owned renderer remains opt-in. Stagehand's simulated behavior is disabled and its real runtime is absent. Direct production OpenTelemetry/LangSmith/Sentry instrumentation is not established; Playwright is in the lockfile but browser tests have not run.
- **Verification evidence/limitations:** live `main`, recent commits/diffs, AGENTS.md, architecture, ADR-0015/0016/0017/0018/0019, security/data/plans/privacy/connector specs, HTTP/approval/checkpoint/provider contracts, research index and relevant provider research, roadmap/backlog/phases/task records, package manifests, `bun.lock`, status/audit/schedule records, API-key service, migration chain, and regression tests were reviewed. The implementation commit diff was fetched before moving `main`; after push the branch head was re-fetched. Regression tests are authored but **NOT RUN**. `bun install --frozen-lockfile`, repository tests, Python tests, typecheck, lint, build, PostgreSQL integration/concurrency tests, browser/security smoke tests, and deployment checks were **NOT RUN** because Bun 1.4.2, PostgreSQL tooling, Docker, a local checkout, and local `node_modules` are unavailable. Current commit status/workflow results are reported in the run summary; zero results do not establish CI success.
- **Remaining blockers:** active-key creation quota race and database-enforced quota reservation; Better Auth schema/migration reconciliation and safe legacy-session handling; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; real secure Stagehand runtime; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end authentication/tenant isolation; genuine provider/workflow integration; observability; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — align workspace membership schema with canonical viewer role (2026-10-28)

- **Main SHA audited at start:** `8042ea6a4365fdb996ec43559169fe409660088e`.
- **Implementation commit / main SHA after code push:** [`758708761a25741af3f0fd6cf6d4eb215d5de6a2`](https://github.com/SH20RAJ/debo/commit/758708761a25741af3f0fd6cf6d4eb215d5de6a2).
- **Finding:** accepted ADR-0015, `TenantRole`, `WorkspaceMember`, the canonical RBAC hierarchy, and the normative security spec all include the read-only `viewer` role, but `packages/db/src/schema/workspaces.ts` declared `workspaceMembers.role` as `owner | admin | member | guest`. The database package's inferred membership type therefore contradicted the canonical role model.
- **Fix:** added `viewer` to the Drizzle text-column enum metadata and added a regression assertion in `packages/db/tests/schema.test.ts` that the complete role list is `owner, admin, member, viewer, guest`. Drizzle's `text({ enum })` option provides TypeScript inference rather than a PostgreSQL enum/check constraint, so this type-alignment change does not itself require a SQL migration.
- **Verification:** live main and recent history/diffs were inspected; the role ADR, architecture overview, security spec, HTTP contract, research index, roadmap, status/audit docs, package manifests, lockfile, schema, and tests were reviewed. The implementation commit was re-fetched and confirmed as the live main head. The schema test is authored but **NOT RUN**. `bun install --frozen-lockfile`, repository tests, Python tests, typecheck, lint, build, PostgreSQL integration, browser/security smoke tests, and deployment checks were **NOT RUN**: Bun 1.4.2, PostgreSQL tooling, Docker, a local checkout, and local `node_modules` are unavailable. Current commit check runs/statuses: **0**; workflow runs for the implementation SHA: **0**. The `main` branch is unprotected and required status checks are disabled. No database/provider was contacted and nothing was deployed.
- **Implementation completion estimate:** **54–59%** (low-confidence source-presence estimate; a role-model mismatch was closed, but code gates remain unexecuted). **Production readiness:** **0–2%**. Existing recorded checklist: **0/112 requirements verified**, not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Inventory: Next.js/React/UI libraries and Better Auth/API-key/Drizzle/Neon are declared and source-used but end-to-end journeys/migration parity are unverified; LangGraph/LangChain and Trigger.dev source exists but durable execution is unverified; S3/R2 and Docling/FastAPI/Pydantic adapters exist but complete lifecycles are unverified; Supermemory, Composio, and Nango use custom REST adapters without verified end-to-end provider integration; Stagehand's simulation is disabled and its real browser runtime is absent; the official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui are absent; the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright is in the lockfile but browser tests have not run.
- **Remaining blockers:** Better Auth schema/migration reconciliation and safe legacy-session handling; atomic active API-key quota reservation/re-enablement; server-owned approval issuance, atomic one-time consumption, idempotent executors and ambiguous-provider recovery; real secure Stagehand runtime; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and citation/retrieval evaluations; multi-store privacy export/erasure; end-to-end auth/tenant isolation; genuine provider/workflow integration; observability; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.

---

## Current audit override — canonicalize authentication role hierarchy and correct migration evidence (2026-10-28)

- **Main SHA audited at start:** `0f4c4bd953ce08424a8820c2b6221641c8b28d91`.
- **Implementation commit / main SHA after code push:** [`10ef00458b9103cae757696d5bbd062826b16a26`](https://github.com/SH20RAJ/debo/commit/10ef00458b9103cae757696d5bbd062826b16a26).
- **Finding fixed:** `TenantRole` already included `viewer`, but `packages/auth/src/middleware.ts` duplicated a hierarchy typed as `Record<TenantRole, number>` without `viewer`. This contradicts accepted ADR-0015 and the normative security spec, and is a likely TypeScript compilation error. The fallback score also meant viewer role checks were not aligned with the canonical hierarchy.
- **Fix:** the auth middleware now imports `ROLE_HIERARCHY` from `@debo/permissions` and delegates comparisons to that single canonical map. Added `packages/auth/tests/middleware-role-hierarchy.test.ts` for viewer/read-only thresholds and owner/admin/member behavior. Tests are authored but **NOT EXECUTED**.
- **Migration finding rechecked and corrected:** earlier audit wording that `email_verified` and `image` remain absent was inaccurate: `0001_oauth_provider_security.sql` adds both columns. The broader migration blocker remains: tracked migrations `0000`–`0005` do not create the schema-declared `accounts` and `verifications` tables; the `user_sessions` schema expects `token` and `updated_at` while the initial migration creates `token_hash` and omits those fields; and the schema-declared API-key columns are not reconciled by the tracked migration chain. No database was contacted and no migration was attempted.
- **Implementation completion estimate:** **53–58%** (low-confidence source-presence estimate; this fixes a likely auth typecheck blocker, but the change is not compiled or tested). **Production-readiness estimate: 0–2%**. The recorded checklist remains **0/112 requirements verified**; it was not independently recalculated.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare and source-use major Next.js/React/UI, Better Auth/API-key, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Python Docling/FastAPI/Pydantic components, but complete integration, executed tests, and production verification are not established. Supermemory, Composio, and Nango still use custom REST adapters without verified official-SDK integration. Official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui are absent; the Debo-owned renderer remains opt-in. Direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established. Playwright appears in the lockfile but browser tests have not run. Stagehand remains disabled/fail-closed rather than simulating browser success.
- **Verification:** live `main`, recent commit history/diffs, AGENTS.md, architecture/ADR/spec/contract/research/planning docs, status/audit records, workspace manifests, lockfile references, role source/tests, auth schema, and migrations were inspected. Implementation diff and live ref were re-fetched after push. Source review is not a repository test pass.
- **Gates NOT RUN:** `bun install --frozen-lockfile`, repository tests, Python tests, typecheck, lint, build, PostgreSQL fresh-install/upgrade/concurrency tests, browser/security smoke tests, and deployment checks. Runtime recheck: Node `v22.16.0`, Python `3.13.5`, Git `2.47.3`; Bun, `psql`, Docker, local checkout, and `node_modules` are unavailable. The implementation commit has zero check runs and zero status entries; the latest visible `Verify Debo` run is a failure from 2026-09-24 at `a0272adea567616c65e63d97d9e495fd597b0e2a`. CI success is not established.
- **Remaining blockers:** Better Auth schema/migration reconciliation and safe legacy-session handling; atomic active API-key quota reservation/re-enablement; server-owned approval issuance/atomic consumption/idempotent executors and ambiguous-provider recovery; real Stagehand runtime with safe egress; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end auth/tenant isolation; genuine provider/workflow integrations; observability; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database or external provider was contacted; nothing was deployed.

---

## Current audit override — enforce journal role capabilities and model the canonical viewer role (2026-10-27)

- **Main SHA audited at start:** `e719df2e71f0fa8eae9e4f8ab8ed2054a4e1a4e6`. **Main SHA after the implementation push:** `40ac5611eef379dc6e1c988d5fad5772277e6bb5`.
- **Implementation commit:** [`40ac5611eef379dc6e1c988d5fad5772277e6bb5`](https://github.com/SH20RAJ/debo/commit/40ac5611eef379dc6e1c988d5fad5772277e6bb5), pushed directly to `main` with expected-SHA fast-forward-only ref update.
- **Finding:** accepted ADR-0015 and the security specification recognize `viewer`, but `TenantRole`, `WorkspaceMember`, and the RBAC hierarchy omitted it. More importantly, journal collection/item GET, POST, and PUT routes resolved an authenticated tenant but did not call the deterministic role checker before repository or memory-provider access. OAuth/API-key scopes are not substitutes for role authorization; a scoped write token must not bypass the member-or-higher write rule.
- **Fix:** the canonical TypeScript role model now includes `viewer`. The role hierarchy is owner (40), admin (30), member (20), viewer (15), guest (10); viewer and guest can read, while member-or-higher can write. Journal GET handlers call `assertCan(ctx, 'read')`; POST/PUT call `assertCan(ctx, 'write')` before body parsing or repository/provider access. The security spec and HTTP contract explicitly state that scopes and RBAC are cumulative.
- **Regression coverage:** extended `packages/permissions/tests/permissions.test.ts` for viewer hierarchy/read-only behavior and added `apps/web/tests/journal-role-authorization.test.ts` to guard role checks before body parsing and data access. Tests are authored but **NOT EXECUTED**.
- **Implementation completion estimate:** **56–61%** (low-confidence; reduced from the prior estimate because the earlier audit overestimated completion of the journal authorization boundary). **Production-readiness estimate: 0–5%** (low-confidence; critical integrations and release gates remain unverified). The repository's recorded formal verification evidence remains **0/112 checklist requirements verified**; the checklist itself has not been freshly executed or independently recalculated in this run.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare and source-use Next.js/React/UI packages, Better Auth/API-key plugin, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Python Docling/FastAPI/Pydantic, but complete end-to-end integration, tests, and production verification are not established. Supermemory, Composio, and Nango remain custom REST adapters without verified official-SDK integration. The official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit, and assistant-ui remain absent; the Debo-owned renderer stays opt-in. Direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright is present in the lockfile but browser tests have not run. Stagehand remains disabled and fails closed rather than simulating browser success.
- **Verification limits:** live `main`, recent commits/diffs, relevant governance docs, accepted ADR-0015/ADR-0019, security spec, HTTP contract, roadmap, permission code, journal routes, and dependency manifest/lockfile were inspected. The implementation commit diff and live ref were re-fetched. Source assertions are not repository test passes. Node `v22.16.0` and Python `3.13.5` are available; Bun, PostgreSQL tooling, Docker, local checkout, and `node_modules` are unavailable. `bun install --frozen-lockfile`, repository tests, Python tests, typecheck, lint, build, PostgreSQL integration/concurrency, browser/security smoke tests, and deployment checks are **NOT RUN**. The implementation commit has zero check runs and zero commit-status entries; the latest visible workflow remains the failed `Verify Debo` run from 2026-09-24 at `a0272adea567616c65e63d97d9e495fd597b0e2a`. CI success is not established.
- **Remaining blockers:** atomic active API-key quota reservation and quota-safe re-enablement; Better Auth schema/migration reconciliation; server-owned approval issuance, atomic consumption, idempotent executors and ambiguous-provider recovery; real Stagehand runtime with safe egress; durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end authentication/tenant isolation; genuine provider/workflow integrations; production observability; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — serialize OAuth client mutations against membership revocation (2026-10-27)

- **Main SHA audited at start:** `0641b761693341d1d2bbee7fb9ba16e42b25349a`. The current ref was compared with `main` before implementation and was identical.
- **Implementation commit:** [`7809e3a0945cef9a2ea5c6d1f2eebfe5bca05ea5`](https://github.com/SH20RAJ/debo/commit/7809e3a0945cef9a2ea5c6d1f2eebfe5bca05ea5). **Post-review correction:** [`117e58c60e4c83199932bfad75bf47f6e4df11a2`](https://github.com/SH20RAJ/debo/commit/117e58c60e4c83199932bfad75bf47f6e4df11a2), removing two unused imports discovered during review. Both were pushed directly to `main` with expected-SHA, fast-forward-only ref updates. The main SHA immediately before this documentation update was `117e58c60e4c83199932bfad75bf47f6e4df11a2`.
- **Finding:** `POST /api/oauth/clients` relied on the route's earlier role resolution before inserting a client, and `DELETE` scoped by client/workspace but did not recheck the actor's current membership in the delete statement. A role revocation between request authorization and the database mutation could therefore leave the mutation authorized by stale context.
- **Fix:** Registration now performs an `INSERT ... SELECT` with materialized row-locking CTEs for the canonical workspace and current owner/admin/member membership; it returns a one-time secret only after exactly one authorized row was inserted. Deletion now receives the canonical actor ID and uses a workspace/member-locking CTE plus a current owner/admin predicate in the same delete statement. The route returns 404 rather than success if no authorized row was removed. Route-level role checks remain early rejection only.
- **Normative alignment:** updated `docs/specs/security-spec.md`, `docs/contracts/http-api.md`, and `docs/architecture/oauth2-provider.md`. ADR-0019 remains accepted; no dependency or architecture selection changed.
- **Regression coverage added:** SQL-shape assertions for locked current-membership registration/deletion, fail-closed registration when no authorized row is returned, false on no-row deletion, and route actor propagation/non-admin denial. Tests are authored but **NOT EXECUTED**.
- **Implementation completion estimate:** **57–62%** (low-confidence; this closes one authorization race but does not complete a production subsystem). **Production-readiness estimate: 0–5%** (low-confidence; release gates and major integrations remain unverified). Formal checklist evidence remains **0/112 requirements verified**.
- **Have all listed libraries been completely utilized? No.** Workspace manifests and `bun.lock` declare and source-use Next.js/React/UI packages, Better Auth/API-key plugin, Drizzle/Neon, LangGraph/LangChain, Trigger.dev, S3/R2, and Python Docling/FastAPI/Pydantic, but end-to-end integration/tests/production verification are not established. Supermemory, Composio, and Nango remain custom REST adapters rather than verified official SDK integrations. The official MCP TypeScript SDK v2 is absent; OpenUI Lang, CopilotKit, and assistant-ui are absent; the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright appears in the lockfile but browser tests have not run. Stagehand remains disabled rather than simulating success.
- **Verification limitations:** live main and commit diffs were re-fetched after pushes. Source review found and corrected the unused-import issue. Bun `1.4.2` is prescribed but unavailable; Node `v22.16.0` and Python `3.13.5` are available; `psql` and Docker are unavailable. `bun install --frozen-lockfile`, repository tests, Python tests, typecheck, lint, build, PostgreSQL concurrency/integration tests, browser/security smoke tests, and deployment checks are **NOT RUN**. Current commit status entries are empty; CI success is not established. No live database/provider was contacted and nothing was deployed.
- **Remaining blockers:** atomic active API-key quota reservation and quota-safe re-enablement; Better Auth schema/migration reconciliation and safe legacy-session handling; server-owned approval issuance/atomic consumption/idempotent action execution and ambiguous-provider recovery; a real Stagehand/browser runtime with safe egress; native durable tenant-bound Neon LangGraph checkpointing; model-backed reasoning and citation/retrieval evaluations; complete multi-store privacy export/erasure; end-to-end authentication/tenant isolation; genuine provider/workflow integrations; production observability; and reproducible release-gate evidence.

---

## Current audit override — scope OAuth client enumeration to developer ownership (2026-10-27)

- **Main SHA audited at start of round:** `43268962b2f15db99d3b7ec518c8a38953196664`.
- **Implementation commit:** [`dc07c2a11a0c46a27dde00adc723053a64b831aa`](https://github.com/SH20RAJ/debo/commit/dc07c2a11a0c46a27dde00adc723053a64b831aa), pushed directly to `main`; the live ref was re-fetched and matched after the update.
- **Finding:** `GET /api/oauth/clients` resolved a tenant but did not require a minimum role and called `listClients(workspaceId)`, which returned every OAuth client in the workspace. This contradicted the OAuth architecture's “developer's registered applications” contract and allowed viewers/guests and ordinary members to enumerate other members' application metadata and redirect URIs.
- **Fix:** listing now requires member-or-higher. Owners/admins can audit all workspace registrations; ordinary members pass their canonical `userId` to a service query that enforces both `workspace_id` and `owner_user_id`. Viewers/guests are rejected before the service query. The boundary is enforced in SQL, not only by response filtering. Added service SQL regression assertions and route tests for member scoping and viewer denial; these tests are authored but **NOT EXECUTED**.
- **Normative docs:** updated `docs/architecture/oauth2-provider.md` and `docs/contracts/http-api.md` to define the listing boundary and require database-level owner filtering.
- **Implementation completion estimate:** **56–61%** (low-confidence estimate). This least-privilege fix does not complete a major production subsystem; the estimate is intentionally unchanged.
- **Production-readiness estimate:** **0–5%** (low-confidence estimate). The formal checklist evidence remains **0/112 requirements verified**; this is an evidence score, not a claim that the codebase has no working functionality.
- **Have all listed libraries been completely utilized? No.** Next.js/React/UI packages are declared and source-used but browser journeys are unverified; Better Auth/Drizzle/Neon auth and migration parity remain unverified; LangGraph/LangChain durable checkpointing and model-backed evaluation are unverified; Trigger.dev workflows and R2/S3 storage lifecycle are unverified; Docling/FastAPI/Pydantic worker execution is unverified; Supermemory, Composio and Nango use custom REST adapters rather than the intended official SDK integrations; the official MCP TypeScript SDK v2 is absent; OpenUI Lang/CopilotKit/assistant-ui are absent and the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright is present in the lockfile but browser tests have not run. Stagehand remains disabled and fails closed instead of simulating browser operations.
- **Verification evidence:** the implementation commit diff and live `main` ref were re-fetched. Source review confirmed the role gate, optional owner predicate, SQL-level workspace/owner filtering, regression-test presence, and contract updates. This is source/diff review, not a repository test pass.
- **Environment and gates:** Node `v22.16.0` and Python `3.13.5` are available. Bun, PostgreSQL tooling and Docker are unavailable; local Git cannot resolve `github.com`, so GitHub connector operations were used. `bun install --frozen-lockfile`, repository tests, typecheck, lint, build, Python tests, PostgreSQL integration, browser/security smoke tests and deployment checks are **NOT RUN**. Current main has no check runs or commit-status entries. The most recent Actions run visible for `main` is a failing `Verify Debo` push run from 2026-09-24 at `a0272adea567616c65e63d97d9e495fd597b0e2a`; no run is visible for this round's commit. CI success is not established.
- **Remaining blockers:** atomic active API-key quota reservation and quota-safe re-enablement; Better Auth schema/migration reconciliation and safe legacy-session handling; server-owned approval issuance/atomic consumption/idempotent action execution and ambiguous-provider recovery; real Stagehand/browser runtime with DNS-rebinding-safe egress; verified native durable tenant-bound Neon LangGraph checkpointing; genuine model-backed reasoning and citation/retrieval evaluation; complete multi-store privacy export/erasure; end-to-end auth/tenant isolation; genuine provider/workflow integration; production observability; and reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database or external provider was contacted; nothing was deployed.

---

## Current audit override — disable simulated Stagehand browser operations (2026-10-27)

- **Main SHA reviewed before implementation:** `b88bd44ab253ed42b442997d1c8eb8df0d95c27c`.
- **Implementation commit:** [`dd3fd612606fee410297337476717a57f2ea5d4b`](https://github.com/SH20RAJ/debo/commit/dd3fd612606fee410297337476717a57f2ea5d4b), pushed directly to `main`; the live ref was re-fetched and matched before this documentation follow-up.
- **Finding:** `packages/connectors/src/stagehand.ts` was not a real Stagehand integration. `navigate()` only stored a URL and returned synthetic HTTP 200, `extract()` fabricated text and a placeholder schema match, and `act()` returned success without performing a browser action. A caller-supplied `approvalId` was echoed as if it were part of a successful operation. `endpointUrl` was not connected to any browser transport.
- **Fix:** browser session creation and all navigation/extraction/action operations now fail closed with HTTP 503 `DEGRADED_MODE` until a real browser runtime and the required approval/execution boundary are wired. URL validation remains, but no longer claims that a navigation happened; no fake session is allocated, and no synthetic data or success result is returned. A supplied approval ID cannot make an action succeed.
- **Test discoverability:** added `"test": "bun test"` to `packages/connectors/package.json`, so the root `turbo run test` task can discover the existing connector suite. Replaced simulation-accepting Stagehand tests with fail-closed regressions for navigation, extraction, actions, approval IDs, and manager session creation. These tests were authored but **NOT EXECUTED**.
- **Normative contract:** `docs/specs/connector-spec.md` now says URL validation is not navigation, the reserved endpoint setting does not imply a provider, and browser egress must not be enabled until DNS/IP and DNS-rebinding/redirect protections, bounded I/O, tenant isolation, approval consumption, and idempotent execution are implemented.
- **Implementation completion estimate:** **56–61%** (low-confidence estimate). This is a correction downward from 57–62% because the prior audit counted simulated browser behavior as implementation; this round removes false capability rather than completing Stagehand integration.
- **Production-readiness estimate:** **0–5%** (low-confidence estimate). Formal checklist evidence remains **0/112 requirements verified**; that is an evidence score, not a claim that no code works.
- **Have all listed libraries been completely utilized? No.** Next.js/React/UI dependencies are source-used but browser journeys are unverified; Better Auth/Drizzle/Neon migration parity and complete auth flows remain unverified; LangGraph/LangChain durable checkpointing is unverified; Trigger.dev and S3/R2 lifecycle integration are unverified; Docling/FastAPI/Pydantic worker execution is unverified; Supermemory, Composio and Nango use custom REST adapters rather than their intended official SDK integrations; the official MCP TypeScript SDK v2 is absent; OpenUI Lang/CopilotKit/assistant-ui are absent and the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright appears in the lockfile but browser tests have not run. Stagehand is **not integrated**; it now fails closed rather than simulating a browser.
- **Verification evidence:** after the code push, the live ref and commit diff were fetched again. Static assertions confirmed that fabricated extraction text, synthetic HTTP 200, and synthetic action success are absent; the connector test script and normative contract are present. These are source assertions, not repository test results.
- **Environment and gates:** Node `v22.16.0` and Python `3.13.5` are available. Bun, PostgreSQL tooling, and Docker are unavailable; local GitHub DNS resolution fails, so GitHub connector operations were used. Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration, browser/security smoke tests, and deployment checks are **NOT RUN**. The implementation commit has zero status entries and zero workflow runs; CI success is not established.
- **Remaining blockers:** real Stagehand/browser runtime, DNS-rebinding-safe outbound browser networking, workspace-bound durable browser sessions, and server-owned approval/idempotent execution; atomic active-key quota reservation and quota-safe re-enablement; Better Auth schema/migration reconciliation and safe legacy-session handling; durable tenant-bound Neon LangGraph checkpointing; measured model-backed reasoning/citation evaluation; complete multi-store privacy export/erasure; end-to-end auth/tenant isolation; and reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database or external provider was contacted; nothing was deployed.

---

## Current audit override — API-key RPM follows canonical workspace plan (2026-10-27)

- **Main SHA reviewed before implementation:** `e8885a27f7c367dd1387c42ddccb2cee2e08340b`.
- **Implementation commit:** [`d5c45a3c220f8971c1ce3fb4889d34370c24c5bc`](https://github.com/SH20RAJ/debo/commit/d5c45a3c220f8971c1ce3fb4889d34370c24c5bc), pushed directly to `main`; the ref was re-fetched after the update and matched.
- **Finding:** API keys persist `rate_limit_max` at creation/rotation. Verification used that row value as the authoritative cap, so a key created on Enterprise could continue to be admitted at 3,000 RPM after a downgrade to Free (100 RPM); upgrades could also leave a key incorrectly restricted to an old lower cap. The prior atomic counter alone did not fix this plan-change drift.
- **Fix:** `verifyApiKey` now reads the canonical workspace plan, rejects missing/unknown plan values, derives the current RPM from `PLAN_QUOTAS`, and uses that cap for fast rejection and the authoritative conditional counter UPDATE. The UPDATE also requires the workspace plan to remain the same as the plan used to calculate the cap; a concurrent plan change fails closed for that request. Successful admissions normalize the stored rate limit/window. API-key listing and administrative update responses now report current-plan RPM rather than stale metadata; administrative updates also normalize stored fields and recheck plan stability in the mutation predicate.
- **Regression coverage authored:** `packages/auth/tests/api-key-rate-limit-atomicity.test.ts` now covers stale Enterprise metadata after a Free downgrade, stale Free metadata after an Enterprise upgrade, and current-plan predicates/cap parameters in the SQL. Tests were authored but **NOT EXECUTED**.
- **Implementation completion estimate:** **57–62%** (low-confidence source-presence estimate; this closes plan-change RPM drift but does not complete a production subsystem).
- **Production readiness estimate:** **0–5%** (low confidence; major integrations and reproducible release gates remain unverified). Formal checklist evidence remains **0/112 requirements verified**; this is an evidence score, not a claim that no code exists.
- **Have all listed libraries been completely utilized? No.** Drizzle is used for the conditional counter update, but the code path has not been run against PostgreSQL. Next.js/React/UI packages are source-used but browser journeys are unverified; Better Auth/Drizzle/Neon migration parity and complete auth flows remain unverified; LangGraph/LangChain checkpoint durability is unverified; Trigger.dev and R2/S3 lifecycle integration is unverified; Docling/FastAPI/Pydantic worker execution is unverified; Supermemory, Composio and Nango use custom REST adapters while intended official SDK integrations are absent; the official MCP TypeScript SDK v2 is absent; OpenUI Lang/CopilotKit/assistant-ui are absent and the Debo-owned renderer remains opt-in; direct production OpenTelemetry/LangSmith/Sentry instrumentation is not established; Playwright is present in the lockfile but browser tests have not run.
- **Verification evidence:** post-push live source and commit diff were re-fetched. Source inspection confirms the effective plan cap and same-statement plan guard. These are source assertions, not repository test results.
- **Environment/gates:** Node `v22.16.0` and Python `3.13.5` are available; Bun, PostgreSQL tooling, and Docker are unavailable. Local GitHub DNS resolution fails, so the GitHub connector was used. Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration/concurrency tests, browser/security smoke tests, and deployment checks are **NOT RUN**. GitHub returned zero check runs/status entries and zero workflow runs for the implementation commit; CI success is not established.
- **Remaining plan blockers:** active-key creation can still race the workspace quota; re-enabling disabled keys still lacks atomic quota reservation; legacy stored RPM is normalized on successful verification/admin mutation but no bulk backfill was performed. Better Auth schema/migration drift, server-owned approvals/idempotent executors, durable tenant-bound checkpointing, model-backed reasoning/citation evaluations, complete multi-store privacy export/erasure, end-to-end auth/tenant tests, and reproducible release gates remain open.
- No live database/provider was contacted; nothing was deployed.

---

## Current audit override — align plan quota implementation with accepted policy (2026-10-27)

- **Main SHA reviewed before code change:** `8ae2914278fc2f0f14f5fcef2a4a53e3f9d30473`.
- **Implementation commit:** [`2e015b9a6aed9565cac1c4589776a1c418c20399`](https://github.com/SH20RAJ/debo/commit/2e015b9a6aed9565cac1c4589776a1c418c20399), pushed directly to `main`. The implementation commit updates `packages/auth/src/plans.ts` and `packages/auth/tests/auth.test.ts`.
- **Finding:** accepted ADR-0017 and `docs/specs/plans-spec.md` define Free/Pro/Enterprise quotas as 3/15/unlimited workspaces, 5/25/unlimited active API keys, 100/600/3,000 requests per minute, and 30/365/unlimited audit-retention days. The runtime used 2/5/unlimited workspaces, 3/15/unlimited keys, 60/300/1,200 RPM, and 90/365/3,650 days. This was implementation drift against the higher-priority accepted decision and normative table.
- **Change:** runtime quota constants and their regression assertions now match ADR-0017 for all listed numeric quotas. Enterprise retention uses `Infinity` to represent the documented unlimited policy. No dependency or business-policy change was introduced; the implementation was brought back into alignment with the accepted policy.
- **Important remaining limits:** the repository tests were not run, so the changed assertions are authored—not a test pass. Existing API-key rows retain their stored `rate_limit_max` until rotated; no migration/backfill was performed. Concurrent active-key creation can still race the separate quota preflight, and re-enabling a disabled key still lacks a quota reservation. The policy's feature matrix also has code-only `streamingAuditExport` state and does not yet separately model every Nango/Stagehand/Docling tier from the normative table. Full billing/plan compliance therefore remains **NOT VERIFIED**.
- **Verification evidence:** source-level assertions confirmed that the edited constants and test expectations agree with the accepted values. The pushed diff was re-fetched. This is not a repository test, typecheck, lint, or build result.
- **Environment:** Node v22.16.0 and Python 3.13.5 available; Bun, PostgreSQL tooling, and Docker unavailable. Local Git DNS cannot resolve `github.com`. GitHub combined status for the implementation commit had zero status entries and the Actions API returned zero workflow runs; CI success is not established.
- **Implementation completion estimate:** **56–61%**, low-confidence source-presence estimate; quota values now align, but no end-to-end subsystem became production-complete.
- **Production readiness estimate:** **0–5%**, low-confidence estimate. Formal checklist evidence remains **0/112 requirements verified**; this is a verification score, not a claim that no code works.
- **Have all listed libraries been completely utilized? No.** No dependency was added. The existing inventory remains: Next.js/React and UI libraries are used but browser journeys are unverified; Better Auth/Drizzle/Neon are used but migration parity and complete auth flows remain open; LangGraph/LangChain are used but native durable tenant-bound checkpointing is unverified; Trigger.dev and R2/S3 have source adapters without complete runtime evidence; Docling/FastAPI/Pydantic worker execution is unverified; Supermemory, Composio and Nango use custom REST adapters while their intended official SDK integrations are absent; official MCP TypeScript SDK v2, OpenUI Lang, CopilotKit and assistant-ui are absent; direct OpenTelemetry/LangSmith/Sentry production instrumentation is not established; Playwright appears in the lockfile but browser tests have not run.
- **Other unresolved blockers:** server-owned approval issuance/atomic consumption/idempotent executors; durable tenant-bound LangGraph saver; model-backed reasoning/citation evaluations; complete cross-store privacy export/purge; end-to-end auth/tenant isolation; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database or provider was contacted; nothing was deployed.

---

## Current audit override — Better Auth nested path-encoding bypass (2026-10-27)

- **Main SHA reviewed at start:** `e94a0b7d14160b20554f8bc119023ff46992e7af`.
- **Implementation commit:** [`ed0478210b5f7f0147d94066f3fbd0624d583f80`](https://github.com/SH20RAJ/debo/commit/ed0478210b5f7f0147d94066f3fbd0624d583f80), pushed directly to `main`; ref re-fetched after push and matched.
- **Finding:** the Better Auth catch-all route policy decoded each path segment only once. A standalone Node probe confirmed that double-encoded `%2561pi-key` and encoded separators such as `%2Fapi-key` were not classified as blocked. Router decoding can vary across layers, so this created an avoidable ambiguity at the boundary protecting the plugin's user-owned API-key CRUD routes.
- **Fix:** route segments are decoded iteratively up to eight passes. The policy blocks the `api-key` segment at any layer, rejects decoded slash/backslash separators and malformed escapes, and fails closed if a segment never stabilizes within the bound. The supported plural Debo-owned `/api/auth/api-keys` route family remains allowed. Regression cases cover single/double/triple-encoded aliases and encoded slash/backslash separators.
- **Verification evidence:** source assertions against the live pushed files passed. A standalone Node probe against the same normalization algorithm passed **9 blocked cases and 4 allowed-route cases** with zero mismatches. This is not a repository test run and does not prove Next.js/Better Auth runtime behavior.
- **Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration, browser/security smoke tests:** **NOT RUN**. Bun, PostgreSQL tooling and Docker are unavailable. Node v22.16.0 and Python 3.13.5 are available. Local Git access remains blocked by DNS; GitHub connector read/write was used.
- **GitHub CI:** zero check runs/status entries and zero workflow runs for the implementation commit. CI success is not established.
- **Implementation completion estimate:** **56–61%**, low-confidence source-presence estimate; this is a narrow route-hardening fix, not completion of a major subsystem.
- **Production readiness estimate:** **0–5%**, low-confidence estimate while key integrations and release gates remain unverified. Formal checklist evidence remains **0/112 requirements verified**; this is a verification score, not a claim that the application has no working code.
- **Have all listed libraries been completely utilized? No.** Inventory status remains: Next.js/React and UI libraries are declared and used but browser journeys are unverified; Better Auth/Drizzle/Neon are used but schema/migration parity and complete auth flows remain unverified; LangGraph/LangChain are used but the native durable tenant-bound saver is not verified; Trigger.dev, R2/S3 and Python Docling/FastAPI/Pydantic have source-level adapters/workers without complete runtime evidence; Supermemory, Composio and Nango currently include custom REST adapters, while the official SDK integration remains absent; the official MCP TypeScript SDK v2 is absent; OpenUI Lang, CopilotKit and assistant-ui are absent, with the Debo-owned renderer still opt-in; production OpenTelemetry/LangSmith/Sentry instrumentation is not established; Playwright appears in the lockfile but browser tests have not run. No dependency was added in this round.
- **Still-open blockers:** atomic active API-key quota reservation and quota-safe re-enablement; Better Auth schema/migration and legacy-session reconciliation; server-owned approval issuance/atomic consumption/idempotent real executors; durable tenant-bound LangGraph checkpointing; model-backed reasoning/citation evaluations; complete cross-store privacy export/erasure; end-to-end auth/tenant isolation; reproducible install/test/typecheck/lint/build/CI/browser/deployment evidence.
- No live database or provider was contacted; nothing was deployed.

---

## Current audit override — Better Auth API-key route containment (2026-10-27)

- **Main ref reviewed at start:** [`0932bcaed9ca87dd9a30bedd9d504aed0e8aa60a`](https://github.com/SH20RAJ/debo/commit/0932bcaed9ca87dd9a30bedd9d504aed0e8aa60a).
- **Implementation commit pushed directly to main:** [`391b5328ec3f71e032f7d839228835399c7fdcdb`](https://github.com/SH20RAJ/debo/commit/391b5328ec3f71e032f7d839228835399c7fdcdb). This was the live main SHA when this documentation follow-up began.
- **Finding:** `apps/web/src/app/api/auth/[...all]/route.ts` forwarded all GET/POST requests to the Better Auth handler. The configured API-key plugin exposes its own user-owned CRUD routes under `/api/auth/api-key/*`, separate from Debo's plural workspace-scoped `/api/auth/api-keys` service routes. The plugin's session/user-ownership checks do not enforce Debo's canonical workspace owner/admin policy or the Debo plan-quota contract; the default route family could bypass that policy (and may fail on schema-required workspace fields in some operations).
- **Fix:** the catch-all now blocks any decoded `api-key` path segment before invoking Better Auth, returning a generic HTTP 404 with `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. Malformed URLs/path encodings also fail closed. Existing Debo-owned plural API-key routes remain separate and unblocked.
- **Regression coverage authored:** `apps/web/tests/auth-plugin-route-guard.test.ts` covers create/get/list/update/delete, verify and expired-key route variants, encoded path segments, no-store headers, and non-plugin route exclusions. Tests are authored but **NOT EXECUTED**.
- **Implementation completion estimate:** **56–61%** (low-confidence source-presence estimate; this closes an auth-route bypass but does not make a full subsystem production-complete).
- **Production readiness estimate:** **0–5%** (low confidence because release gates are not reproducible here). **Formal checklist evidence remains 0/112 requirements verified**; this is an evidence score, not a claim that no code exists.
- **Have all listed libraries been completely utilized? No.** Inventory snapshot: Next.js/React and BlockNote/Mantine/Radix/Tailwind are declared and used but browser journeys are unverified; Better Auth and its API-key plugin are declared and used, but direct plugin CRUD routes are now blocked pending a fully workspace-aware lifecycle; Drizzle/Neon are used but migrations and DB isolation remain unverified; LangGraph/LangChain are used but durable tenant-bound checkpointing is unverified; Trigger.dev is used in source but durable execution is unverified; R2/S3 and Docling/FastAPI/Pydantic have adapter/worker source but lifecycle tests are absent; Supermemory, Composio and Nango use custom adapters while official SDK integration remains absent; official MCP TypeScript SDK v2 is absent; OpenUI Lang, CopilotKit and assistant-ui are absent and the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry instrumentation is unverified; Playwright is present in the lockfile but browser tests were not run.
- **Verification environment:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL tooling, and Docker are unavailable. Local `git ls-remote` fails because DNS cannot resolve `github.com`.
- **Verification evidence:** live main and the implementation diff were re-fetched after push. GitHub combined status returned zero status entries and the Actions API returned zero workflow runs matching the implementation SHA. Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration, browser/security smoke tests, and deployment checks are **NOT RUN**; CI success is not established.
- No database or external provider was contacted; nothing was deployed. Release readiness remains **NOT VERIFIED**.

---

## Current audit override — API-key creation authorization revalidation (2026-10-27)

- **Starting main SHA reviewed:** [`7d55a8cf16f618439cf56253b4d4e32383f4fc40`](https://github.com/SH20RAJ/debo/commit/7d55a8cf16f618439cf56253b4d4e32383f4fc40).
- **Implementation commit pushed directly to main:** [`eea429dece183a95aece04beff8c946ac780a5f4`](https://github.com/SH20RAJ/debo/commit/eea429dece183a95aece04beff8c946ac780a5f4). The live ref was re-fetched after the push and matched this SHA before this documentation-only follow-up.
- **Finding:** `DeboApiKeyService.createApiKey()` checked workspace ownership/admin membership and plan in preliminary reads, then performed an unconditional insert. A role revocation or plan change after the preflight could still mint a credential.
- **Fix:** creation now uses one conditional `INSERT ... SELECT` statement that rechecks the canonical workspace ID, unchanged plan, workspace owner or current admin/owner membership. A zero-row result fails closed; the secret is only returned after exactly one row is returned. The shared SQL-result validator and regression mock were updated.
- **Regression coverage authored:** `packages/auth/tests/api-key-create-authorization.test.ts` verifies the final SQL includes the canonical role/plan predicates and that zero returned rows fail closed. Existing auth tests now model the raw insert statement. These tests are authored but **NOT EXECUTED**.
- **Important remaining quota gap found during this review:** the active-key quota is still checked in a separate preflight read, so concurrent key creations are not serialized against the plan limit. `updateApiKey({ enabled: true })` also lacks a plan-quota recheck, and enabled-but-expired keys are counted by the current preflight. Do not claim active-key quota enforcement is production-safe; a database-enforced quota reservation plus PostgreSQL race tests is still required.
- **Implementation completion:** **56–61%** (low-confidence source-presence estimate; no end-to-end subsystem became production-complete). **Production readiness:** **0% verified (0/112 checklist requirements verified)**.
- **Have all listed libraries been completely utilized? No.** See the inventory below; declarations/custom adapters do not prove end-to-end use.
- **Library inventory snapshot:** Next.js/React and BlockNote/Mantine/Radix/Tailwind are declared and used in source, but browser journeys are unverified; Better Auth and its API-key plugin are declared and used, but schema/migration parity remains open; Drizzle and Neon are declared and used, but this conditional insert has not been exercised against PostgreSQL; LangGraph JS/LangChain are declared and used, but native durable tenant-bound checkpointing is unverified; Trigger.dev is declared and used in workflow source, but durable execution is unverified; S3/R2 and Docling/FastAPI/Pydantic have adapter/worker source but live lifecycle is unverified; Supermemory, Composio and Nango still use custom adapters with official SDK integrations absent; official MCP SDK v2 is absent; OpenUI Lang, CopilotKit and assistant-ui are absent and the Debo-owned renderer remains opt-in; direct OpenTelemetry/LangSmith/Sentry production instrumentation is unverified; Playwright is present in the lockfile but a direct workspace dependency and executed browser suite are not established.
- **Verification environment:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL client/server, and Docker are unavailable. Local `git ls-remote` fails because DNS cannot resolve `github.com`.
- **Gates:** source-level assertions and live post-push diff inspection only. Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration/concurrency tests, browser/security smoke tests, and deployment checks are **NOT RUN**. GitHub reports zero check runs, zero workflow runs, and zero commit-status entries for the implementation commit; CI success is not established.
- No database or external provider was contacted; nothing was deployed. Release readiness remains **NOT VERIFIED**.

---

## Post-commit correction — rate-limit regex escape (2026-10-27)

- **Main ref reviewed at start of this correction:** [`fb6a18a86e40b8f09bf72e7273c49d49765edecd`](https://github.com/SH20RAJ/debo/commit/fb6a18a86e40b8f09bf72e7273c49d49765edecd).
- **Finding:** the prior test-only correction accidentally retained two backslashes in the regex literal, so it matched a literal backslash-plus-`s` rather than whitespace.
- **Correction:** the assertion now uses the actual whitespace regex `/CASE\s+WHEN/i`. Production code is unchanged.
- **Verification:** source assertions confirm the test file contains one regex escape and no double-escaped form. The Bun test remains **NOT EXECUTED**; this correction is not claimed as a test pass.
- **Implementation completion:** **56–61%**. **Production readiness:** **0% verified (0/112 requirements)**.
- **Have all listed libraries been completely utilized? No.** No dependencies were added; end-to-end integrations and repository verification remain incomplete.
- Node `v22.16.0` and Python `3.13.5` are available; Bun, PostgreSQL tooling, and Docker are unavailable. Local GitHub DNS resolution fails. Repository tests, typecheck, lint, build, Python tests, DB integration, browser/security smoke tests, and deployment checks remain **NOT RUN**.

---

## Post-commit test review correction — multiline SQL CASE assertion (2026-10-27)

- **Main ref reviewed at start of this correction:** [`91381f85b19ee9f43d58e1f2bd131976d2dc52f4`](https://github.com/SH20RAJ/debo/commit/91381f85b19ee9f43d58e1f2bd131976d2dc52f4).
- **Finding:** the new rate-limit regression test searched for the literal contiguous text `CASE WHEN`, but the production SQL template intentionally places a newline and indentation between those words. The assertion would therefore fail on correctly formatted SQL.
- **Correction:** changed the assertion to the whitespace-tolerant regular expression `/CASE\\s+WHEN/i`. No production behavior changed.
- **Verification:** source assertion confirms the brittle literal is absent and the whitespace-tolerant assertion is present. The Bun test itself remains **NOT EXECUTED** because Bun is unavailable; no test pass is claimed.
- **Implementation completion:** **56–61%** (unchanged; no additional production capability completed).
- **Production readiness:** **0% verified (0/112 requirements verified)**.
- **Have all listed libraries been completely utilized? No.** The prior inventory remains unchanged; this correction does not add dependencies or establish end-to-end integration.
- **Environment:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL tooling, and Docker unavailable; local GitHub DNS resolution still fails. Repository tests, typecheck, lint, build, Python tests, database integration, browser/security smoke tests, and deployment checks remain **NOT RUN**.
- No database/provider was contacted; nothing was deployed.

---

## Current audit override — atomic first-party API-key rate limiting (2026-10-27)

- **Main ref reviewed at start of this round:** [`6de51618167be288fa41baf7b37d5db43705cc65`](https://github.com/SH20RAJ/debo/commit/6de51618167be288fa41baf7b37d5db43705cc65).
- **Implementation commit pushed directly to main:** [`3e3f6aa974a265a112a8d583aabdde35afd442f0`](https://github.com/SH20RAJ/debo/commit/3e3f6aa974a265a112a8d583aabdde35afd442f0). The live ref was re-fetched after push and matched this implementation SHA before this documentation-only follow-up.
- **Finding:** `DeboApiKeyService.verifyApiKey()` used a read/compute/write counter. Parallel requests could read the same `requestCount`, each pass the quota check, and overwrite the same next count, admitting more requests than the configured per-key rate limit. The previous update also did not atomically recheck key enablement, expiry, or current workspace membership.
- **Fix:** per-request admission now uses a single conditional Drizzle/PostgreSQL `UPDATE ... RETURNING` that increments or resets the counter with a SQL `CASE` expression and rechecks key ID, enabled state, expiry, current membership via `EXISTS`, and the active-window quota. A failed reservation re-reads current key/membership state only to classify the denial and fails closed otherwise. The canonical membership role is re-read after successful reservation. The normative security spec and HTTP API contract now prohibit non-atomic read/compute/write rate-limit admission.
- **Regression coverage authored:** `packages/auth/tests/api-key-rate-limit-atomicity.test.ts` inspects the generated conditional SQL and models a concurrent request consuming the final quota slot. The existing middleware mock was adjusted for the new `UPDATE ... RETURNING` path. These tests were authored but **NOT EXECUTED**.
- **Implementation completion estimate:** **56–61%** (unchanged; source correctness improved, but no end-to-end subsystem became production-complete).
- **Production readiness:** **0% verified (0/112 checklist requirements verified)**. This is the verification score, not a claim that no code exists.
- **Have all listed libraries been completely utilized? No.** Drizzle is used to construct the atomic update, but this code path has not been tested against PostgreSQL. Existing planned-but-absent or unverified integrations remain: official MCP TypeScript SDK v2, Composio/Nango SDKs, Supermemory SDK, OpenUI Lang/CopilotKit/assistant-ui, and direct OpenTelemetry/LangSmith/Sentry instrumentation. The previously identified Better Auth schema/migration mismatch remains unresolved.
- **Verification evidence:** pre-commit source assertions passed for the SQL counter expression, quota/membership/status predicates, removal of the old read-modify-write sequence, regression-test presence, and contract alignment. The post-push live diff was inspected. These assertions are not repository test results.
- **Environment and gates:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL tooling, and Docker unavailable. Local `git ls-remote` fails because DNS cannot resolve `github.com`. Repository tests, typecheck, lint, build, Python tests, PostgreSQL integration, browser/security smoke tests, and deployment checks are **NOT RUN**. GitHub reported zero check runs, zero workflow runs, and zero status entries for the implementation commit (combined status `pending`); CI success is not established.
- No live database/provider was contacted; nothing was deployed. Production readiness remains **NOT VERIFIED**.

---

## Post-commit review correction — all non-read connector actions fail closed (2026-10-27)

- **Base `main` SHA reviewed:** [`835bbf8eb8fa875dfe1e556d774502755f5395fc`](https://github.com/SH20RAJ/debo/commit/835bbf8eb8fa875dfe1e556d774502755f5395fc); this correction is a direct child on `main`.
- **Additional finding:** the initial connector hardening hid risk tiers 2/3 and blocked their execution, but risk tier 1 could still be advertised and dispatched without consuming a server-owned approval. The approval-ledger contract classifies every non-read action as approval-bearing, so leaving tier 1 executable would contradict the normative contract.
- **Correction:** only risk-tier-0 tools are advertised; all risk tiers 1–3 fail closed until the durable approval ledger and idempotent executor are wired. Added a regression case proving a custom risk-tier-1 action is hidden and never dispatched.
- **Verification:** source-level assertions only. Repository tests, typecheck, lint, build, Python tests, provider/database integration, browser/security smoke tests, and deployment checks remain **NOT RUN** because Bun/PostgreSQL/Docker are unavailable and local GitHub DNS resolution fails. The current commit will be reported with its exact SHA after ref verification.
- **Implementation completion estimate:** **56–61%** (low-confidence source estimate; production integrations remain incomplete).
- **Production readiness:** **0% verified (0/112 requirements verified)**; no checklist item is newly verified.
- **Have all listed libraries been completely utilized? No.** Composio/Nango remain custom REST adapters; official SDKs and end-to-end production evidence are absent or unverified. No live provider/database was contacted; nothing was deployed.

---

## Current audit override — fail-closed connector provider boundary (2026-10-27)

- **Live `main` reviewed before this change:** [`45a8e92ce602789004eb11f3a773d9e53ffbd46a`](https://github.com/SH20RAJ/debo/commit/45a8e92ce602789004eb11f3a773d9e53ffbd46a). The new implementation, regression tests, provider contract/spec updates, and audit record are prepared as one cohesive direct-child commit on `main`.
- **Finding:** `ComposioConnector.executeAction()` treated a non-empty caller-supplied `approvalId` as enough to dispatch tier 2/3 external mutations, even though the connector did not verify or consume a server-owned approval. Without `COMPOSIO_API_KEY`, it returned a synthetic `success: true` dry-run result. `NangoConnector.sync()` fabricated a record when `NANGO_SECRET_KEY` was absent; with credentials, malformed JSON could be converted to an empty successful sync, response bodies were unbounded, tenant markers could be overwritten, and raw provider error bodies were exposed.
- **Fix:** tier 2/3 Composio actions now fail closed even if an approval-shaped string is supplied, until atomic server-owned approval consumption and an idempotent executor are wired. Missing Composio/Nango credentials no longer produce success. Both custom REST adapters use HTTPS-only base URLs, 15-second request timeouts, a 2 MiB streamed JSON response ceiling, strict UTF-8/JSON/shape validation, and sanitized provider errors. Nango rejects inconsistent top-level workspace markers instead of relabeling them.
- **Regression tests authored/updated:** no-credential Composio/Nango behavior, high-risk action non-dispatch with and without an approval marker, malformed provider JSON, foreign workspace markers, and oversized Nango response rejection. These tests were authored but **NOT EXECUTED** because Bun is unavailable.
- **Implementation completion estimate:** **56–61%** (low-confidence source-presence estimate; this round removes misleading success paths but does not complete provider SDK integrations or durable execution).
- **Production readiness:** **0% verified (0/112 checklist requirements verified)**. No production checklist item is newly verified; repository test/build/CI/browser/deployment evidence remains absent.
- **Have all listed libraries been completely utilized? No.** Composio and Nango remain custom REST adapters; their official SDKs are absent. This patch hardens the adapters but does not count them as fully integrated or production verified. OpenUI Lang/CopilotKit/assistant-ui, official MCP SDK v2, and direct OpenTelemetry/LangSmith/Sentry runtime instrumentation remain absent or unverified.
- **Verification environment:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL tooling, and Docker are unavailable. Local `git ls-remote` fails because DNS cannot resolve `github.com`. Repository tests, typecheck, lint, build, Python tests, database/provider integration, browser/security smoke tests, and deployment checks are **NOT RUN**.
- **CI at reviewed base SHA:** 0 check runs, 0 workflow runs, and 0 status entries (combined state `pending`). This is absence of verification, not a pass.
- No live database or external provider was contacted; nothing was deployed. Production readiness remains **NOT VERIFIED**.

---

## Current audit override — Better Auth schema/migration drift (2026-10-27)

- **Live main reviewed at start:** [`48acea632c8fec462a6a9103d1621b745a2a0a6e`](https://github.com/SH20RAJ/debo/commit/48acea632c8fec462a6a9103d1621b745a2a0a6e). The three commits after the previous checkpoint include the workflow Proxy-trap fix and two audit-documentation corrections; the earlier checkpoint Proxy fix is an ancestor of current `main`, not a missing commit.
- **New high-severity production blocker:** the checked-in Drizzle auth schema and tracked SQL migration chain do not agree. `packages/db/src/schema/users.ts` requires `email_verified` and `image`, but migration `0000_windy_gideon.sql` creates neither. `packages/db/src/schema/auth.ts` declares `accounts` and `verifications`, but none of migrations `0000`–`0005` creates those tables. The schema requires `user_sessions.token` and `updated_at`, while the initial migration creates `token_hash` and omits both; `packages/auth/src/middleware.ts` queries `user_sessions.token`. The Drizzle `api_keys` schema and `packages/auth/src/api-keys.ts` also use fields such as `key`, `reference_id`, `enabled`, `rate_limit_max`, `rate_limit_time_window`, `request_count`, `config_id`, `permissions`, `metadata`, and `updated_at` that the initial table migration does not create, and no later tracked migration adds them. `packages/auth/src/better-auth.ts` passes these schema objects to the Better Auth Drizzle adapter.
- **Impact assessment:** a fresh database built only from the tracked migration journal is likely to fail Better Auth session/account/verification operations and API-key operations. This is repository-source evidence, not a live-database reproduction; no database was contacted.
- **Why no migration was committed:** resolving `token_hash` versus raw `token` requires an explicit, data-safe legacy-session invalidation/rotation decision. The schema/migration fix also needs a generated Drizzle snapshot and a migration-upgrade test. Bun and PostgreSQL tooling are unavailable in this runner, so writing an ungenerated, unexecuted auth migration would be unsafe. No code or test file was changed in this round; this is a blocker record, not a fix.
- **Implementation completion estimate:** **55–60%**, unchanged (low-confidence source-presence estimate; no implementation changed this round).
- **Production readiness:** **0% verified (0/112 checklist requirements verified)**. This is an evidence score, not a claim that no implementation exists.
- **Have all listed libraries been completely utilized? No.** The existing inventory below remains the current baseline. Recent mainline diffs contain no package-manifest or lockfile changes; official MCP SDK, Composio/Nango SDKs, Supermemory SDK, OpenUI Lang/CopilotKit/assistant-ui, and direct OTel/LangSmith/Sentry runtime integration remain absent or unverified end to end.
- **Verification environment:** Node `v22.16.0`, Python `3.13.5`; Bun, PostgreSQL client/server, and Docker are unavailable. Local `git ls-remote` cannot resolve `github.com`. Repository tests, typecheck, lint, build, Python tests, database integration, browser/security smoke tests, and deployment checks were **NOT RUN**.
- **GitHub CI evidence at reviewed SHA:** 0 check runs; combined status `pending` with 0 status entries; 0 workflow runs. This is absence of verification, not a pass.
- **Next safe action:** reconcile the Better Auth Drizzle schema, accepted ADR-0016, and migration history; generate a new migration plus matching Drizzle snapshot; decide explicitly how legacy sessions are revoked or rotated; add fresh-install and upgrade parity tests; run them against disposable PostgreSQL before considering the blocker fixed.
- No external provider was contacted and nothing was deployed. Production readiness remains **NOT VERIFIED**.

---

## Current audit override — workflow input Proxy-trap hardening (2026-10-27)

- **Main ref reviewed at start:** [16f9f214a1de1c9684fd88c3a495e0a2218a806e](https://github.com/SH20RAJ/debo/commit/16f9f214a1de1c9684fd88c3a495e0a2218a806e). **Implementation commit:** [0ea9905813a2294ab6b2bd8c4218ed8feab09d52](https://github.com/SH20RAJ/debo/commit/0ea9905813a2294ab6b2bd8c4218ed8feab09d52). This entry is a documentation follow-up; the live main ref is checked again after the update.
- **Finding:** canonicalizeWorkflowInput() called Object.keys, Object.getOwnPropertyNames, Object.getOwnPropertySymbols, and Object.getPrototypeOf on workflow payloads before rejecting Proxy values. The exported cloneBoundedJsonRecord() also inspected the top-level prototype before the recursive canonicalizer. A caller-supplied Proxy could therefore execute hostile traps during idempotency hashing, payload cloning, or schedule creation, before the input was rejected.
- **Fix:** use Node's non-trapping util.types.isProxy check at the start of recursive canonicalization and at the top-level record boundary before any reflection. Existing JSON constraints, idempotency fingerprint rules, tenant binding, payload bounds and production fail-closed behavior are unchanged.
- **Regression coverage added:** top-level proxied records, nested proxied records, top-level proxied arrays and nested proxied arrays; every case asserts that trap counters and task execution remain at zero. Updated the normative workflow and security specs.
- **Implementation completion estimate:** **55–60%** (low-confidence estimate of intended functionality present in source; multiple provider adapters, durable execution paths and end-to-end flows remain partial or fail-closed).
- **Production readiness:** **0% verified against the production checklist (0/112 requirements verified)**. This is a verification score, not a claim that no code exists. Full install/test/typecheck/lint/build, integration, browser and deployment evidence is absent.
- **Library utilization:** **No, not completely utilized.** Workspace manifests and bun.lock were reviewed against source imports and current documented runtime boundaries.

### Whole-project library utilization snapshot (reviewed against workspace manifests, bun.lock, source paths and available runtime evidence)

**Have all listed libraries been completely utilized? No.** A declared dependency or lockfile entry is not proof of end-to-end integration. The inventory below is a high-impact runtime inventory; exact runtime behavior and tests remain unverified where noted.

| Library / subsystem | Declared / locked | Source use | End-to-end integrated | Tests executed this run | Production verified |
|---|---|---|---|---|---|
| Next.js, React 19, BlockNote, Mantine, Radix, Tailwind, Lucide | Direct workspace dependencies and locked | Yes | Application/UI source exists; full browser journeys unverified | No | No |
| Better Auth + API-key plugin | Direct and locked | Yes | Session/API-key routes and policy code exist; full auth/tenant matrix unverified | No | No |
| LangGraph JS + LangChain Core | Direct and locked | Yes | Graph code exists, but the current checkpoint adapter is not a verified native LangGraph saver; production graph path fails closed | No | No |
| Neon Serverless + Drizzle | Direct and locked | Yes | Schemas and queries exist; migrations and real PostgreSQL race/isolation tests not verified | No | No |
| AWS S3 client + presigner (R2 adapter) | Direct and locked | Yes | Storage code exists; actual R2 configuration and lifecycle not verified | No | No |
| Trigger.dev 4.x | Direct and locked | Yes | Task wrapper exists; runStep cache is process-local and schedule sync is incomplete; worker remains fail-closed in production | No | No |
| Zod | Direct and locked | Yes | Used for boundary schemas; repository tests not run | No | No |
| Docling / FastAPI / Pydantic worker stack | Declared in Python requirements | Runtime import/execution not verified this run | Real signed-URL download and durable R2 artifact path is documented as unavailable; parse endpoint intentionally fails closed | No | No |
| Supermemory | Official SDK absent from direct manifests/lock; custom adapter source exists | Custom REST adapter, not official SDK import | Provider operations, filters, retry behavior and tenant isolation not live-tested | No | No |
| Composio + Nango | Official SDKs absent from direct manifests/lock; no official SDK import matches found | No official SDK integration found | Not verified as real connector/action or durable sync integration | No | No |
| Official MCP TypeScript SDK v2 | Absent from direct manifests and lock | Custom MCP HTTP/JSON-RPC adapter | Protocol conformance against the pinned official SDK/spec not proven | No | No |
| OpenUI Lang / CopilotKit / assistant-ui | Absent from direct manifests and lock | Debo-owned renderer only | Not an official runtime; renderer remains feature-flagged/opt-in pending POC gates | No | No |
| OpenTelemetry SDK / LangSmith / Sentry | No direct runtime dependency set; a few names occur in lockfile transitively, not as proven integration | Source search found no corresponding instrumentation imports; Sentry SDK absent | No end-to-end traces, evals, error reporting or alert verification | No | No |
| Playwright | @playwright/test appears in lockfile but not a direct workspace manifest | No verified browser-test execution | Browser smoke coverage not executed | No | No |

Lockfile-only/transitive entries such as langsmith, @opentelemetry/api, or @playwright/test are not counted as utilized libraries. No dependency was added in this audit.
- **Verification:** current environment is Node v22.16.0, Python 3.13.5; Bun is unavailable and a local git ls-remote fails because shell DNS cannot resolve github.com. Repository tests, typecheck, lint, build, Python tests, PostgreSQL/provider integration, browser/security smoke tests and deployment checks are **NOT RUN**. Source assertions and a standalone Node Proxy-detection probe are not repository-test passes.
- **CI:** the live main check-runs endpoint returned zero check runs; the combined status endpoint returned zero status entries (state pending); the workflow-runs endpoint returned zero runs. This is absence of CI evidence, not a pass.
- No database or external provider was contacted; nothing was deployed. Production readiness remains **NOT VERIFIED**.

---

## Current audit override — checkpoint snapshot Proxy-trap hardening (2026-10-27)

- Live `main` was rechecked at base SHA [`250ff9dc1fd5ca96b4a391c9a34cc1948d8fb99e`](https://github.com/SH20RAJ/debo/commit/250ff9dc1fd5ca96b4a391c9a34cc1948d8fb99e) immediately before this change. The implementation, adversarial regression coverage, contract/spec updates, and audit record are intended as one direct-child commit on `main`; the resulting commit SHA is recorded in live Git history.
- Finding: `canonicalizeCheckpointValue` reflected over checkpoint state without first rejecting Proxy objects or arrays. Calls such as `Object.getPrototypeOf`, `Object.keys`, `Object.getOwnPropertyNames`, and descriptor reads can invoke caller-controlled Proxy traps before a malformed snapshot is rejected.
- Fix: use Node's non-trapping `util.types.isProxy` check at the start of every recursive serialization call, before shape checks or reflection. The existing strict JSON, byte/node/depth bounds, descriptor checks, identity validation, and production checkpoint gate remain unchanged.
- Regression coverage added for proxied top-level state, nested record values, and nested arrays; each case asserts that no Proxy trap executes. The agent-state contract and normative security specification now explicitly require Proxy rejection before reflection.
- Verification evidence: static source assertions confirm that the recursive Proxy guard precedes reflection and that adversarial regression cases and normative requirements are present. A standalone Node `v22.16.0` runtime probe confirmed that `util.types.isProxy` detects proxied objects and arrays without invoking traps. These checks are not repository tests. Python `3.13.5` is available; Bun is unavailable and local `git ls-remote` fails because DNS cannot resolve `github.com`. Repository tests, typecheck, lint, build, database integration, browser/security smoke tests, and deployment checks are **NOT RUN**. The pre-change head has zero GitHub check runs, zero commit statuses, and zero associated workflow runs; this is absence of verification, not a pass.
- No live database or external provider was contacted; nothing was deployed. The native LangGraph saver remains unverified and production readiness remains **NOT VERIFIED**.

---

## Current audit override — MCP source-wrapper delimiter breakout hardening (2026-10-27)

- Live `main` was rechecked immediately before this patch at base SHA [`3163b7f41942d116eb982879f8badcb11d63cc7f`](https://github.com/SH20RAJ/debo/commit/3163b7f41942d116eb982879f8badcb11d63cc7f). The implementation, regression test, normative contract/spec changes, and audit record are included together in one cohesive mainline commit directly after that base.
- Finding: `wrapUntrustedSource` inserted provider-derived search/recall text between fixed `<untrusted_source_data>` tags without escaping source-controlled occurrences of the same opening or closing tag. A stored memory containing a literal closing tag could break the intended untrusted-data boundary and make subsequent injected instructions appear outside it.
- Fix: opening/closing delimiter-like tags in source payloads are escaped before the server-owned wrapper is added. Matching is case-insensitive and tolerates whitespace variants. Ordinary text is preserved, and only the server-created outer boundary remains literal.
- Regression coverage: added `apps/mcp/tests/source-delimiter.test.ts` for exact closing/opening tags, case/whitespace variants, and ordinary source text. Updated the MCP contract, normative MCP/security specs, threat model, and agent-harness architecture description.
- Verification evidence: source-level assertions and a standalone JavaScript delimiter probe passed during patch preparation. Environment recheck: Node `v22.16.0`, Python `3.13.5`; Bun is unavailable and local `git ls-remote` still fails because GitHub DNS cannot resolve. Repository tests, typecheck, lint, build, Python tests, database integration, browser/security smoke tests, and deployment checks were **NOT RUN**. GitHub reported zero check runs, zero commit statuses, and zero associated workflow runs for the pre-change base SHA; this is absence of verification, not a pass.
- No live database or external provider was contacted; nothing was deployed. Production readiness remains **NOT VERIFIED**. This audit is the single direct child of the base SHA above; its exact SHA is available in the updated `main` history.

---

## Current audit override — MCP rate-limit state exhaustion hardening (2026-10-27)

- Rechecked live `main` at base SHA [`a8f50622e4bfceb02fc603597a8d7a35ea2c75dc`](https://github.com/SH20RAJ/debo/commit/a8f50622e4bfceb02fc603597a8d7a35ea2c75dc). The implementation, regression tests, and normative MCP contract/spec changes are in [`0aa5bb8e77e9ca4070cdc03faaca4cb98d3736ee`](https://github.com/SH20RAJ/debo/commit/0aa5bb8e77e9ca4070cdc03faaca4cb98d3736ee), confirmed as the direct child of that base.
- Finding: `MemoryRateLimiter` retained one map entry for every distinct authenticated workspace/user identity and never removed expired entries. The per-key window reset only replaced a bucket when that same identity returned. A high-cardinality stream of valid identities could therefore grow the process memory map without bound.
- Fix: the limiter now validates positive safe-integer configuration and hard-caps its bucket map at 10,000 entries by default. It prunes expired entries when capacity is needed, preserves all active buckets, and fails closed for new identities with HTTP 429 while the cap remains full. Added focused regression coverage for capacity saturation, active-quota preservation, expiry reclamation, and invalid configuration. The MCP normative spec, HTTP contract, and threat model now document the resource bound and the requirement for shared/edge limiting in production.
- Verification evidence: 10 static source assertions passed against the live implementation, regression-test file, and normative docs. These assertions verify source structure only; the new Bun tests were **NOT RUN**. Environment recheck: Node `v22.16.0`, Python `3.13.5`; Bun remains unavailable, and local `git ls-remote` fails because DNS cannot resolve `github.com`.
- GitHub API queries for check runs, workflow runs, and commit statuses on the implementation SHA each returned zero entries. This is absence of CI evidence, not a pass. Repository tests, typecheck, lint, build, database integration, browser/security smoke tests, and deployment verification are **NOT RUN**.
- The rate limiter remains process-local and does not provide a distributed quota. No database or external provider was contacted; nothing was deployed. **Production readiness remains NOT VERIFIED.**

---

## Current audit override — OAuth revocation streamed-body hardening (2026-10-27)

- Rechecked live `main` at base SHA [`09665e31560c92f732d232236627b5d87a1e12e8`](https://github.com/SH20RAJ/debo/commit/09665e31560c92f732d232236627b5d87a1e12e8). Implementation, regression tests, and normative OAuth documentation are committed in [`a7915594f952b88d02e2f3246521303537731eda`](https://github.com/SH20RAJ/debo/commit/a7915594f952b88d02e2f3246521303537731eda), now confirmed as the live `main` head before this audit-record update.
- Finding: `POST /api/auth/oauth2/revoke` called `request.text()` and only measured encoded body size after the complete body had already been buffered. The `Content-Length` check was only an early hint and could be missing or underreported, so the 16 KiB limit did not actually bound memory used while reading a hostile request. Substring matching also accepted invalid media types such as `application/jsonp`, and error responses omitted `X-Content-Type-Options: nosniff`.
- Fix: revocation now reads request bytes incrementally, stops and cancels the stream when the 16 KiB ceiling is crossed, validates declared lengths without trusting them, rejects invalid UTF-8, and accepts only exact `application/x-www-form-urlencoded` or `application/json` media types (optional parameters allowed). Oversized requests return HTTP 413 before OAuth service lookup; all responses, including errors, carry no-store, Pragma no-cache, and nosniff headers.
- Regression tests were added for underreported `Content-Length`, declared oversized bodies, exact media-type matching, and response security headers. The OAuth architecture, HTTP API contract, and normative security specification now state the streaming-boundary requirement.
- Verification evidence: nine pre-commit source assertions passed; the implementation commit diff and current `main` source were re-read and confirm streaming reads, actual-byte counting, strict media-type matching, security headers, and test presence. These are static/source checks, **not executed repository tests**. Local environment recheck: Node `v22.16.0`, Python `3.13.5`; Bun is unavailable and local `git ls-remote` fails because DNS cannot resolve `github.com`.
- GitHub combined commit status returned zero entries for the implementation SHA. The available commit-filtered workflow query returned zero runs and only reports PR-triggered runs; push-triggered workflow execution remains unverified. Unit tests, typecheck, lint, production build, Python tests, PostgreSQL integration, browser/security smoke tests, and deployment verification are **NOT RUN**.
- No database or external provider was contacted; nothing was deployed. **Production readiness remains NOT VERIFIED.**

---

## Current audit override — approval-boundary descriptor hardening (2026-10-27)

- Live `main` was rechecked at base SHA [`5ff3bfa2a5192f46ea34b1e96f8776405ee8de77`](https://github.com/SH20RAJ/debo/commit/5ff3bfa2a5192f46ea34b1e96f8776405ee8de77). The cohesive implementation, adversarial regression tests, and normative contract/spec update are in [`52c1b4925dd41822248b1ae83e54a777592cff1a`](https://github.com/SH20RAJ/debo/commit/52c1b4925dd41822248b1ae83e54a777592cff1a), now on `main`.
- Finding 1: `ApprovalLedgerService` dereferenced caller-provided actor context and issue/resolve/consume envelopes before safely validating their shape. Its local plain-record guard inspected prototypes without rejecting Proxy objects first, and SQL membership predicates could still receive the original actor object.
- Finding 2: the shared approval-parameter canonicalizer read array elements through `value[index]`. An own enumerable accessor at an array index passed the existing array-shape checks and could execute its getter during validation, before authorization or database access.
- Fix: public approval-ledger envelopes are now copied from own data-property descriptors; Proxy records, accessor-backed fields, symbol properties, and unexpected fields are rejected before policy lookup or SQL. All issue/resolve/consume membership predicates and lazy-expiry paths use the normalized actor snapshot. The recursive parameter canonicalizer now reads each array index through its own property descriptor and rejects accessor elements without evaluating them.
- Regression coverage was added for proxied actors and envelopes, proxied top-level/nested parameters, request getters, nested object and array accessors, unknown/symbol envelope fields, and normalized-actor SQL source invariants. The approval token utility and action executor tests also cover accessor-backed array elements.
- Verification evidence: 13 source assertions passed during patch review; a separate source-review pass found no further actionable findings after the array-descriptor fix. A standalone Node `v22.16.0` runtime probe confirmed that own-descriptor inspection detects array accessors without invoking getters and `util.types.isProxy` detects a Proxy before reflection. These are static assertions and a runtime semantics probe, **not executed repository tests**.
- GitHub check-runs query for `52c1b4925dd41822248b1ae83e54a777592cff1a` returned **0 checks**; the commit-filtered workflow-run query returned **0 runs**. This is absence of CI evidence, not a pass.
- Environment recheck: Node `v22.16.0`, Python `3.13.5`; Bun remains unavailable and local `git ls-remote` fails because GitHub DNS cannot resolve. Bun tests, Python tests, full typecheck, lint, production build, PostgreSQL integration, browser/security smoke tests, and deployment verification are **NOT RUN**.
- No live database or external provider was contacted; nothing was deployed. **Production readiness remains NOT VERIFIED.**

---

## Current audit override — OAuth consent-generation binding (2026-10-27)

- Live `main` was rechecked at base SHA [`ce5a837166f268152a505c0e1bcb46ba6ae8ae78`](https://github.com/SH20RAJ/debo/commit/ce5a837166f268152a505c0e1bcb46ba6ae8ae78). The cohesive implementation, migration, regression-test and contract commit is [`8ac441b9adc56f3b2fa669b26410d0569b972b7a`](https://github.com/SH20RAJ/debo/commit/8ac441b9adc56f3b2fa669b26410d0569b972b7a); it is the direct child of that base.
- Finding: `OAuthTokenService.issueTokens()` validated current scopes and then inserted a token in a separate statement without binding the token to the exact consent row. A concurrent consent revocation could race the insert. Because access-token verification checked only whether some current consent granted the scopes, a token that survived the race could become usable again after the user re-granted identical scopes. The consent tuple also lacked a unique database constraint.
- Change: added nullable `oauth_tokens.consent_id` with `ON DELETE SET NULL`; newly issued tokens bind to the authorizing consent row ID. Access-token verification and refresh rotation reject missing or mismatched consent IDs. Added a unique `(user_id, client_id, workspace_id)` index and an atomic, scope-allowlisted upsert. Migration `packages/db/drizzle/0005_oauth_token_consent_binding.sql` consolidates legacy duplicate consent rows, merges only supported scopes, backfills bindings when a matching consent exists, revokes unbound legacy token rows, and installs the FK/indexes.
- Regression tests cover consent-generation mismatch for access and refresh tokens, binding during issuance, unique upsert behavior, unsupported/duplicate scope rejection, and schema presence. Fifteen pre-commit static patch assertions passed; post-commit re-reads confirmed the key binding guards, migration journal entry and regression cases. These are source/static checks, **not executed test suites**.
- CI evidence for `8ac441b9adc56f3b2fa669b26410d0569b972b7a`: GitHub check-runs query returned 0 checks, combined commit statuses returned 0 statuses, and the available workflow-run query returned 0 associated runs. This is absence of CI evidence, not a pass; push-triggered workflow execution is not verified by the available run query.
- Environment recheck: Node `v22.16.0`, Python `3.13.5`, Bun unavailable. Local GitHub DNS resolution still fails. Bun tests, Python tests, typecheck, lint, production build, SQL migration dry-run/application, PostgreSQL concurrency integration, browser/security smoke tests and deployment checks are **NOT RUN**.
- The migration has not been applied to any database; no external provider was contacted and nothing was deployed. **Production readiness remains NOT VERIFIED.**

---

## Current audit override — privacy export proxy/accessor hardening (2026-10-27)

- Rechecked live `main` at base SHA [`3e1f5b78fff197157557c2a96c48bcef6289ca78`](https://github.com/SH20RAJ/debo/commit/3e1f5b78fff197157557c2a96c48bcef6289ca78). Implementation, regression tests, and normative contract update: [`fd8b2dc7e384c53f2efd7e871402c4d978f0cea5`](https://github.com/SH20RAJ/debo/commit/fd8b2dc7e384c53f2efd7e871402c4d978f0cea5).
- Finding: the bounded journal-export serializer reflected over repository-returned values and iterated page arrays without rejecting Proxy values first. A hostile repository adapter value could therefore execute `getPrototypeOf`, `ownKeys`, property-descriptor, getter, or custom iterator code during a privacy export before the record was rejected.
- Fix: page arrays are rejected if proxied, custom-prototype, sparse, accessor-backed, symbol-bearing, or decorated with extra properties; the accepted page is copied using own data descriptors before iteration. Row and nested JSON validation rejects Proxy objects/arrays with Node's non-trapping `util.types.isProxy` check before reflection. Added adversarial regression cases for proxied pages, proxied rows/nested values, custom page iterators, and privacy response headers.
- Also fixed privacy-purge response hardening: both the deliberate HTTP 501 fail-closed response and authentication/service errors now receive `Cache-Control: no-store`, `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`. The purge endpoint remains owner-only and performs no deletion.
- Documentation now explicitly requires proxy/iterator-safe privacy export handling. Export remains a bounded journal-only **partial** export with best-effort keyset consistency; purge remains HTTP 501 until a complete, retryable PostgreSQL/R2/Supermemory/connected-provider erasure workflow exists.
- Verification: reviewed the live main ref and implementation diff after push. Source checks confirm the proxy guards, descriptor-based page snapshot, regression-test presence, and purge error-header wrapper. Bun is unavailable; local GitHub DNS resolution fails. The implementation commit currently has zero reported combined status entries; the available workflow-run query (which reports PR-triggered runs only) returned no associated runs, so push-triggered workflow status remains unverified. The new tests, full test suite, typecheck, lint, build, Python suite, PostgreSQL/provider integration, browser smoke tests, and deployment checks are **NOT RUN**.
- No live database or external provider was contacted; nothing was deployed. **Production readiness remains NOT VERIFIED.**

---

## Proxy/accessor execution hardening — 2026-10-27

- Reviewed live `main` at base SHA `023df699667b8564d0a9a5699482f21c65c87469`; implementation commit: [`9477d9941b7914df557369149e4cb446610bb19b`](https://github.com/SH20RAJ/debo/commit/9477d9941b7914df557369149e4cb446610bb19b).
- Finding: reflective validation of approval/action parameter objects could execute Proxy traps; `ActionExecutor.execute()` also accessed request-envelope and tenant-context properties before descriptor validation, allowing getters to run before authorization.
- Fix: reject Proxy values before reflection using `util.types.isProxy`; extract request/input/context fields through own data descriptors and fail closed on accessors or proxied objects. Added regression cases covering proxy objects/arrays, request-envelope getters, context getters, and the requirement that authorization/handlers remain untouched. Updated `docs/specs/security-spec.md`.
- Verification: post-commit diff and live source re-read completed; static source assertions confirmed the intended guard paths. Tests were authored but not executed. Local Node `v22.16.0` / Python `3.13.5`; Composio remote Node `v24.22.1` / Python `3.13.18`; Bun unavailable in both environments. Local GitHub DNS fails and remote Git requires unavailable interactive credentials. The implementation commit has zero combined status entries and zero associated workflow runs; no CI pass is inferred.
- Bun tests, typecheck, lint, build, Python tests, PostgreSQL/browser integration and deployment are **NOT RUN**. No live database/provider was contacted and nothing was deployed.
- **Readiness remains NOT VERIFIED.** No production capability was enabled.

---

## OIDC claim-scope hardening — 2026-10-27

- Rechecked live `main` at base SHA `5a969f267eb57f06f732bdf16ff51e86354c7505`; implementation and regression-test commit: [`bcf9ff6c8821f562a6e665629c6a6b9fd8d843f0`](https://github.com/SH20RAJ/debo/commit/bcf9ff6c8821f562a6e665629c6a6b9fd8d843f0).
- The OAuth/OIDC audit found that `OAuthTokenService.getUserInfo()` returned `updated_at` without requiring the documented `profile` scope. It also found that newly issued ID tokens asserted `auth_time` equal to token issuance time, despite there being no canonical persisted authentication timestamp. That claim could falsely suggest a recent authentication.
- The fix scopes UserInfo `updated_at` to `profile` and omits `auth_time` until the auth flow carries a trustworthy canonical authentication time. Added service-level regressions for both profile-scope paths and an ID-token regression for the missing auth-time source. Updated the OAuth architecture and HTTP API contract.
- Verification: GitHub diff reviewed. Bun tests, typecheck, lint, build, Python tests, live PostgreSQL, browser integration, and deployment smoke tests remain **NOT RUN**. The implementation SHA has zero combined status entries and zero workflow runs. Environment still has Node `v22.16.0`, Python `3.13.5`, no Bun, no local checkout, and shell GitHub DNS failure.
- **Readiness remains NOT VERIFIED.** No production deployment, database mutation, provider call, secret change, email, or notification occurred.

---

## Current audit override — native LangGraph checkpoint gate restored (2026-10-27)

- Rechecked live `main` at base SHA [`16006f7e677045c53f0a4cb54b490ff99bf4b70b`](https://github.com/SH20RAJ/debo/commit/16006f7e677045c53f0a4cb54b490ff99bf4b70b). Implementation and regression-test commit: [`5d2f27e3f5281ae98784b5e01184cb450b522d97`](https://github.com/SH20RAJ/debo/commit/5d2f27e3f5281ae98784b5e01184cb450b522d97). Current main also includes [`698533fffe255af779d7fc87d48a853146e5166e`](https://github.com/SH20RAJ/debo/commit/698533fffe255af779d7fc87d48a853146e5166e), which adds a canonical current-membership predicate to checkpoint reads/thread lookup, and [`6562d0aee8f8d65700972f151f9a1f1a47bf4d84`](https://github.com/SH20RAJ/debo/commit/6562d0aee8f8d65700972f151f9a1f1a47bf4d84), which orders snapshots by persisted write time rather than per-invocation step count.
- Finding: `resolveAgentCheckpointer` accepted `NeonAgentCheckpointer` in production even though `docs/contracts/agent-state.md` requires every production graph entry point to reject adapters until a verified native LangGraph saver exists. The current Neon adapter writes Debo-owned per-node snapshots; it is not passed as LangGraph's native saver and does not provide verified native resume/transactional graph checkpoint semantics.
- Change: the shared resolver now accepts adapters only in explicit `development` or `test` runtimes. Production, staging, and unset/other environments fail closed with `DurableCheckpointRequiredError` (HTTP 503 at the API boundary). Regression tests now assert that even a valid Neon snapshot adapter is rejected in production.
- Remaining adapter caveat: commits `698533f` and `6562d0a` harden read scoping and snapshot ordering. The snapshot `save()` path still performs a membership check before separate writes; race-safe membership predicates on every write and native LangGraph saver integration remain open and unverified.
- Verification evidence: source diffs were reviewed. Combined status checks returned no entries and the workflow-run query returned zero runs for implementation commit `5d2f27e`; this is absence of CI evidence, not a pass. Runtime has Node `v22.16.0` and Python `3.13.5`, but no Bun and no local checkout; GitHub DNS resolution is unavailable from the shell. Bun tests, typecheck, lint, build, Python tests, Neon/PostgreSQL integration, browser smoke tests, and deployment checks are **NOT RUN**.
- Consequence: `POST /api/chat` intentionally fails closed in production even if `DATABASE_URL` is configured, until native LangGraph saver integration and its restart, concurrency, write-race, and cross-tenant tests are implemented and verified. The Neon snapshot schema/adapter remains available for development/test evaluation; no production readiness is inferred.
- **Production readiness remains NOT VERIFIED.** No live database/provider was contacted and nothing was deployed.

---

## Current audit override — approval argument snapshot avoids post-validation serialization hooks (2026-10-27)

- Rechecked live `main` at base SHA `f6323396c50b78236b91e7a0187b25eff5146fa7`; the immediately preceding implementation commit was [`84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc`](https://github.com/SH20RAJ/debo/commit/84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc), followed by its audit-documentation pin at [`f6323396c50b78236b91e7a0187b25eff5146fa7`](https://github.com/SH20RAJ/debo/commit/f6323396c50b78236b91e7a0187b25eff5146fa7).
- Finding: `ApprovalLedgerService.cloneParameters()` first validated and hashed parameters with the descriptor-aware canonicalizer, then called `JSON.stringify(value)` on the original caller-owned object. A polluted inherited `Object.prototype.toJSON` hook could therefore execute after validation (even though a changed serialized payload would later fail its hash check), violating the no-hook serialization boundary.
- Change: the ledger now persists the exact bounded canonical JSON string, parses a detached snapshot from that string, and hashes the same canonical representation. Added an adversarial regression test that installs an inherited `toJSON` hook and asserts it is never invoked. The approval lifecycle, role checks, tenant predicates, expiry, and executor enablement are unchanged; this does not wire approvals into production execution.
- Verification: source-level assertions passed for canonical-string persistence, removal of raw caller-object serialization, regression coverage, and aligned contract text. Node `v22.16.0`, Python `3.13.5`, and global TypeScript `5.8.3` are available; Bun is absent and local GitHub DNS resolution fails. At the reviewed base SHA, GitHub reported no combined status entries and zero associated workflow runs. Bun tests, typecheck, lint, build, Python tests, PostgreSQL/browser integration, and deployment were **NOT RUN**.
- **Production readiness remains NOT VERIFIED.** No deployment, external provider call, secret change, notification, or email occurred. Implementation commit: [`a00b47496ebd39e36d3c70a331605ccaae316be9`](https://github.com/SH20RAJ/debo/commit/a00b47496ebd39e36d3c70a331605ccaae316be9), pushed directly to `main` from reviewed base `f6323396c50b78236b91e7a0187b25eff5146fa7` with a fast-forward-only ref update.

---

## Current audit override — API-key metadata visibility (2026-10-26)

- Reviewed live `main` at base SHA `52fa4ea5d2ba9b6121023cdfb7da0f6161bae200`; implementation commit: [`84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc`](https://github.com/SH20RAJ/debo/commit/84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc), pushed directly to `main` with a non-force ref update.
- Finding: `GET /api/auth/api-keys` resolved a tenant context without a minimum role and `listApiKeys()` queried every key in the workspace. Because the service returned creator ID, scopes, enabled state, usage counters, and timestamps, an ordinary member (and a viewer if routed through a session) could enumerate other members' key metadata.
- Change: the list endpoint now requires member-or-higher role; owners/admins retain workspace-wide listing; ordinary members are restricted by canonical `referenceId = userId` in the database predicate and a second response-layer filter. No API-key scopes or route capabilities were expanded. Added focused service-query/response and route-boundary regression tests; updated the HTTP contract, normative security specification, and decision changelog.
- Source assertions for the staged change passed before commit. The Bun tests, typecheck, lint, production build, Python tests, PostgreSQL/browser integration, and deployment were **NOT RUN**. Environment recheck: Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun is unavailable and local GitHub DNS resolution fails. At the implementation SHA, the combined status endpoint returned no entries and the workflow-run query returned zero runs; this is absence of evidence, not a pass.
- **Production readiness remains NOT VERIFIED.** Tests are authored but unexecuted. No deployment, external provider call, or secret change occurred.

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

## Current audit override — bounded action-executor parameter canonicalization (2026-10-26)

- Reviewed live main at base SHA `33036a2444867b4493a78b31c2414a2fe9a627df`; implementation commit: [`58212b654c2e7d1204b2007fee859cd159e8818e`](https://github.com/SH20RAJ/debo/commit/58212b654c2e7d1204b2007fee859cd159e8818e). Re-read AGENTS.md, architecture documents, ADRs 0001–0019, specs/contracts, roadmap, PROJECT_STATUS.md, and the production audit report before editing.
- Finding: ActionExecutor.cloneJsonRecord() called JSON.stringify() on raw parameters before checking serialized length. Unlike the approval-token/ledger canonicalizer, this path could invoke accessor or toJSON code and materialize a large/deep/cyclic object before rejecting it, contrary to the normative bounded-serialization requirement.
- Change: exported the descriptor-aware bounded approval-parameter canonicalizer and reused it at the action-executor boundary. Parameters are now validated for JSON-only values, safe keys, cycles, accessors, UTF-8 byte budget, node count and depth before JSON parsing, authorization, or handler dispatch. The executor remains read-only for enabled actions; write/destructive actions remain disabled pending the complete approval/executor lifecycle.
- Regression coverage authored: accessor and toJSON hooks are not invoked; oversized and cyclic values fail before authorization or handler execution.
- Verification: source changes and assertions reviewed. Node v22.16.0 and Python 3.13.5 are available; Bun is absent and no local checkout exists in this runtime. Local GitHub DNS resolution fails. Tests, typecheck, lint, build, Python suite, PostgreSQL integration, browser smoke and deployment remain NOT RUN. The reviewed base had no status entries and zero workflow runs; this is absence of evidence, not a pass.
- Readiness remains NOT VERIFIED. No checklist item is promoted to verified.

---
## Current audit override — Supermemory tenant/source metadata and search-filter enforcement (2026-10-26)

- Reviewed live `main` base SHA: `a13f242a6821c8710cd4ee2a55744ac9c0a763b8`. Read the repository operating rules, system/agent architecture, ADR index plus accepted memory/security/multi-tenancy decisions, proposed ADR-0018, memory/security/privacy specifications, provider/API contracts, roadmap/checklist, status ledger, and the prior audit report before modifying source.
- **Finding — cross-workspace result relabeling:** `SupermemoryAdapter.search()` set every result's `workspaceId` to the request context without checking whether the provider explicitly returned a different workspace in the result or its metadata. This could make a wrongly namespaced/provider-corrupted result appear to belong to the caller's workspace.
- **Finding — provenance conflict:** when both top-level and metadata `sourceId` values existed, the adapter silently preferred metadata. It also replaced the existing record's `metadata.userId` with the current querying user, potentially misattributing records in a shared workspace.
- **Finding — ignored contract filters:** the public `MemorySearchParams` type includes `types`, `sourceId`, and `minConfidence`, but the adapter did not enforce them.
- **Change:** validate explicit `workspaceId` and `workspace_id` values on result and metadata records against the canonical workspace; reject top-level/metadata source-ID conflicts; validate and apply source/type/confidence filters in the adapter after validating the entire provider result; return no results without a provider call for `types: []`; preserve provider creator attribution. No identity is inferred from provider metadata, and no cross-tenant fallback is added.
- **Regression coverage authored:** metadata workspace mismatch, top-level workspace mismatch, conflicting source IDs, source/type/min-confidence filtering, original creator attribution, invalid confidence rejection before network dispatch, and empty-type-filter no-dispatch behavior.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun unavailable and there is no local checkout in this runtime. The base SHA had no combined status entries and no associated workflow runs. Unit tests, typecheck, lint, build, Python tests, live Supermemory integration, cross-workspace probes and deployment remain **NOT RUN**. No provider API was contacted. Authored tests are not treated as passing tests.
- Readiness remains **NOT VERIFIED**. Implementation commit: [`afb453322aa2a2dec91fd28f2c5cb16991492739`](https://github.com/SH20RAJ/debo/commit/afb453322aa2a2dec91fd28f2c5cb16991492739), pushed directly to `main` from reviewed base `a13f242a6821c8710cd4ee2a55744ac9c0a763b8` with a fast-forward-only ref update. Tests remain unexecuted; no checklist verification is inferred from authored tests.

---

## Current audit override — authoritative OIDC discovery and JWKS routing (2026-10-26)

- Reviewed live `main` base SHA: `61a563f3d96fb762818dc5b306fca093ca4b1f1e`; inspected the current gateway implementation and regression suite after reading the repository operating rules, architecture, accepted ADRs, security/API contracts, roadmap, status ledger, and previous audit notes.
- Finding: the gateway returned static discovery metadata advertising `HS256` plus a placeholder symmetric `oct` JWKS without key material. The canonical OAuth implementation signs OIDC ID tokens with RS256 and exposes a configured public RSA JWK, so the edge response was inconsistent and not usable for verification.
- Change: discovery and JWKS requests now flow through the existing trusted-upstream proxy instead of being synthesized at the edge. Missing or invalid auth/web origin returns 503. The static informational auth portal is unchanged.
- Tests authored for exact upstream paths, RS256 discovery metadata, public-only RSA JWKS, and fail-closed behavior when no upstream is configured. Tests, typecheck, lint, build, Python/browser smoke, live OAuth integration, and deployment remain **NOT RUN**.
- Environment: Node `v22.16.0`, Python `3.13.5`; Bun unavailable and local GitHub DNS resolution fails. The reviewed base had no status entries and the workflow-run query returned zero runs; this is not a pass.
- Readiness remains **NOT VERIFIED**. No deployment, external provider call, or notification was performed. Implementation commit: [`742632df1bf03199ee433592d6ce587f172dad95`](https://github.com/SH20RAJ/debo/commit/742632df1bf03199ee433592d6ce587f172dad95), pushed directly to `main` without a candidate branch or force-push.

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

## Follow-up correction — storage-key control-character validation (2026-10-26)

- Re-reviewed live `main` at `6e9dab9114f891421801bc0801a2602efd0de28f` after the source-preview changes. The newly added control-character regex was over-escaped in the TypeScript source and could be invalid at module load.
- Replaced the regex with an explicit character-code check and added a regression assertion for newline/control characters in a persisted filename.
- Tests, typecheck, lint, build, MCP/PostgreSQL integration, browser smoke and deployment remain NOT RUN. Bun is unavailable; readiness remains **NOT VERIFIED**.

---

## Follow-up audit — keep untrusted source titles out of MCP responses (2026-10-26)

- Reviewed live `main` base `815fd38731baffa87c3c9f36dd59b3dde8d85824` and inspected the preceding source-authorization and contract diffs.
- Removed source titles from the MCP preview response because titles/filenames are untrusted imported metadata and are not needed to authorize or open a preview. The response now contains only the canonical source ID, a short-lived signed URL and its expiry. Added rejection of control characters in persisted storage-key filenames.
- Updated regression assertions and the MCP contract. Tests, typecheck, lint, build, PostgreSQL integration, browser/MCP smoke and deployment remain NOT RUN. Bun is absent and local GitHub DNS fails.
- Readiness remains **NOT VERIFIED**. This follow-up does not establish production R2/Neon behavior or end-to-end tenant isolation.

---

## Current audit override — canonical MCP source-preview authorization (2026-10-26)

- **Reviewed live `main` base:** `612ae895407bfa1e360bea4cf25e2ee8c1ff9d94`. Read `AGENTS.md`, architecture docs, ADRs 0001–0019, specs/contracts, roadmap/backlog/definition of done, `PROJECT_STATUS.md` and the current audit report before editing. Rechecked the current branch ref, diff and CI status; the base has no reported status entries or workflow runs, which is not a pass.
- **Finding:** MCP built a storage key from caller-supplied source ID and filename, then signed it without checking a canonical source row. A guessed ID could produce a signature for an object even if no source record existed.
- **Change:** the production MCP app now resolves source rows from Neon by both source ID and authenticated workspace ID; only ready rows with a stored raw key can be previewed. The dispatcher independently verifies source ID, workspace, status and exact key namespace, rejects caller-supplied filenames, and signs only the stored key. R2 is optional when wholly unconfigured, but partial credentials fail startup. The tool is undiscoverable and uncallable unless both storage and lookup are configured.
- Regression tests were authored for exact key boundaries, canonical-key signing, missing lookup, filename injection and cross-tenant rows. **Tests are NOT RUN.**
- Files changed: storage key helper/tests; MCP dispatcher/server and app wiring/tests; MCP contract/spec; status, audit report and decision changelog.
- Environment: Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun absent, local GitHub DNS fails. Frozen install, tests, typecheck, lint, build, browser/MCP smoke, PostgreSQL integration and deployment were **NOT RUN**. Readiness remains **NOT VERIFIED**.
- Reviewed base SHA: `612ae895407bfa1e360bea4cf25e2ee8c1ff9d94`. **Implementation commit:** [`b4ce2645bdab04b4c08ab3b0cdf68d6a8b94bf40`](https://github.com/SH20RAJ/debo/commit/b4ce2645bdab04b4c08ab3b0cdf68d6a8b94bf40), pushed directly to `main` without force-push or a candidate branch. The follow-up documentation commit pins this exact implementation SHA; verification remains NOT VERIFIED.
- Remaining blockers: approval/executor wiring, durable tenant-bound Neon checkpoints, model-backed reasoning/citation evaluation, complete cross-store privacy export/purge, quota reconciliation, end-to-end tenant audit and reproducible build gates.

---

## Current audit override — MCP HTML/resource and HTTP boundary hardening (2026-10-26)
- Exact implementation refs: MCP hardening source/docs commit `6c5f6487729db62d826069830f523bfea8764ba0`; follow-up syntax/test-assertion correction `c4013d826227af39514b5b98604c14ce0c398423`. Both were pushed directly to main without force-push or candidate branches. Main at this audit-note update began at `c4013d826227af39514b5b98604c14ce0c398423`.
- CI evidence after the correction: GitHub combined status returned no status entries and the workflow-run query returned no runs for `c4013d826227af39514b5b98604c14ce0c398423`. This is absence of verification, not a pass. Tests, typecheck, lint, build, browser/MCP smoke, PostgreSQL integration and deployment remain NOT RUN; readiness remains NOT VERIFIED.

- Reviewed live main base SHA: 868118d071f2e9312180f5758a539c05a45c394f; rechecked the branch ref and latest code/docs diff before preparing this round. This audit moved to a different subsystem rather than repeating the API-key scope changes.
- Finding: MCP UI frames interpolated URI query values into HTML/SVG without escaping; caller-controlled confidence was rendered as “Verified”; approval buttons contained inline JavaScript despite having no server-owned approval lifecycle; the MCP POST handler buffered unbounded JSON and returned raw dispatch exception text as a parse error; the source tool signed previews for 3,600 seconds despite the 900-second storage policy; debo_get_memory was advertised without a dispatcher implementation; and missing storage returned a mock preview URL.
- Change: escape all dynamic frame text, strictly allowlist frame paths/query keys and bound graph nodes, label citation cards as unverified previews, disable approval controls, enforce a 1 MiB actual streamed JSON ceiling and JSON-RPC validation, sanitize auth/dispatch errors, add private response headers, bound tool arguments, stop advertising the unsupported memory getter, require configured storage for source previews, and cap signed URL lifetimes at 900 seconds in both the MCP caller and storage service.
- Added regression tests for hostile HTML/SVG content, forged confidence values, inert approval controls, oversized/misdeclared bodies, safe dispatch errors, tool discovery/runtime availability, source preview TTL, and storage TTL rejection. Tests are authored, NOT EXECUTED.
- Related contracts updated: docs/contracts/mcp.md, docs/specs/mcp-spec.md, and the production audit report. The source-preview path still needs a canonical source-row authorization lookup; the approval lifecycle/executor, Neon checkpointing, privacy export/purge, quota reconciliation and full tenant audit remain open.
- Environment rechecked: Node v22.16.0, Python 3.13.5, TypeScript 5.8.3; Bun remains unavailable and local git ls-remote cannot resolve github.com. Tests, typecheck, lint, build, browser/MCP integration, PostgreSQL integration and deployment remain NOT RUN. Current readiness remains NOT VERIFIED.

---

Verification note: current-head CI must be rechecked after the main ref update; an empty status response is not evidence of a successful build. The reviewed base commit has no reported combined checks.

## Current audit override — API-key capability enforcement across web and MCP (2026-10-26)

- Reviewed live `main` base SHA `6e3583d191cf2403cd3ac78e4a084fe0eed77c56`; inspected its latest diff and rechecked the branch ref before preparing this change.
- Finding: first-party API-key scopes were accepted as arbitrary strings, `*` acted as a universal wildcard in service-level verification, and the web auth middleware verified a scope only when a caller explicitly supplied one. Consequently, API keys could authenticate to unclassified routes, including API-key management, workspace administration, OAuth client management and privacy endpoints. MCP authenticated API keys without carrying scopes into tool dispatch; the destructive memory-forget tool executed without its required server-owned approval path.
- Change: added a closed scope allowlist; read-only default for new keys; default-deny method/path policy for first-party API-key HTTP requests; additive route-level scope checks; unsupported legacy scope filtering; rotation rejection for unsupported scope names; MCP scope propagation, tool-list filtering and call-time capability checks; removed all write-capable MCP memory tools from discovery/dispatch pending approval wiring; disabled journal deletion; and removed unimplemented PATCH/destructive DELETE grants from the OAuth route policy.
- Compatibility: `read` and `write` remain aliases for `memory.read` and `memory.write` only. Write never implies read. All session-cookie and OAuth-token handling remains on its existing separate paths. No tenant or role checks were weakened.
- Focused regression tests were added/updated for HTTP scope mapping, administrative-route denial, scope validation, legacy-scope behavior, MCP per-tool read/write separation, and disabled memory deletion. They have NOT been executed.
- Reviewed base SHA: `6e3583d191cf2403cd3ac78e4a084fe0eed77c56`. The code, tests, normative contracts, status ledger and this audit entry are included in the same cohesive main-branch commit; its exact resulting SHA is available from GitHub commit metadata after the ref update.
- Verification evidence: Node v22.16.0, Python 3.13.5, global TypeScript 5.8.3; Bun absent. Local GitHub DNS resolution fails. The reviewed base commit reports zero combined status checks. Tests, typecheck, lint, build, Python tests, browser/MCP smoke tests, PostgreSQL integration and deployment were NOT run. No CI success or runtime correctness is inferred from source edits.
- Readiness remains **NOT VERIFIED**. Outstanding release blockers include live PostgreSQL tests and migration evidence, server-owned approval/executor wiring, durable tenant-bound Neon LangGraph checkpointing, model-backed reasoning/citation evaluations, complete cross-store privacy export/purge, billing quota/ADR reconciliation and end-to-end auth/tenant verification.

---

## Current audit override — atomic first-party API-key rotation (2026-10-26)

- Reviewed live `main` base `3716b978b4616536a714365cb3922bec00878b93`; the intervening commit since the prior API-key HTTP-boundary audit only isolated test module mocks and did not change rotation behavior.
- Replaced separate revoke-then-create API-key rotation with a single parameterized PostgreSQL CTE statement. The old active row is deleted only when the replacement insert can occur in that same statement, so an insertion failure rolls back the deletion. Current owner/admin membership, workspace plan, active-key quota, active/unexpired state, and stored scope-array bounds are rechecked in the mutation.
- Disabled or expired keys cannot be reactivated. Omitted `expiresInDays` preserves the existing absolute expiry; supplied expiry is validated to 1–3650 days. API-key IDs now use a cryptographically random ULID-form identifier (`key_` plus 26 Crockford Base32 characters), aligning newly generated IDs with the data-spec ULID contract.
- Added regression coverage for one-statement rotation, expiry preservation, invalid expiry rejection and disabled-key non-reactivation; updated HTTP API and security specifications. The full scope allowlist and route-by-route API-key capability enforcement remain open.
- Tests, typecheck, lint, build, Python tests, browser smoke, PostgreSQL integration and deployment were NOT run: Bun is unavailable, local GitHub DNS resolution fails, current-head status/check entries are empty, and the latest returned workflow failure is on stale SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` from 2026-09-24. - Contract conflict discovered during the audit: ADR-0017 and the normative plans spec list Free/Pro active API-key quotas as 5/25 and rate limits as 100/600 RPM, while `packages/auth/src/plans.ts` and its tests currently use 3/15 and 60/300 RPM (and also differ on workspace counts and Free retention). Rotation reuses `getPlanQuotas` and does not introduce a second quota source, but billing/plan compliance remains NOT VERIFIED. No quota values were changed; a product/ADR/spec reconciliation is required before further quota changes.
Readiness remains **NOT VERIFIED**; no checklist item was promoted to verified.
- Atomic-rotation implementation commit: [`c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3`](https://github.com/SH20RAJ/debo/commit/c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3). This follow-up also aligns new key IDs with the ULID contract and records the existing plan-quota discrepancy. No verification or readiness claim is inferred from the commit.

---

## Current audit override — first-party API key management boundary (2026-10-26)

- Rechecked live main before editing: 2e3d68bd21383832318de7565113951b6a7c4f57. Compared it with the previously confirmed 99893672bbe469e6c8489127203955c68653e242: main is 63 commits ahead. Inspected the latest two commits and the intervening history to avoid repeating the OAuth client-registration work.
- Read AGENTS.md, the architecture documents, ADRs 0001–0019, normative specs and contracts, ROADMAP.md, backlog/Definition of Done, the production schedule/checklist, PROJECT_STATUS.md and the current audit report before editing.
- Finding: first-party API-key management handlers used unbounded request.json(); rotation swallowed malformed JSON and proceeded with a destructive revoke/reissue operation; private key metadata and one-time bearer secrets lacked an explicit no-store/no-cache/nosniff response policy; raw exception messages could be returned and unexpected service failures were often mislabeled as 400.
- Change: enforce a 16 KiB actual streamed JSON ceiling, strict object/field/type validation, bounded names/scopes/expiry values, private headers on every success/error path, safe error mapping, bounded path identifiers, and rejection of malformed rotation requests before service mutation. Existing role checks and tenant-scoped service calls remain intact.
- Regression coverage authored for request-size enforcement (declared and actual), media type, malformed/non-object JSON, unknown fields, invalid types, duplicate scopes, expiry bounds, auth-before-parse, no-store headers, rotation side-effect prevention, service unavailability and error non-disclosure.
- Reviewed base SHA: 2e3d68bd21383832318de7565113951b6a7c4f57. The implementation commit is the single cohesive commit titled “fix(security): harden first-party API key management boundary”; its exact SHA is available from the live main commit metadata after the ref update.
- Verification environment: Node v22.16.0, Python 3.13.5, global TypeScript 5.8.3; Bun is absent. Local git ls-remote fails because this environment cannot resolve github.com. Current combined status entries are empty; the latest returned main Actions run is a failure on stale SHA a0272adea567616c65e63d97d9e495fd597b0e2a from 2026-09-24. The main branch currently reports protection disabled.
- Tests, typecheck, lint, build, Python tests, browser/security smoke tests, PostgreSQL integration and deployment were NOT run. No requirement is promoted to verified. API-key rotation atomicity, complete scope allowlisting, end-to-end auth/tenant proof, and the other previously recorded production blockers remain open.
- Readiness remains NOT VERIFIED.

---

## Current audit override — developer OAuth client registration boundary (2026-10-26)

- Rechecked live `main` before editing: `86f1b70314e064e12cf9f7b6ddf0357de156999b`. The supplied prior reference `99893672bbe469e6c8489127203955c68653e242` is 61 commits behind. Inspected the complete intervening history/diff; the developer client route was introduced with OAuth and had no later bounded-registration or response-cache hardening.
- Read `AGENTS.md`, the architecture documents, ADRs 0001–0019, normative specs and contracts, relevant security/auth research and policies, `ROADMAP.md`, backlog/Definition of Done, the production schedule/checklist, `PROJECT_STATUS.md`, and the current audit report before editing.
- Finding: `POST /api/oauth/clients` used unbounded `request.json()`, accepted loose field shapes and coercions, and returned the entire service result including the database `secretHash`. GET/POST/DELETE responses lacked private cache and nosniff headers; database failures could be mislabeled as 400/401. DELETE silently accepted repeated `clientId` query parameters.
- Change: use the shared actual-streamed-byte JSON reader with a 16 KiB ceiling; require JSON and strict bounded registration fields; reject unknown fields, duplicate scopes/redirect URIs, unsupported scopes, invalid URL policy and non-boolean `isPublic`; cap registration values in the service layer; return sanitized client objects without `secretHash`; apply `no-store`/no-cache/nosniff to all route responses; fail closed with generic 503s on unexpected service/database errors; reject duplicate client identifiers on deletion.
- Regression coverage authored for request size (declared and actual), media type, malformed/non-object JSON, unknown fields, invalid types, duplicate scopes/redirects, oversized names, authentication-before-body-parsing, private headers, secret-hash non-disclosure, sanitized database errors, repeated delete query parameters, and service unavailability.
- Reviewed base SHA: `86f1b70314e064e12cf9f7b6ddf0357de156999b`. This source, test, contract/spec, status and audit update is committed together; the exact implementation SHA is available from current `main` commit metadata.
- Verification environment: Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun is absent. `git ls-remote https://github.com/SH20RAJ/debo.git refs/heads/main` fails because this environment cannot resolve `github.com`. Current-head combined statuses and check runs are empty. The latest returned main workflow run is a failure on the stale SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` from 2026-09-24, not evidence for current main. The branch-protection endpoint returned 403 (resource not accessible), so its current state could not be independently rechecked.
- Tests, typecheck, lint, build, Python tests, browser/security smoke tests, database integration and deployment were NOT run. No completion item is promoted to verified.
- **Readiness remains NOT VERIFIED.** Durable approval execution, Neon-backed checkpointing, model-backed reasoning/citation evaluation, complete multi-store privacy export/purge, full auth/tenant audit, and reproducible current-head gates remain release blockers.

---

## Interactive OAuth consent boundary — 2026-10-26

- Rechecked live main at cdc22ac872080abccb00594b154e0c12bdf0a141 and inspected the latest commit diffs. The last application-code change was the bounded chat request parser correction; no later code change covered OAuth consent.
- Finding: the OAuth authorization route used the generic tenant resolver, which accepts API keys and OAuth bearer tokens, to issue authorization codes and record consent. The consent POST also buffered unbounded JSON, and authorization-code redirects had no explicit no-store/nosniff response policy.
- Change: added a browser-session-only tenant resolver and used it for authorization-code issuance and consent mutation; rejected duplicate recognized OAuth query parameters; enforced application/json and a 16 KiB actual streamed-byte limit on consent JSON; and added no-store/nosniff headers to authorization redirects and consent responses.
- Regression coverage authored for API-key-only consent denial, duplicate query parameters, declared/streamed body ceilings, content-type rejection, one-time code redirect headers, and session-cookie parsing.
- Reviewed base: cdc22ac872080abccb00594b154e0c12bdf0a141. Source, tests, contracts/specs, status and audit ledger are included in the same implementation commit; its SHA is available from GitHub metadata.
- Environment: Node v22.16.0, Python 3.13.5; Bun absent; local git ls-remote fails because DNS cannot resolve github.com. The current combined status endpoint has no entries. The latest workflow run returned for main is stale (2026-09-24); it does not verify this change. Tests, typecheck, lint, build, browser smoke, database integration and deployment were NOT run.
- Readiness remains NOT VERIFIED. No completion item is newly verified.

## Chat API bounded request parsing — 2026-10-26

- **Reviewed live main base:** `1fb4258762a1a443cdcca3da4eba96336b7e2516`. Re-read `AGENTS.md`, architecture index/system and agent-harness docs, accepted runtime/database/security/multi-tenancy ADRs, agent state contract, security/privacy specs, HTTP API contract, roadmap/backlog, completion schedule/checklist, and `PROJECT_STATUS.md`. Inspected the exact latest commit diff and confirmed there was no newer checkpointing implementation to avoid repeating.
- **Finding:** `POST /api/chat` called `request.json()` without a byte ceiling, did not enforce JSON content type, silently filtered malformed/client-supplied roles, and returned private conversation data without a `no-store` cache policy. A request could consume excessive memory before validation.
- **Change:** extracted the existing UI-action streamed JSON reader into a shared bounded parser without changing its 64 KiB ceiling; applied a 2 MiB actual-streamed-byte ceiling to chat; validates UTF-8/content type/object shape/message count/roles/per-message length/query length; applies private cache and nosniff headers to success and error responses.
- **Regression coverage authored:** declared oversize, inaccurate Content-Length with oversized actual bytes, unsupported media type, client-supplied system role, overlong message/query, malformed UTF-8, and successful SSE response headers/event. Existing UI-action tests retain coverage of the shared 64 KiB parser.
- **Implementation commit:** [`26aca4eab813246cd2f90084522b5322deaf0edd`](https://github.com/SH20RAJ/debo/commit/26aca4eab813246cd2f90084522b5322deaf0edd).
- **Post-write correction:** source re-read found over-escaped Content-Length digit matching and SSE newline delimiters in the first commit. Both are corrected here; message-property narrowing is explicit. This is source correction only, not runtime test evidence.
- **Follow-up correction:** [`70abc8ef9c3eeb2311aea5a2a13f703afc6a83f3`](https://github.com/SH20RAJ/debo/commit/70abc8ef9c3eeb2311aea5a2a13f703afc6a83f3) corrects the parser regex and SSE delimiters before runtime verification.
- **Verification:** Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun absent and local GitHub DNS resolution fails. Tests, typecheck, lint, build, browser smoke tests and deployment were NOT run. GitHub Actions/status for the reviewed base showed zero runs/status entries; branch protection is disabled.
- **Readiness: NOT VERIFIED.** No checklist item is promoted to verified.
- **Safety:** no secrets, provider calls, external writes, notifications, or deployments.

---

## Supervisor checkpoint bypass correction — 2026-10-26

- **Reviewed live main base:** `22429e296c3a17bdc6eb5e2d8ce28b56ba900fb9`. Compared the current head with its parent: the only intervening commit (`22429e296c3a17bdc6eb5e2d8ce28b56ba900fb9`) was a documentation-only approval-audit SHA pin; no checkpointing work had been completed since the prior code audit.
- **Finding:** `DeboAgentGraph` used the shared production checkpoint resolver, but `DeboSupervisorGraph` bypassed it and defaulted directly to `MemoryCheckpointer`. Production supervisor construction could proceed with process-local-only snapshots. The resolver also treated a caller-provided `durability: "durable"` string as sufficient, despite the contract stating that marker is not proof of persistence.
- **Implementation commit:** [`c8462b6316745b160c6999e074e457572f849787`](https://github.com/SH20RAJ/debo/commit/c8462b6316745b160c6999e074e457572f849787). Both graph paths now share a fail-closed resolver; it rejects all production construction until a verified Neon-backed native LangGraph saver exists. Regression tests cover default supervisor construction and self-declared durable adapters.
- **Boundary:** this is a fail-closed correction, not durable checkpointing. Supervisor still only saves a final manual snapshot; no native saver, migration, restart/concurrency integration test, or production thread registry is implemented.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun absent; local GitHub DNS resolution fails. GitHub Actions/status for reviewed base: zero runs and zero status entries; main branch protection disabled. Tests, typecheck, lint, build, PostgreSQL integration and deployment were NOT run. Static source consistency checks only.
- **Readiness: NOT VERIFIED.** No checklist item is promoted to verified.

---

## Approval audit mutation guard and expiry authorization — 2026-10-26

- **Reviewed live main base:** `896c22e40193b74a8b67db333b30d3038a8901a8`. Compared the live head with its parent; the previous approval lifecycle implementation is complete as a source change and was not repeated. Re-read repository rules, architecture/agent-harness docs, accepted database/security/multi-tenancy/workflow ADRs, approval/security contracts, roadmap/backlog/DoD, completion schedule/checklist and status.
- **Finding:** lifecycle audit rows could be directly updated, deleted or truncated, and lazy expiry lacked the role predicate required by the normative contract.
- **Change:** added migration `0003_tool_approval_events_append_only.sql` with direct-DML update/delete/truncate guards. Nested FK cascade deletion is allowed to preserve tenant erasure; database-owner/superuser bypass remains possible and role separation is still required. The lazy-expiry CTE now rechecks the initiating operation's required role.
- **Tests authored:** migration trigger and snapshot/journal checks plus a source-level expiry-authorization regression assertion. No PostgreSQL integration test could run, so nested FK cascade behavior remains unverified.
- **Verification:** Node v22.16.0, Python 3.13.5; Bun absent; local GitHub DNS fails. Actions/status queries were empty for the reviewed head. No test/typecheck/lint/build/migration/browser/deployment gates ran.
- **Implementation commit: [`ea3f8224011fedae65e836436ab515188f02e73f`](https://github.com/SH20RAJ/debo/commit/ea3f8224011fedae65e836436ab515188f02e73f)**
- **Readiness: NOT VERIFIED.** No verification count changed.

---

## Approval ledger lifecycle primitives — 2026-10-26

- **Reviewed live main base:** `b5b4e05c88491b2b2bf3021f45961c52019f1f06`. The latest diff since the previous audit checkpoint was inspected; the prior approval-schema/test correction is complete and not repeated. Re-read `AGENTS.md`, architecture index/system and agent-harness docs, relevant accepted ADRs (runtime, database, security, multi-tenancy), proposed ADR-0018, security spec, approval contract, roadmap/backlog/DoD, completion schedule/checklist and current status before editing.
- **Finding:** the durable schema existed but no service implemented canonical issuance, role-bound approval resolution, expiry transition or atomic one-time consumption plus audit. The configured `@debo/db` client uses `drizzle-orm/neon-http`; Drizzle's official driver documentation explicitly states this driver does not support interactive transactions. A multi-query transaction callback would therefore be incorrect.
- **Change:** added `packages/agent/src/safety/approval-ledger.ts` and exported it from the safety barrel. It uses one PostgreSQL CTE statement per lifecycle mutation, with event insertion in the same statement; the database rolls the row transition back if the audit insert fails. Each statement checks workspace membership or canonical workspace ownership, and roles/risk are server-policy values rather than payload fields. Consumption requires the same requester, workspace, tool, risk, bounded canonical parameter hash, approved state and unexpired row; stored arguments are re-hashed before being returned.
- **Safety boundary:** no route, graph, token issuer or action executor is wired. There is no production tool policy registry, so this code does not enable any sensitive action. Consuming a row is only a prerequisite; real idempotent execution and ambiguous-outcome reconciliation remain separate blockers. Event immutability against direct database mutation is also unresolved.
- **Regression tests authored:** unknown tool rejected before DB access, unsafe parameters rejected before DB access, server-policy issuance, conditional decision, replay/mismatch rejection, stored-argument tampering, and source checks for single-statement consume/audit plus tenant predicates.
- **Verification:** local environment rechecked: Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun absent and `git ls-remote` fails because GitHub DNS cannot resolve. GitHub Actions reports zero runs for the reviewed base and combined status is empty. Tests, typecheck, lint, build, PostgreSQL migration/integration, browser smoke tests and deployment were NOT run. Main protection is disabled.
- **Implementation commit:** this audit entry and implementation are part of the same cohesive commit; use the commit metadata for its SHA (the reviewed base is recorded above).
- **Readiness: NOT VERIFIED.** No checklist item is promoted to verified.

---

## Durable approval ledger schema foundation — 2026-10-26

- **Reviewed base:** `60442e8aef3fa9b89c93cd4458921548d70b0c2b`.
- **Implementation commit:** [`edff9b0875165d4a9e74c1ff3dda4dbedaa42a7b`](https://github.com/SH20RAJ/debo/commit/edff9b0875165d4a9e74c1ff3dda4dbedaa42a7b). Adds approval lifecycle fields and constraints to the Drizzle schema, a new migration and snapshot/journal entry, tenant-bound lifecycle event table, schema/migration tests, normative contract and corrected permission/data-model docs.
- **Migration compatibility:** legacy pending/approved rows without canonical requester, risk, hash, expiry and idempotency bindings are moved to `expired` and receive a migration event. The schema restricts active statuses, SHA-256 hash shape, risk tier, idempotency-key length and expiry to 15 minutes. Consumed records must have a valid approval/consumption chronology.
- **Follow-up correction:** corrected the Drizzle journal timestamp to the current run window and changed the schema test to assert journal fields individually (the prior exact-object assertion would have failed because the entry also contains `when`). The consumed-state check now rejects consumption timestamps earlier than approval.
- **Post-write consistency audit:** corrected the new approval-event snapshot so `tool_approval_events.id` is marked as the primary key, and added a regression assertion. The correction is in [`7e73f4156f7794bccdeee4754239fa235b0200e3`](https://github.com/SH20RAJ/debo/commit/7e73f4156f7794bccdeee4754239fa235b0200e3). The added test was line-wrapped for the repository's Prettier width; Prettier itself remains unavailable and has not run.
- **Implementation boundary:** this is schema/migration groundwork only. The migration has NOT been applied to Neon. No approval issuer, resolve endpoint, atomic consume-plus-audit service, registered executor, idempotency/reconciliation path or database-enforced audit immutability is wired. External/destructive writes remain disabled.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun absent; local GitHub DNS resolution fails. The implementation SHA had zero Actions runs and zero combined status entries when checked; Actions is disabled for this account and branch protection is disabled. Tests, typecheck, lint, build, migration, browser smoke tests and deployment were NOT run.
- **Readiness: NOT VERIFIED.** No item is promoted to verified.

---

## OAuth token endpoint request hardening — 2026-10-26

- **Reviewed live main base:** `0302e22915bb455bdb2d0477a5420161356dabaf`; the user-supplied prior ref `99893672bbe469e6c8489127203955c68653e242` is 38 commits behind the reviewed head.
- **Finding:** `POST /api/auth/oauth2/token` buffered unbounded bodies via `request.text()` / `request.json()`, silently collapsed duplicate form keys with `Object.fromEntries`, accepted non-standard JSON bodies, and let HTTP Basic credentials override body client credentials instead of rejecting mixed authentication methods. Public clients were not explicitly rejected when they submitted a secret or used Basic authentication.
- **Correction:** require form-encoded requests; enforce a 16 KiB ceiling against declared and actual streamed bytes; reject invalid UTF-8 and duplicate form fields; reject mixed client-auth methods; enforce public-client `client_id`-only and confidential-client secret requirements; standardize safe no-store/nosniff responses and catch database/key-verification errors.
- **Regression coverage authored:** dishonest and oversized Content-Length handling, duplicate form fields, mixed Basic/body authentication, and rejection of JSON token requests. These tests are authored, not executed.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun unavailable; local GitHub DNS resolution still fails. Latest reviewed head had 0 Actions runs and 0 combined status entries. No test/typecheck/lint/build/browser/deployment checks executed. No deployment or external contact performed.
- **Readiness: NOT VERIFIED.** OAuth hardening source changes do not establish full OAuth compliance or production readiness.

---

## Approval parameter serialization bounds — 2026-10-26

- **Reviewed live base:** `516aeb580a3274a6fdcf06fc5af532a4ab482384`. The supplied prior ref `99893672bbe469e6c8489127203955c68653e242` is an ancestor; live `main` is 36 commits ahead. Rechecked the current head and recent diffs before editing, plus AGENTS.md, architecture, ADRs 0001–0019, normative specs/contracts, roadmap, completion schedule/checklist, and current status.
- **Implementation commit:** [`0666ede5bfa7314ea6c43f021f14439eabd0c399`](https://github.com/SH20RAJ/debo/commit/0666ede5bfa7314ea6c43f021f14439eabd0c399) — bounded approval parameter canonicalization and signing-secret validation; source/tests/spec changes are present, but no runtime gate has been executed.
- **Finding:** the standalone approval-token helper recursively canonicalized parameters but had no aggregate byte, node-count, or nesting-depth budget. Direct callers could force excessive serialization work or stack depth before a token was even verified. This helper is not the durable approval ledger and is not wired as sufficient authorization for actions.
- **Correction:** canonical parameter serialization now rejects inputs above 256 KiB of aggregate UTF-8 JSON, 20,000 nodes, or depth 32; it charges serialized fragments incrementally before assembling the final representation. Signing secrets must contain at least 32 UTF-8 bytes and no whitespace.
- **Regression coverage authored:** oversized ASCII and multibyte strings, excessive nesting, excessive array nodes, and whitespace-only signing secrets. These tests are authored but have not been executed.
- **Scope limit:** durable server-owned approval issuance, canonical approval-row verification, atomic one-time consumption, immutable audit transaction, and idempotent real action execution remain unimplemented. Write-capable actions remain disabled.
- **Verification:** Node `v22.16.0` and Python `3.13.5` available; Bun absent. Local `git ls-remote` still fails because DNS cannot resolve GitHub. No tests, typecheck, lint, build, Python, browser, or deployment checks were run. GitHub Actions remains disabled for this account; current head has no workflow runs/status evidence.
- **Readiness: NOT VERIFIED.** No checklist requirement is promoted to verified by this source-only change.

---

## Worker ingress hardening — 2026-10-26

- **Reviewed base:** `daa3995c10f346df8dcf927fae93be81ab15c7f9` is the implementation commit now on `main`; its parent was `8121bd52d17c0cd7a690d363287a7a6071f91c45`. Re-read `AGENTS.md`, architecture documents, ADRs 0001–0019, normative specs/contracts, roadmap, production schedule/checklist, current status, and the live worker source/tests before editing.
- **Finding:** `apps/worker` accepted unauthenticated `POST /events` and `GET /runs/{idempotencyKey}` requests, buffered event JSON without a body ceiling, and could select the process-local executor when `NODE_ENV` was unset. The in-memory executor is not a durable production workflow runtime; event identity fields are not proof of caller identity.
- **Correction:** require a runtime-only `DEBO_INTERNAL_AUTH_SECRET` (minimum 32 bytes, no fallback), timing-safe bearer comparison, authentication before parsing/lookup, a 64 KiB streamed JSON limit, typed errors without raw exception details, and `no-store`/`nosniff` responses. Added separate liveness/readiness semantics; the process-local executor is now limited to explicit development/test environments, while production/staging/unset environments remain unready and return HTTP 503 until durable Trigger.dev execution and canonical tenant binding are wired.
- **Regression tests authored:** internal auth and run-record access, streamed payload ceiling, missing-secret fail-closed behavior, and production readiness fail-closed behavior. Existing worker event tests now send test credentials. Tests are authored, not executed.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun is unavailable. Local `git ls-remote` fails because DNS cannot resolve `github.com`. A manual dispatch of `.github/workflows/build-test.yml` on `main` was rejected by GitHub with HTTP 422: “Actions has been disabled for this user.” Exact implementation SHA `daa3995c10f346df8dcf927fae93be81ab15c7f9` has 0 workflow runs, 0 combined status entries and 0 check runs. Main branch protection remains disabled.
- **Readiness: NOT VERIFIED.** No tests/typecheck/lint/build/browser checks or deployment were executed. The worker is intentionally not production-ready until a durable executor and canonical tenant resolution are implemented and verified.

---

## CI reproducibility execution — 2026-10-26

- **Reviewed base:** `8b45c2a492f89a46e9647e3409c7737da09775d1` (`docs(plan): add exit-gated production completion schedule`). Re-read AGENTS.md, architecture index, ADR-0001, package scripts, schedule, checklist, current workflow and status/audit notes.
- **Finding:** CI only invoked the single root gateway security test file, not the remaining root security/skills test suites. Main-branch runs used `cancel-in-progress: true`, risking loss of run evidence during successive commits. There was no aggregate job that explicitly failed when either required suite was skipped or cancelled.
- **Change prepared:** the workflow now runs `bun test tests/security` and `bun test tests/skills`, preserves main-branch runs while allowing PR supersession, and evaluates an aggregate gate with `if: always()` that requires both TypeScript and Python jobs to finish successfully.
- **Verification limits:** local Bun is unavailable; local GitHub DNS resolution failed. No local tests, typecheck, lint, build, Python suite, browser tests, deployment or branch-protection changes were performed. GitHub Actions results must be fetched for the resulting SHA; workflow configuration alone is not a pass.
- **Progress ledger:** no checklist requirements are newly verified. Current readiness remains NOT VERIFIED.
- **Safety:** no secrets changed, no external contacts or notifications sent, no deployment attempted.

---

## Completion schedule update — 2026-10-26

- Added [the 10–12 week, exit-gated production completion schedule](production-completion-schedule-2026-10-26.md) on `main` at commit `3ab0da01a4e0bd64edd278b53f15dfab016d6d29`.
- This planning/documentation commit does **not** count as product completion progress. No requirements were ticked as newly verified. Progress is counted only when implementation and its tests/evidence satisfy the checklist.
- Commit target: 1–2 percentage points of verified checklist progress where evidence supports it; this is a target, not a quota. One requirement is about 0.89 percentage points of the 112-item baseline.
- Current state remains 12/112 implemented-unverified, 0/112 verified, 100/112 open/not verified. Bun/tests/build/browser checks are not yet run. Readiness remains NOT VERIFIED.
## Current audit override — workflow idempotency context binding (2026-10-26)

- **Reviewed live `main` / exact base:** `e2b3a5263c6438eaef0b0fa6b8e02e3cd6644fc4` (`docs(audit): record bounded memory provider transport`). The live ref and the three-commit diff since the prior audit checkpoint were inspected before this separate workflow boundary.
- **Finding:** `packages/workflows/src/executor.ts` keyed its process-local result cache only by caller-supplied `idempotencyKey`. A replay in the same workspace with a different task, optional user, or input could receive a different run's cached output. Reusing a terminal failed/compensated key also re-entered stale `stepResults`, potentially suppressing work after compensation.
- **Correction:** bound keys to workspace, optional user, task ID and SHA-256 of canonical bounded JSON-compatible input; reject mismatched reuse with HTTP 409 semantics before returning output or executing; reject empty/oversized keys, cyclic/non-JSON inputs, aggregate serialized input over 1 MiB, and terminal failed-key replay. The byte budget is charged incrementally while canonicalizing, before assembling a larger aggregate string. The in-memory executor now declares itself ephemeral and throws a typed 503 if selected in production.
- **Regression coverage authored:** canonical object-key ordering, changed input, cross-user/task key reuse, invalid keys/cyclic input, terminal failed-run replay, and production fail-closed behavior. Tests were not executed.
- **Implementation commit:** [`80b1016b4324360de4c4a7fdd904d3e7ee00edd3`](https://github.com/SH20RAJ/debo/commit/80b1016b4324360de4c4a7fdd904d3e7ee00edd3) contains the source, regression tests, normative workflow spec, checklist, status and audit record. A follow-up on `main` formats the changed TypeScript and records this exact implementation SHA.
- **Verification:** Node `v22.16.0`, Python `3.13.5`; Bun is absent. Local `git ls-remote` still fails because DNS cannot resolve `github.com`. The current main commit has zero GitHub Actions runs, zero combined status entries and zero check runs. Static consistency assertions were run against the prepared source; runtime tests, typecheck, lint, production build, Python tests and browser/deployment smoke tests were not executed.
- **Readiness: NOT VERIFIED.** This hardens the in-memory helper's replay semantics but does not make it durable. The Trigger.dev wrapper's `runStep` cache is also process-local and remains an explicit blocker for durable per-step idempotency. Neon checkpointing, server-owned approvals/atomic consumption, real action executors, model/citation evaluation, and complete multi-store privacy export/purge remain unresolved.

---

## Current audit override — bounded Supermemory provider transport (2026-10-25)

- **Reviewed live `main` / exact base:** `67ef2484618b2eb58b52658d84afabb88c99cd3c`. The current ref and latest test-only diff were inspected before auditing this separate provider boundary.
- **Finding:** `packages/memory/src/supermemory.ts` parsed successful provider responses with unbounded `response.json()`, did not cap search query length at the adapter boundary, accepted result collections larger than the requested limit, and sent provider requests without an abort timeout. A malformed or unexpectedly large upstream response could consume unbounded memory/CPU in the web or worker process.
- **Correction:** read successful JSON bodies incrementally with a strict 2 MiB actual-byte ceiling; use `Content-Length` only for early rejection and retain the streaming byte cap; reject invalid UTF-8/JSON; cancel oversized bodies; attach a 15-second abort signal to all five provider operations; cap search queries at 2,048 JavaScript string characters; and reject result collections exceeding the requested 1–25 result limit. The memory-provider contract now matches the current TypeScript interface and records these transport bounds.
- **Regression coverage authored:** declared oversize, streamed oversize without a trustworthy length, overlong query rejected before network dispatch, oversized result collections, and presence of a bounded request signal.
- **Implementation commit:** [`baf7ec1b79f5ab2fb43c773fb638c6ece05e95b5`](https://github.com/SH20RAJ/debo/commit/baf7ec1b79f5ab2fb43c773fb638c6ece05e95b5) — source, regression tests and contract in one cohesive implementation commit.
- **Verification:** Node `v22.16.0` and Python `3.13.5` are available; Bun is absent. Local `git ls-remote` fails because DNS cannot resolve `github.com`. GitHub combined status and workflow-run queries returned no checks/runs for the implementation SHA. Static source consistency assertions: 8 passed. The Bun regression suite, typecheck, lint, production build, Python tests, integration tests and browser/deployment smoke tests were not executed.
- **Readiness: NOT VERIFIED.** This bounds provider transport and adapter output size; it does not establish Supermemory benchmark performance, source-grounding correctness, cross-workspace isolation under live provider behavior, durable Neon state, durable approvals, model-backed reasoning, or complete multi-store privacy export/purge.
- **Deployment-script reconciliation:** current `scripts/pull-verify-deploy.sh` was re-read. It now requires a clean `main` checkout, permits fast-forward-only synchronization, refuses rebase/reset, runs quality gates before optional deployment, and deploys only when `DEBO_DEPLOY_GATEWAY=1`. This supersedes the historical warning below that described the earlier unsafe script version.

---

## Current audit override — bounded generative UI action request parsing (2026-10-25)

- **Reviewed live `main` / exact base:** `72ff2fed5088525be9faecebc76b86b9bdc65807`. The main ref and latest document-worker diff were rechecked before auditing this separate UI-action boundary.
- **Finding:** `POST /api/agent/ui-actions` called `request.json()` before enforcing any body-size limit. Schema validation therefore happened only after the full request had been buffered and parsed. Memory-search queries also had no explicit length cap, and responses containing private memory results did not explicitly set no-store/nosniff headers.
- **Correction:** stream-read the body with a hard 64 KiB byte cap; use `Content-Length` only for early rejection and retain the streaming cap when the header is absent or inaccurate; reject invalid UTF-8/JSON; cap search queries at 2,048 characters; and set `Cache-Control: no-store` plus `X-Content-Type-Options: nosniff` on success and error responses. Sensitive/unimplemented actions remain unavailable and memory-provider failures remain HTTP 503.
- **Regression coverage authored:** oversized declared body, oversized streamed body without a declared length, overlong query, and no-store/nosniff response headers.
- **Implementation commit:** [`09ab7329ebad50460ef68f4ec87f542d81d152a2`](https://github.com/SH20RAJ/debo/commit/09ab7329ebad50460ef68f4ec87f542d81d152a2) — direct-to-main code/spec/contract change (4 files).
- **Verification:** environment rechecked: Node `v22.16.0`, Python `3.13.5`; Bun is unavailable and local `git ls-remote` cannot resolve `github.com`. GitHub Actions returned no workflow run for the implementation SHA and the combined status endpoint returned no checks. The new tests, typecheck, lint, build, and browser smoke tests were not executed. Source diff review is not runtime verification.
- **Readiness: NOT VERIFIED.** This bounds one private UI-action route; it does not complete durable approvals, atomic one-time approval consumption, idempotent action execution, Neon-backed checkpointing, model/citation evaluation, or complete multi-store privacy export/purge.

---

## Current audit override — document-worker auth and false-success hardening (2026-10-25)

- Reviewed live main / exact base: 1591c8e9b2877305314b1db6c07788b894b57687. Re-read AGENTS.md, architecture documents, ADR-0001 through ADR-0019, normative specs/contracts, roadmap, PROJECT_STATUS.md, and the current production audit before changing this subsystem.
- Finding: apps/document-worker/app/main.py used the public hardcoded fallback secret "debo-internal-worker-secret-production", compared credentials with ordinary string equality, and reported healthy/readiness even when auth configuration was missing. /process-document synthesized a sample PDF when content was absent; /jobs/parse parsed fixed sample bytes and returned invented R2 artifact URLs without downloading the requested source or persisting outputs; /process-file read the entire upload before the parser enforced its 50 MiB limit.
- Correction: removed the default secret; require an explicitly configured secret of at least 32 UTF-8 bytes; use constant-time comparison; fail closed with HTTP 503 for missing/weak auth configuration; separate liveness /health from auth-aware /ready and use readiness in the container health check. Missing content and malformed base64 are rejected, inline payloads are bounded, and multipart uploads are capped before application-memory reads. /jobs/parse now returns a typed 503 until the real SSRF-resistant R2 download and durable artifact-persistence pipeline exists; it no longer fabricates successful results.
- Regression coverage authored: readiness/missing/weak-secret behavior, invalid credentials, absent content, malformed base64, bounded upload reads, and fail-closed job parsing without artifact URLs.
- Verification: environment rechecked: Node v22.16.0, Python 3.13.5, pytest 9.0.2, FastAPI 0.128.2, Pydantic 2.13.5; Bun is absent and local GitHub DNS resolution fails. The new tests have not been executed against a repository checkout; typecheck/lint/build and deployment smoke tests were not run. Recheck CI on the resulting commit; no CI success is assumed.
- Implementation commit: [dd3d7d90257b06dc21930eb9e8d7f0f315ab932d](https://github.com/SH20RAJ/debo/commit/dd3d7d90257b06dc21930eb9e8d7f0f315ab932d).
- Readiness: NOT VERIFIED. The default-credential and fake-success paths are removed in source, but the real R2 parsing pipeline, SSRF-safe networking, artifact persistence, full test/build gates, and end-to-end worker deployment remain unverified.

---

## Checkpoint identity binding and production fail-closed guard — 2026-10-25

### Reviewed base and finding

- Rechecked live `main` at `c9a419fe69982da5166fbcd0b65c0131300f173e` and inspected the current main diff before editing.
- **Implementation commit:** [`e7a45ac57c56dbaf5f99e6e0daa704050cb6e5d8`](https://github.com/SH20RAJ/debo/commit/e7a45ac57c56dbaf5f99e6e0daa704050cb6e5d8) — the seven-file hardening change was pushed directly to `main`.
- `packages/agent/src/checkpointer.ts` stored histories by thread ID and checked only workspace ownership. A reused thread ID within the same workspace was not bound to the requesting user, even though the serialized state contains private queries and messages.
- `packages/agent/src/graph.ts` silently defaulted to the process-local `MemoryCheckpointer`. The web chat route supplied no durable adapter, and the compiled `StateGraph` did not receive a native LangGraph persistent saver. The architecture target's PostgreSQL persistence claim therefore exceeded the current implementation.

### Changes in this round

- Bind checkpoint records and lookups to `workspaceId`, `userId`, and `threadId`, validate serialized-state identity against record metadata, and reject same-workspace cross-user reuse.
- Mark `MemoryCheckpointer` as ephemeral and add a production graph-construction guard that returns a typed 503 when no durable adapter is supplied.
- Add focused regression coverage for production fallback rejection, cross-user read/history/write denial, cross-workspace denial, and defensive copies.
- Update the agent-state contract, architecture caveat, `PROJECT_STATUS.md`, and this report. The production guard is intentionally fail-closed; it does not claim to implement durable persistence.

### Verification and limits

- Node `v22.16.0`, Python `3.13.5`; Bun is absent. Local GitHub DNS resolution fails.
- The reviewed base and implementation commit both reported zero combined status checks and zero workflow runs. The new tests, typecheck, lint, build, Python tests, database integration tests, and browser/deployment smoke tests were not executed. Static source assertions are not runtime test evidence.
- No dependency or lockfile change was made because a real LangGraph/Postgres saver integration cannot be safely dependency-locked or validated in this environment.

**Production readiness: NOT VERIFIED.** The production chat path now returns 503 until a durable adapter is supplied. Implementing and proving the actual Neon-backed LangGraph saver remains a release blocker, along with durable approvals/action execution, model-backed reasoning/citation evaluation, and complete multi-store privacy export/purge.

---

## Bounded journal export hardening — 2026-10-25

### Reviewed base and finding

- Reviewed live `main` at `a1c29bbe7da4fabb821dda154f29597ba4bd3b0b`, including the latest OAuth revocation commit diff, repository tree, and current CI/status endpoints.
- The existing journal-only export collected an unbounded number and size of entries in memory and used offset pagination sorted only by `created_at`. Concurrent inserts could shift pages, while the export helper trusted the repository's workspace filter instead of independently validating every returned row.
- The full workspace export and multi-store purge are still incomplete. This round deliberately does not relabel either as implemented or verified.

### Changes in this round

- Added deterministic `(created_at DESC, id DESC)` keyset pagination to the canonical journal repository and the in-memory development adapter.
- Bound export traversal to the start timestamp, independently reject cross-workspace rows and non-monotonic/repeated pages, and cap synchronous output at 10,000 entries / 15 MiB of serialized entry data.
- Return HTTP 413 with `complete: false` and no downloaded partial file when a limit is exceeded. Export metadata states the journal-only scope and best-effort consistency limitations.
- Added regression cases for pagination, concurrent inserts after the cutoff, tenant mismatch, entry/byte caps, malformed cursors, and truthful metadata. Updated the privacy status matrix, HTTP contract, normative privacy-spec implementation note, and `PROJECT_STATUS.md`.

### Verification and limits

- Node `v22.16.0`, Python `3.13.5`; Bun is absent. Local GitHub DNS resolution still fails.
- GitHub Actions and combined commit-status endpoints reported zero runs/checks for the reviewed base. Eight source-level consistency assertions passed against staged file contents; these are static assertions, not runtime tests. The new tests are authored but not executed; typecheck, lint, build, Python tests, database integration tests, and browser/deployment smoke tests remain unexecuted.
- The status entry and implementation are part of the same commit; the exact implementation SHA is recorded by the resulting `main` ref and GitHub commit metadata after publication.

**Production readiness: NOT VERIFIED.** Full archive export, transactional export snapshots, cross-store erasure, durable approval execution, tenant-bound persistent checkpointing, and model-backed reasoning/citation evaluation remain open.

---

## OAuth token revocation client binding — 2026-10-25

### Reviewed base and finding

- Reviewed live `main` at `179f0ff54e1761605ce200a2f6a82bd4752883c1`; this follows the OAuth bearer-token route-scope enforcement commit. The base and latest history were rechecked before preparing this change.
- `apps/web/src/app/api/auth/oauth2/revoke/route.ts` obtained an OAuth client service but did not authenticate the requesting client. It accepted a token alone and called `OAuthTokenService.revokeToken(rawToken)`, whose database predicate was not constrained by `client_id`. This bypassed the confidential-client authentication requirement and permitted a known token from another client to be revoked.

### Changes in this round

- Require registered client authentication before revocation: confidential clients must prove their secret; public clients identify using `client_id` only.
- Reject mixed Basic/body client-auth methods, duplicate form parameters, malformed body shapes, unsupported content types, and oversized bodies.
- Return safe 401 for invalid client credentials, 503 for service failures, and RFC 7009-compatible non-disclosing HTTP 200 for unknown or foreign-client token values.
- Restrict the token-service update predicate to the canonical authenticated client ID, token hash, and unrevoked state. Only known access/refresh token prefixes enter the update path.
- Add regression coverage for the client-bound predicate, invalid token type, and missing client authentication. Align ADR-0019, OAuth architecture, security spec, HTTP contract, project status, and production checklist.

### Verification and limits

- Environment recheck: Node `v22.16.0`, Python `3.13.5`, Bun unavailable; local GitHub DNS resolution still fails.
- The reviewed base reported zero GitHub Actions runs and zero combined status checks. The new regression tests are authored but **not executed**; typecheck, lint, build, Python tests, and browser/deployment smoke tests were not run.
- The resulting implementation is committed directly to `main`; its exact SHA is available from the live commit metadata after this report is committed. No CI or deployment success is implied.

**Production readiness: NOT VERIFIED.**

---

# OAuth bearer-token route-scope audit — 2026-10-25

## Reviewed base and finding

- **Reviewed live `main` / implementation parent:** `0949829d5e5dd3d81d58aee23774c1c49b5cedb8`.
- The shared web auth middleware verified OAuth token validity and optionally checked a scope only when a route explicitly supplied `requiredScope`. Existing routes commonly called `resolveTenantContext(request)` with no scope, which allowed a low-scope OAuth token to authenticate to unrelated APIs (workspace management, privacy endpoints, OAuth client management, and agent UI actions).
- This was a scope/authorization boundary failure, not a cryptographic token-forgery issue.

## Changes in this round

- Added a centralized path + method allowlist for OAuth access tokens.
- Retrieval-only Ask Debo and journal reads require `memory:read`; journal mutations require `memory:write`. Unknown routes/methods fail closed for OAuth tokens.
- Any explicit route-level scope requirement is additive. The OAuth-specific policy does not change first-party API-key or session-cookie behavior.
- Added regression tests for allowed route mappings, read/write separation, unknown-route denial, and additive scope checks.
- Updated ADR-0019, the normative security spec, HTTP API contract, and project status.

## Verification

- Regression tests are authored but **not executed**: Bun is unavailable. Typecheck, lint, build, and browser smoke tests remain unexecuted.
- GitHub Actions/status for the reviewed base: zero reported workflow runs / zero combined status checks. The resulting commit must be checked independently; zero checks is not a pass.
- **Production readiness: NOT VERIFIED.** The wider authentication and tenant audit remains open, alongside durable approvals/action execution, durable tenant-bound checkpoints, model-backed reasoning/citation evaluations, and complete multi-store privacy export/purge.

---

# OAuth 2.0/OIDC token lifecycle audit — 2026-10-25

## Reviewed base and findings

- **Reviewed live `main` base:** `3c064e7da0b4208ee8522d7dd672c3449ba670ce`.
- **OAuth implementation commit:** `077cdd31509b66e9c869467c7294e2273473632f`. This follow-up adds cached signing-key-pair validation to avoid repeated RSA work on every token request.
- The OAuth schema existed in TypeScript but was absent from `packages/db/drizzle/meta/_journal.json` and the tracked SQL migration history, so a clean migration-only deployment would not create the OAuth tables.
- Raw authorization codes, access tokens and refresh tokens were persisted beside their hashes, contrary to ADR-0019. Authorization-code consumption and refresh rotation were read-then-unconditional-update operations, allowing concurrent replay races. Refresh validation did not enforce a distinct refresh expiry. Authorization/consent routes did not verify requested scopes against the registered client's allowed-scope list. OAuth access-token verification could accept a missing workspace-membership row.
- OIDC ID tokens were signed with a server HMAC secret while the JWKS endpoint described an unusable symmetric key without verification material. Issuer metadata was derived from forwarded host/protocol headers. These behaviors prevented safe, interoperable OIDC validation.

## Changes in this round

- Added `0001_oauth_provider_security.sql` plus Drizzle journal/snapshot entries. The migration creates the OAuth tables, adds missing user profile columns, backfills legacy code/token hashes where plaintext columns exist, invalidates legacy codes without S256 binding, adds an independent refresh expiry, and drops plaintext code/access/refresh columns.
- Authorization codes are now hash-only, require S256 PKCE, preserve the OIDC nonce, and are consumed with a conditional `UPDATE ... WHERE used_at IS NULL AND expires_at > now RETURNING` operation.
- Access/refresh tokens are hash-only; refresh rotation is atomic and refresh tokens expire independently after 30 days. Token validation fails closed if canonical workspace membership is absent or has an unknown role.
- Authorization and consent submission reject unsupported, duplicate or non-allowlisted scopes. Redirect registration disallows credentials/fragments and permits plain HTTP only for loopback.
- OIDC uses RS256 and a matching public-only JWKS. The issuer is a canonical HTTPS origin and never comes from forwarded request headers. Token exchange validates the private/public key pair before consuming an authorization code; absent/mismatched signing configuration fails closed.
- Added focused regression tests for concurrency/replay, refresh expiry, hash-only storage, membership revocation, nonce propagation, RS256 verification and issuer spoofing.

## Verification and remaining blockers

- Source-level checks only; no runtime tests, typecheck, lint, build, migration execution, or browser smoke test is claimed. Bun is absent in the runner. Check GitHub Actions for the resulting commit; zero runs/checks is not successful verification.
- Configure `OAUTH_SIGNING_PRIVATE_KEY_PEM`, matching public-only `OAUTH_SIGNING_PUBLIC_JWK`, and canonical `OAUTH_ISSUER_URL` as appropriate before enabling the provider in production.
- **Production readiness: NOT VERIFIED.** Migration execution against the target Neon database, actual signing-key provisioning/rotation, end-to-end auth/tenant audit, durable approval issuance/atomic consumption/idempotent executors, durable tenant-bound checkpoints, and complete multi-store privacy export/purge remain open.

---

# MCP canonical identity audit — 2026-10-25

## Finding and correction

- **Reviewed base/main:** `755f81a7010a5da74e3dbef8af5c229198d6ae16`.
- **Finding:** the production MCP entrypoint configured the resolver with an HMAC secret only. `verifySignedToken` authenticated the envelope but the resolver treated its workspace, user and role claims as sufficient identity. Current membership was not rechecked, so a signed token could continue to carry stale role/membership state until expiry. The static API-key fixture, hash lookup and custom resolver paths likewise had no mandatory canonical identity step.
- **Correction:** the resolver now re-resolves signed and non-database credential identities against current canonical workspace membership, returns the database-owned role rather than the token's role, and fails closed if canonical lookup is absent, mismatched or unavailable. The production MCP entrypoint requires `DATABASE_URL`, passes a Drizzle database to the resolver and declares `@debo/db` as a direct dependency.
- **Token hardening:** exact five-field payload; bounded non-empty workspace/user IDs; valid role; finite integer timestamps; strict base64url/signature shape; 8 KiB token ceiling; minimum 32 UTF-8-byte secret; no more than 15 minutes between issue and expiry.
- **Regression coverage authored:** no canonical lookup, no current membership, signed-role escalation, expired tokens, future issue times, excessive lifetime, invalid role/extra claims and weak secret/lifetime issuance. MCP server tests now model canonical membership lookup rather than treating signed claims as identity.
- **Files changed:** `packages/auth/src/resolver.ts`, `packages/auth/src/tokens.ts`, `packages/auth/tests/auth.test.ts`, `packages/auth/tests/token-expiry.test.ts`, `apps/mcp/src/index.ts`, `apps/mcp/package.json`, `apps/mcp/tests/mcp.test.ts`, `bun.lock`, `docs/specs/security-spec.md`, `docs/security/threat-model.md`, `docs/operations/production-completion-checklist.md`, and `PROJECT_STATUS.md`.
- **Verification:** source-level review only. Node `v22.16.0` and Python `3.13.5` are available; Bun is absent and local GitHub DNS fails. The reviewed base had 0 Actions runs and 0 combined status checks. Unit tests, typecheck, lint, build, Python tests, browser and deployment smoke tests were not executed.
- **Readiness: NOT VERIFIED.** The change does not implement durable approval issuance/atomic consumption, real idempotent action executors, durable tenant-bound Neon checkpoints, model-backed reasoning/citation evaluations, or complete multi-store privacy export/purge.

---

## Approval-token envelope hardening — 2026-10-25

- Reviewed live `main` at `b149db9c440cad9b833ea8d6687a2a456ff423b4`; compared the seven commits since `99893672bbe469e6c8489127203955c68653e242` and confirmed the current main head before writing.
- Audited the standalone `packages/agent/src/safety/approval.ts` utility. It was not wired into the current action executor (which correctly blocks non-read actions), but its verifier did not require all expected bindings, accepted optional parameter verification, sorted only top-level parameter keys, and did not fully validate token payload structure/lifetime. Its payload builder also generated an approval-shaped ID without proving a canonical row existed.
- Changed the payload builder to require an existing `app_*` record ID; deep-canonicalized and validated JSON parameters; enforced a 32-byte signing secret, complete user/workspace/record/tool/risk/parameter binding, exact payload shape and a 15-minute lifetime cap; and added focused adversarial tests. Updated the harness fixture to supply an explicit test record ID.
- Clarified in architecture/security documentation that a signed envelope alone does not prove persistence, authorize side effects or consume an approval. Sensitive writes remain disabled until the durable approval service and real executor path exist.
- Verification status: tests are authored but not run because Bun is unavailable. Node `v22.16.0`, Python `3.13.5`; GitHub DNS lookup fails from the local environment. The base SHA has zero Actions runs and zero reported status checks. No typecheck, lint, build, Python suite or browser/deployment smoke tests were executed.
- **Readiness remains NOT VERIFIED.** The approval ledger, atomic one-time consumption, idempotent action executors, transactional audit, durable Neon checkpoints, model-backed reasoning/citation evaluations and full privacy lifecycle remain release blockers.

---

## Comprehensive production gap inventory and safe boundary hardening — 2026-10-25

- Reviewed live main at [071d81550ef1afed8619e957611fc7dcec8aa185](https://github.com/SH20RAJ/debo/commit/071d81550ef1afed8619e957611fc7dcec8aa185). The [production completion checklist](./production-completion-checklist.md) is the durable cross-run gap ledger.
- Supermemory previously accepted malformed JSON as empty objects/lists, generated successful-looking IDs for missing provider IDs, invented high default confidence/scores, trusted loose metadata/timestamps, returned a fabricated profile on outage, exposed provider error bodies, and accepted arbitrary URLs as bearer-token destinations.
- The adapter now validates request bounds, URL origin, response shape, canonical IDs/content, memory types, score/confidence ranges, timestamps and profile entries. Invalid payloads fail closed, provider body text is not echoed and unknown confidence/score is conservatively represented.
- scripts/pull-verify-deploy.sh now refuses non-main and dirty checkouts, refuses divergent/local-only histories, synchronizes only fast-forward, runs broad quality gates and skips deployment unless DEBO_DEPLOY_GATEWAY=1 is explicitly set.
- Public static gateway docs no longer claim live health, zero hallucinations or exact-zero tenant leakage under fuzzing. Regression tests were added for provider errors and unsupported public claims.
- Environment: Node v22.16.0, Python 3.13.5; Bun unavailable; local GitHub DNS resolution fails. The reviewed base had no reported combined status checks. No tests/typecheck/lint/build/Python/browser/deployment smoke tests were executed locally. Added tests are authored but unexecuted.
- **Readiness remains NOT VERIFIED.** Durable approvals/actions, transactional Neon checkpointing, model-backed reasoning/citation evals, full multi-store privacy lifecycle, end-to-end auth/tenant tests, CI and actual deployment evidence remain open.

---

# Production Build & Security Audit — 2026-10-25

## Current audit override — synthetic approval and fake executor regression

- Audited live `main` at [`9cc742f3572c7702b5619998e4d3c3fed487b51c`](https://github.com/SH20RAJ/debo/commit/9cc742f3572c7702b5619998e4d3c3fed487b51c) before editing.
- Found that the current code still minted approval-shaped IDs in `packages/agent/src/nodes/reason.ts` and `packages/agent/src/specialists/action-executor.ts` without a durable server-owned approval row, then stored the in-memory object as an interrupted approval. Separately, `DeboSupervisorGraph` registered `delete_resource: async () => ({ deleted: true })` as a default handler. That handler is not a real deletion executor and could return synthetic success if its configured risk tier were downgraded to read.
- Removed random/fabricated pending approval creation and the default delete handler. Sensitive agent intents now disclose that execution is unavailable and explicitly say no action ran. `ActionExecutor` continues to block every non-read risk tier and no longer returns `PendingApproval`. `DeboSupervisorGraph` only receives explicitly registered server handlers and does not turn synthetic objects into graph interrupts. Plan/graph comments now match the implemented fail-closed behavior.
- Added/updated regression tests to cover destructive and external-write intent handling, no synthetic approval state, disabled resume, and absence of a default delete handler. No handler side effect is invoked for blocked actions.
- Verification evidence: source-level patch assertions were run while preparing the commit; the Bun suite, typecheck, lint, production build, Python suite, and browser/deployment smoke tests were **not run** because Bun is absent and local GitHub DNS resolution fails. The base commit reports 0 workflow runs and 0 status checks. The new tests are authored but unexecuted.
- Exact reviewed base: `9cc742f3572c7702b5619998e4d3c3fed487b51c`. The implementation and this report entry are committed together on `main`; the exact implementation SHA is available in the resulting GitHub commit metadata.
- **Readiness remains NOT VERIFIED.** Durable approval issuance, cryptographic binding to canonical user/workspace/tool/risk/parameters, atomic one-time consumption, idempotent real action executors, durable tenant-bound Neon checkpointing, model-backed reasoning/citation evaluations, and complete multi-store privacy export/purge remain release blockers.

---


## Scope and limits

This is a code-audit pass, not proof the entire application is complete or builds. It inspected governance docs, the monorepo/workspace inventory, authentication, privacy/journal API routes, the chat path and LangGraph nodes, memory provider behavior, gateway service dispatch, and build/test scripts.

## ActionExecutor fail-closed follow-up — 2026-10-25

- Rechecked live `main` at `9a6a3f54623ba7056655cef276674fa07ca01be0` before implementation.
- The existing `packages/agent/src/specialists/action-executor.ts` returned synthetic `SUCCESS` for unregistered tools, trusted caller-controlled `riskTier`, and accepted signed-token verification without a server-owned durable pending-approval record or atomic one-time consumption. The supervisor also rendered unconditional success text and had a token-only resume path.
- The focused fix requires an explicitly registered handler, server-owned risk metadata and a host-provided canonical authorization callback; inherited object properties are not treated as tools. Only read-only handlers may execute. Write-capable, high-risk and destructive tiers fail closed until idempotent real executors, durable audit, canonical approval issuance and atomic one-time consumption exist. Supervisor approval resumption is explicitly disabled, and result text now reports failure truthfully.
- Added `packages/agent/tests/action-executor.test.ts` for missing handlers, inherited property names, caller risk downgrade, token-shaped input, write blocking, authorization, malformed parameters, exception redaction, and truthful supervisor status.
- Environment recheck: Node `v22.16.0`, Python `3.13.5`, Bun absent; local GitHub DNS resolution fails. The reviewed base SHA had zero workflow runs and zero status checks. Tests/typecheck/lint/build/Python/browser/deployment gates were not executed.
- **Readiness remains NOT VERIFIED.** Source inspection and regression test authoring are not execution evidence.

## Live branch reconciliation audit — 2026-10-25

- Compared all 18 live refs against `main` at `45ff210370d23659372cbd6927ce6d7c0e424201`; full branch heads, ahead/behind counts, and adoption decisions are recorded in [branch-reconciliation-audit-2026-10-25.md](branch-reconciliation-audit-2026-10-25.md).
- High-priority branch ideas to port selectively: no-fake-success action execution and caller-risk downgrade prevention; stronger approval secret/hash/user/workspace/pending-ID/tool/risk/parameter binding; strict Supermemory malformed-response/failure behavior; removal of unsupported gateway readiness claims.
- Do not merge whole branches: the action/approval/memory/public-copy candidates are divergent; the checkpointer and privacy safeguards are already represented on main; frontend, old production-readiness, dependency, and legacy upload branches are stale or target paths absent from main.
- Reviewed current-main `scripts/pull-verify-deploy.sh`. It rebases whatever checkout it runs in onto `origin/main` when the SHAs differ, without validating branch, clean worktree, or local-only commits. It then deploys the gateway only and prints generic deployment success. Harden it before use; this script was not executed.
- GitHub reports zero runs and zero commit status checks for main `45ff210370d23659372cbd6927ce6d7c0e424201`. Bun is absent and GitHub DNS resolution fails, so runtime tests/build gates and deploy smoke tests were not run. **Readiness remains NOT VERIFIED.**


## Production entrypoint and legacy demo handler audit — 2026-10-25

- Rechecked live `main` at `99893672bbe469e6c8489127203955c68653e242` before the change. `apps/web/src/index.ts` creates a Next.js server and delegates requests to `app.getRequestHandler()`; it does not import the standalone legacy handler. `apps/web/package.json` declares that file as `main`, starts it with `bun run src/index.ts`, and builds the app with `next build --webpack`.
- The canonical `apps/web/src/app/api/chat/route.ts` calls `resolveTenantContext(request)` and passes the resulting `tenantCtx.workspaceId` and `tenantCtx.userId` into the graph. The separate `apps/web/src/app.ts` accepted query-controlled workspace/user IDs with defaults `ws_default` / `usr_primary`; `apps/web/src/api/chat.ts` accepted `X-Debo-Workspace` and `X-Debo-User` as identity. These were a dormant alternate implementation, not wired into the inspected production entrypoint.
- Removed that alternate handler, its caller-controlled identity chat handler, and the legacy renderers that were only reachable through it. Replaced `apps/web/tests/web.test.ts` with `apps/web/tests/production-entrypoint.test.ts` to guard the canonical startup path, authenticated chat identity, and repository-owned build/deployment wiring.
- External Vercel project settings are not stored in the repository and were not independently inspected. No claim is made about external project-level deployment settings.
- The inspected base had zero GitHub Actions workflow runs and zero commit status checks. Bun is not installed and `git ls-remote https://github.com/SH20RAJ/debo.git HEAD` fails because DNS cannot resolve `github.com`. No runtime tests, typecheck, lint, build, Python tests, or deployment smoke tests were run. No workflow dispatch was attempted.

**Readiness remains NOT VERIFIED.** This removes the known alternate caller-controlled identity path; it does not make the production build or live deployment verified.

## OpenUI, assistant personalization and dashboard UX — 2026-10-25

- Audited `main` at `c4759e76036982a19e74780f77d59c1261c86714` and committed the cohesive implementation as [`f116ed5409ec32e90acc934e5a7d4ffb2e9a88de`](https://github.com/SH20RAJ/debo/commit/f116ed5409ec32e90acc934e5a7d4ffb2e9a88de).
- Confirmed `apps/web/package.json`, `packages/ui/package.json`, and `bun.lock` contain no official `@openuidev/*` dependency and no CopilotKit dependency. Ask Debo uses `OpenUiRenderer` from `@debo/ui`, backed by Debo-owned parser code. It is not safe or accurate to describe that code as the official OpenUI Lang runtime or CopilotKit Open Intelligent UI.
- Corrected `docs/research/openui.md` to record the actual repository state and changed the custom renderer to be disabled by default; it only enables when `NEXT_PUBLIC_ENABLE_OPENUI_GENERATIVE_UI=true`. ADR-0018 remains proposed, with dependency/Poc acceptance gates unresolved.
- Added typed assistant preferences for warm/direct/professional/casual/reflective tones, concise/balanced/detailed source excerpt counts, and paragraph/bullet formatting. Settings are browser-local today. The preferences reach the current LangGraph route and change deterministic source-excerpt framing/formatting only; they do not change risk classification, authorization, or citation verification.
- Redesigned the workspace overview with an evidence-first hero, editable suggested prompts, clear journal/library/timeline actions, and personalization entry points. Removed fabricated recent activity and hardcoded operational-health claims.
- Added preference and agent behavior regression tests. 13 source assertions passed; Bun tests, typecheck, lint, build, Python tests, and smoke tests were not run. Environment: Node v22.16.0, Python 3.13.5, TypeScript 5.8.3 globally available; Bun absent and GitHub DNS resolution failed.
- Limitation: these settings are not account-synced and the current agent is not model-backed. Preferences control framing and the number/format of exact retrieved excerpts, not fully adaptive prose generation. Official OpenUI/CopilotKit use requires a validated feature-flagged POC before dependency adoption.


## Follow-up privacy lifecycle audit — 2026-10-25

- Rechecked `main` at `dc60edaa8e2648b90171146ea0fcdbad2dc14ea8` before changing the privacy lifecycle. Implementation commit: [`b1934f830fb96e8968ff4c2147c69e0541a42be4`](https://github.com/SH20RAJ/debo/commit/b1934f830fb96e8968ff4c2147c69e0541a42be4).
- **Export truncation:** `JournalRepository.listEntries()` defaults to 50 rows. The export route previously called it once without options, silently omitting later journal entries. It now paginates through the repository and the in-memory development repository honors the same limit/offset contract. Duplicate IDs across pages fail the export rather than silently returning duplicate records.
- **Incomplete export scope:** the endpoint currently exports journal entries only. The payload now states `exportScope.completeness: "partial"` and enumerates excluded R2 source files, non-journal PostgreSQL/audit/workflow data, Supermemory index records, and connected-provider data. Responses use `Cache-Control: no-store`. This is not the full portability capability required by `docs/specs/privacy-spec.md`.
- **Partial purge hazard:** the old endpoint deleted journal rows one by one and then returned success, without purging copies from R2, Supermemory, other PostgreSQL tables, or connected providers. It now authenticates the workspace owner and returns HTTP 501 with `PRIVACY_PURGE_UNAVAILABLE` and no deletion side effects. The UI disables the control and describes the blocker.
- Added regression coverage for 237 entries over multiple pages, explicit partial export metadata, a non-success purge response, endpoint wiring, and in-memory pagination. Seven patch-level source assertions passed. The Bun suite, typecheck, lint, build, and deployment smoke tests were not run. At inspection, the new code commit had zero GitHub status checks and zero check runs.
- **Readiness remains NOT VERIFIED.** A complete export and transactional multi-store purge are still release blockers.

## Latest main update — approval, UI action, and checkpoint hardening

- Audited the live `main` ref at `73d73da1af6806355cde03df8814f1e4e71689a7`.
- Implementation commit: `b1e69366c85c0bcda95b3998227f07da7b517ce1` — [fix(security): fail closed agent approvals and isolate checkpoint state](https://github.com/SH20RAJ/debo/commit/b1e69366c85c0bcda95b3998227f07da7b517ce1).
- `resumeWithApproval()` now refuses to resume without a server-owned, cryptographically verified pending approval record and a real registered executor; it no longer clears a pending request or synthesizes an “executed successfully” message.
- The UI action route uses an explicit server-side allowlist. Only memory search is currently enabled. Sensitive actions ignore caller-provided token shapes and fail closed; citation inspection and generic acknowledgement actions return HTTP 501 rather than fake success. Memory search provider errors return HTTP 503.
- The in-memory checkpointer now rejects cross-workspace writes, validates every history entry, and returns defensive copies. Durable Neon PostgreSQL checkpointing and user-level access binding remain unimplemented.
- Added `apps/web/tests/ui-action-policy.test.ts`; updated `packages/agent/tests/agent.test.ts` for failed approval resumption, cross-workspace writes/reads, and checkpoint copy isolation; updated `docs/specs/security-spec.md`.
- Static source assertions passed (9 checks). **No regression tests, typecheck, lint, build, Python tests, or smoke tests were executed.** Node.js v22.16.0 and Python 3.13.5 are available, but Bun is not installed. Local Git operations still fail because DNS cannot resolve `github.com`.
- GitHub Actions reported no workflow runs for the base or implementation commit, and the combined status endpoint returned no checks. No CI pass is claimed.

The change is a safety improvement, not production verification. Approval issuance and atomic consumption, actual sensitive-action executors/idempotency, durable checkpointing, model-backed reasoning, and full multi-store privacy export/purge remain blockers.

## Fixes pushed to `main`

### Authentication and tenant scope

- Journal CRUD uses `resolveTenantContext()`; caller-provided user/workspace IDs are no longer treated as identity.
- The web auth resolver no longer grants an owner from a token prefix or cookie presence.
- Better Auth no longer uses a static secret. Production requires a 32+ character secret and an explicit HTTPS `BETTER_AUTH_URL`.
- Internal signed tokens have a 15-minute default expiry and the verifier rejects missing/expired expiries.
- MCP server startup fails without `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET` of at least 32 characters.
- Privacy export requires the workspace owner; privacy route errors use safe HTTP error handling.

### Memory durability and API behavior

- Memory provider outages now surface instead of claiming that a volatile fallback write succeeded. Production refuses to select the in-memory provider when `SUPERMEMORY_API_KEY` is missing.
- The web app and TypeScript worker now use `createDefaultMemoryService()`, so the same production provider check applies at startup.
- A production journal repository refuses to use the in-memory journal store when `DATABASE_URL` is missing.
- The chat route validates its incoming message array and query length, resolves auth from the server, invokes Debo's LangGraph retrieval/validation pipeline, and streams only citations marked verified.

### Gateway and deployment truthfulness

- Removed the legacy gateway's seeded API-key records, private journal fixture, pretend login/signup form, in-memory journal endpoints, fake “task completed” response and fake document-worker result.
- The gateway only serves public landing/docs pages and proxies `web.debo.life`, `mcp.debo.life`, `worker.debo.life` and `docworker.debo.life` to configured trusted HTTPS origins.
- Missing or invalid upstream origins return HTTP 503. An unreachable configured origin returns 502. This is intentionally fail-closed and will make a service unavailable until the actual deployment origin is supplied.
- Added regression tests for no-origin behavior, rejecting unsafe origins, public landing/docs routing and unknown host handling.
- Root `test:python` no longer references a developer-specific virtualenv path.
- Added test scripts for the agent, web app, MCP server and workflow worker so Turborepo discovers their existing unit-test directories. Root formatting checks now include `tests/**/*.ts`.

## Required deployment configuration

Configure these Worker environment variables only after confirming the actual origins:

- `DEBO_WEB_APP_ORIGIN`: trusted HTTPS origin of the actual Vercel/Next.js deployment.
- `DEBO_MCP_SERVER_ORIGIN`: trusted HTTPS origin of the actual Bun MCP deployment.
- `DEBO_WORKER_ORIGIN`: trusted HTTPS origin of the actual TypeScript workflow worker.
- `DEBO_DOCUMENT_WORKER_ORIGIN`: trusted HTTPS origin of the actual Python document worker.

All must be origin-only HTTPS URLs, outside `*.debo.life`, and not loop back through the gateway.

The service deployments also need their own production config, including `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ characters), `BETTER_AUTH_URL` (HTTPS), `SUPERMEMORY_API_KEY`, and `DEBO_MCP_AUTH_SECRET` or `DEBO_INTERNAL_AUTH_SECRET` (32+ characters) where applicable. Never commit these values. The correct origin URLs were not discoverable from the repo; they were deliberately not guessed.

## Important remaining product gaps

- The chat path invokes deterministic retrieval/validation nodes. The current agent source does not yet provide a real model-backed reasoning node. Product/UI copy must not imply model reasoning or true token-by-token generation until that is implemented and evaluated.
- The default `DeboAgentGraph` checkpointer is an in-memory implementation. Production conversation/approval state needs a durable, tenant-bound checkpointer.
- Privacy export currently includes only journal records; it does not yet export raw files, all relational metadata, and memory facts as specified in `docs/privacy/README.md`.
- Privacy purge currently deletes journal entries only; it is not a complete workspace/account erasure workflow across R2, PostgreSQL, Supermemory and connected providers.
- Some routes and connectors may still contain mock or degraded implementations; the full subsystem-by-subsystem audit is not complete.
- `PROJECT_STATUS.md` contains previous test-count claims, but no fresh CI run/build verification was available for the current head during this pass.

## Verification status

- Static/source assertions completed for gateway mock removal, trusted upstream names and fail-closed routing, auth fallback removal, memory durability changes, and the new test coverage.
- **Build/typecheck/tests/lint have not been run by this pass.** GitHub Actions has not exposed a run for the most recent commits. The workflow is configured to run those gates; inspect its actual result before claiming success.
- Cloudflare/Vercel/VPS deployment, origin configuration, real sign-in/session handling, provider persistence, and end-to-end user journeys remain unverified.

## Next audit sequence

1. Configure verified service origins, then run gateway integration checks against a staging deployment.
2. Run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, `bun run lint`, `bun run build`, and `bun run test:python`; fix each failing gate and commit results.
3. Add a real model-backed LangGraph node and durable checkpointer, with source/citation evaluations and failure behavior.
4. Finish service-by-service auth, tenant isolation, request validation, rate limiting, and safe-error audit.
5. Complete privacy export/purge workflows and confirm storage/memory-provider deletion.
6. Smoke-test sign-in/signup, journal CRUD, memory indexing, Ask Debo, workspace switching, MCP auth and all deployment origins.
