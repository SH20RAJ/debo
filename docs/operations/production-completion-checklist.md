## Latest audit run — migration sequencing and Better Auth session verification (2026-11-05, round 71)

- Audited starting main SHA: `ed3264fb3597057c33a386bef43e1a4a03a28f0a` (parent `cd361207161ee4d55988af615a8f6e54ca0fa286`); 65 commits ahead/0 behind implementation baseline, 55 changed paths. Reviewed the ten newest commit diffs. The audited tip itself is documentation-only.
- **P0 migration:** journal idx 5 applies 0005, which adds `oauth_tokens.consent_id`, its FK/index, and the unique consent tuple index. 0006 repeats those DDL operations unconditionally; sequential fresh migration stops on the duplicate column. The 0005 snapshot is absent and 0006 snapshot prevId skips from 0004. No PostgreSQL migration was run.
- **P0 session authentication:** Better Auth 1.7.7 uses `setSignedCookie`; pinned better-call 1.4.0 appends an HMAC signature to the raw session token. The generic resolver only decodes the cookie and compares the signed wire value with raw `user_sessions.token`, so ordinary cookie sessions do not resolve. `GET /api/workspaces` uses Better Auth's verified API; generic tenant resolution and workspace switching still use the broken path. DEBO-0005 has been clarified.
- **Existing migration safety:** 0006 also adds `api_keys.key`, `api_keys.reference_id`, and `user_sessions.token` as NOT NULL without backfill/default; populated legacy tables remain unsafe. Added DEBO-0035 for migration sequence, snapshot lineage, and safe populated-database upgrade.
- Credential mutation exact-one membership, OAuth-client stale-role listing, Trigger.dev registration, canonical worker identity, connector ownership, native LangGraph saver, real approval executors, model-backed reasoning/evaluation, multi-store privacy export/erasure, observability and deployment blockers remain open.
- Checklist accounting unchanged: 21 implemented-unverified, 0 verified, 141 open, 0 blocked, 0 superseded = 162. No checkbox was promoted.
- Estimates: implementation **1.8–2.2%**; production readiness **0–0.001%**. These are confidence-weighted estimates, not measured metrics; 21/162 = 12.96% is not verified completion.
- Runtime: Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun 1.4.2, Docker and psql unavailable; no local checkout.
- Repository gates NOT RUN: frozen Bun install, TypeScript/Python tests, typecheck, lint, build, PostgreSQL, browser, security, integration, provider/workflow, LangGraph and deployment tests. No repository test/build/CI pass is claimed.
- Exact-head GitHub evidence at audited SHA: protected=false; rulesets=0; check-runs=0; Actions runs=0; combined statuses=0. No successful exact-head CI is established.
- Library inventory: 18 package manifests, 17 Bun workspace records, 612 lockfile packages, 43 unique direct runtime dependencies (13 internal, 30 external), 10 workspace dev dependencies (13 including standalone template), and 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- No application source, SQL migration, dependency, lockfile, secret, live database/provider, or deployment changed. Documentation/backlog updates only.

---
## Latest audit run — whole-project production/security revalidation (2026-11-03, round 67)

- Audited exact starting `main` SHA `1434f9f9b96a795e96c38aa1e8b76cad4fe71b5b` (parent `327d3ba5bba39e2abdb8a10030e9671c1a653779`); 53 commits ahead of implementation baseline, 0 behind, 45 changed paths. Code-bearing implementation SHA: `3f9eb4a8581d87e79488e143af4e4f1f0cfd7ea4`.
- Checklist accounting: **21 implemented-unverified, 0 verified, 141 open, 0 blocked, 0 superseded = 162**. DEBO-0033 moved to implemented-unverified; no item was marked verified.
- Whole-project implementation estimate: **2.0–2.4%**. Production-readiness estimate: **0–0.0004%**. These are engineering estimates, not measured metrics; 21/162 = 12.96% is not verified completion.
- DEBO-0033 implementation: workspace GET now verifies an interactive browser session with Better Auth `auth.api.getSession` and `disableCookieCache: true`, avoids active-tenant resolution/mutation, rejects machine credentials, detects duplicate memberships, and sets no-store/no-cache/nosniff headers. Regression tests are authored but NOT RUN.
- New migration blockers: migration 0006 adds three required secret-bearing columns without backfill/default (unsafe for non-empty legacy tables); migration journal idx5 has no matching snapshot file and 0006 snapshot prevId skips 0005. No live database or Drizzle migration was run.
- Exact-head GitHub evidence is rechecked after the final status commit below; current-main CI is not established. Main was unprotected and rulesets were 0 at audit start.
- Runtime: Bun, Docker and psql unavailable; no local checkout. Frozen install, unit/Python tests, typecheck, lint, build, browser/security/integration and deployment gates are NOT RUN.
- Library utilization: **No**. 18 package manifests, 17 Bun workspace records, 612 lockfile package entries, 43 unique direct runtime dependencies, 10 unique development dependencies across Bun workspaces (13 including standalone template), and 8 Python requirements. Declared libraries are not counted as full integrations.
- No dependency, lockfile, SQL migration, live provider, database or deployment changed.

- Approval re-evaluation: atomic `ApprovalLedgerService` issue/resolve/consume SQL primitives exist, but they are not wired to a production route/graph or a real idempotent executor. Its `membershipPredicate()` still uses `owner_id OR EXISTS` and does not enforce exact-one membership; this remains a pre-enable P1 gap. The Neon checkpointer preflight has the same predicate shape and the final write remains separate.
---

## Latest audit run — whole-project production/security revalidation (2026-11-03, round 65)

- Audited exact starting `main` SHA `d2fe2a9d69b2b8b417efae867c1ce42d3bbe029e` (parent `8dc90eb3a8add7115eb473343cc68933ac06f381`); 48 commits ahead of implementation baseline, 0 behind, 36 changed paths.
- Checklist accounting remains 20 implemented-unverified, 0 verified, 142 open, 0 blocked, 0 superseded = 162. No requirement was promoted to verified.
- Whole-project implementation estimate: **1.8–2.2%**. Production-readiness estimate: **0–0.0005%**. These are engineering estimates, not measured metrics; raw 20/162 is not verified completion.
- Exact-head GitHub evidence: 0 Actions runs, 0 check-runs, pending status with 0 contexts; main is unprotected and repository rulesets = 0.
- Runtime gates: Bun and a local checkout unavailable; frozen install, TypeScript tests, Python tests, typecheck, lint, build, browser/security/integration and deployment tests are NOT RUN.
- Library utilization: **No**. 18 package manifests, 17 Bun workspaces, 612 lockfile package entries, 43 direct runtime dependencies, 10 direct development dependencies across workspaces (13 including the standalone template), and 8 Python requirements. Declared packages and custom adapters are not treated as production integrations.
- This entry records status only. No checklist item was newly marked verified.

---

## Latest audit run — OAuth consent identity disclosure (2026-11-03)

- Audited live `main` at `6c8420bce6bc4b31c4489b784a73ad850366710f` before edits. Compared with implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: **36 commits ahead, 0 behind, 25 changed files**. Inspected the ten newest commits and individual diffs. No application runtime, package manifest, or lockfile changes exist in the comparison; the only test-file delta is a blank-line-only Python edit.
- **New P2 — OAuth consent identity/redirect disclosure:** `apps/web/src/app/oauth/authorize/page.tsx` says it attempts to fetch public client metadata but instead sets `name: clientId.replace(/^client_/, 'App ')`. The consent screen displays that synthetic label and generic “your Debo Memory Workspace” copy. It does not display the registered `oauth_clients` name/description/website, exact redirect URI host, or active workspace name. The OAuth client record stores metadata, but the consent UI does not fetch it; the current client-list API is tenant-authenticated and is not a suitable public consent boundary.
- **Normative reconciliation:** accepted ADR-0019 requires the interactive consent screen to present application metadata and active workspace. The existing consent UI does not satisfy that decision. The registered website/logo URLs are only syntax-checked as HTTPS; no domain-ownership verification was found, so developer-supplied URLs must not be presented as verified identity.
- **Exposure qualification:** this is a consent-transparency/phishing risk, not a demonstrated token-forgery or consent-bypass exploit. The POST handler still revalidates client, redirect URI, scopes, PKCE and state, and a user must explicitly approve. No live OAuth flow was run.
- Added **DEBO-0034 — OAuth Consent Screen Application Identity & Redirect Disclosure**, dependent on DEBO-0005 and DEBO-0030. Updated the OAuth architecture, security spec, HTTP contract, canonical backlog, dependency graph and completion checklist. No dependency or application code was changed.
- **Previously identified workspace-creation atomicity/quota race was not repeated:** the existing completion checklist already records the separate count/check, workspace INSERT and owner-membership INSERT issue from 2026-11-02. It remains open.
- **Checklist accounting:** before this round, 20 implemented-unverified, 0 verified, 141 open, 0 blocked, 0 superseded = 161. DEBO-0034 adds one open requirement: **20 implemented-unverified, 0 verified, 142 open, 0 blocked, 0 superseded = 162**. No verification credit was awarded.
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false`; repository rulesets = 0; exact-head check-runs = 0; combined status contexts = 0; exact-head Actions runs = 0. No successful exact-head CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2 and Git 2.47.3 are present. Bun 1.4.2, Docker and psql are unavailable; no local Debo checkout is mounted. The container has no local repository working tree.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, OAuth consent component/browser tests, PostgreSQL/OAuth integration, migration tests, MCP interoperability, checkpoint restart/isolation, provider/workflow recovery, Docker reproducibility and deployment smoke tests are **NOT RUN**. GitHub source/documentation inspection is not a repository test pass. No live database, R2 bucket, provider or deployment was used.
- **Library inventory:** 18 package manifests, 17 Bun lockfile workspace records, 612 resolved lockfile entries, 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external), 10 unique direct development dependencies across root/workspaces (13 including the standalone template), and 8 Python requirements. Runtime imports and integrations remain partial; custom MCP JSON-RPC, Neon snapshot saver, Trigger.dev process-local cache, in-memory connector registry, custom provider adapters, connector simulation, heuristic extraction, volatile memory fallback and worker placeholders are not complete production integrations. Official MCP SDK v2 is accepted/planned but absent; OpenUI Lang is proposed; CopilotKit, optional assistant-ui, official Composio/Nango/Supermemory SDKs, direct model-provider SDKs, unified `@debo/ai`, direct Sentry and direct Playwright/Stagehand remain absent. **Have all listed libraries been completely utilized? No.**
- **Estimates:** whole-project implementation **2.3–2.7%**; production readiness **0–0.001%**. Raw implemented-unverified ratio is 20/162 = **12.35%**, with zero verified requirements. These are confidence-weighted engineering estimates, not measured metrics.
- **Changes this round:** documentation/specification/planning only. No application source, SQL migration, package manifest, lockfile, secret, live service or deployment changed. No repository test, build or CI pass is claimed.

## Latest audit run — approval policy/executor registry binding

- Reviewed live `main` at `48b97320a214bd8f87dae526b0c561c3842ac644`; compared with implementation baseline: 32 commits ahead, 0 behind, 23 changed files. The ten newest diffs are documentation/status/planning/specification changes; no runtime source, package manifest or lockfile changed.
- `ApprovalToolPolicy.idempotentExecutorRegistered: true` is only a declarative boolean. `ApprovalLedgerService` receives no executor registry and does not dispatch; the separate `ActionExecutor` intentionally rejects all non-read risk tiers. Do not enable a production policy until a shared server-owned registry binds policy to an actual handler and durable idempotency/ambiguous-result recovery.
- `agentRunId` is currently a free-text approval field with no canonical durable run FK. Derive it from server-owned graph/workflow context and prove workspace/user/thread binding before issuance.
- Exact-head check-runs = 0, combined status contexts = 0, Actions runs filtered by head SHA = 0; branch object reports unprotected main and no repository rulesets. Runtime lacks Bun, Docker, psql and a local checkout; all prescribed repository and integration gates are NOT RUN.
- Checklist accounting remains 20 implemented-unverified, 0 verified, 140 open, 0 blocked, 0 superseded = 160. Implementation estimate 2.7–3.1%; production readiness 0–0.001%. Library utilization: **No**. No verification credit was awarded.

---

## 2026-11-03 — Audit round 49: identity credential separation and runtime compatibility

- **Live Git review first:** audited `refs/heads/main` at `340ff20d738d649abef377dda000f1df8ef9b278` (latest commit: `docs(audit): require immutable content-addressed R2 uploads`, parent `721abc1b09f58c9e46aa59a0db9e0ac849f676e0`). Compared against implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: 30 commits ahead, 0 behind, 23 changed files. Reviewed the ten newest commits and full baseline diff. The changes are documentation/specification/planning/status plus one blank-line-only Python test edit; no application runtime source, package manifest, or lockfile changed.
- **Source-of-truth review:** read root `AGENTS.md`; architecture overview, ADR/spec/plan hierarchy, agent harness, OAuth, generative UI and vendor-portability architecture; ADR index and ADRs 0001–0019; relevant security/storage/privacy/MCP/workflow/data/event/deployment/agent/connector/memory/plan/product/UI specifications; approval, agent-state, connector, document-worker, HTTP, MCP, memory and worker contracts; current roadmap, canonical backlog, phases, Definition of Done and dependency graph; and relevant MCP SDK, LangGraph, model-provider, Docling, Supermemory, Trigger.dev, Composio and OSS scorecard research. The legacy `TASKS.yaml` explicitly remains non-canonical.
- **P1 — MCP identity-signing secret is not separated from internal service authentication:** `apps/mcp/src/config.ts` accepts `DEBO_INTERNAL_AUTH_SECRET` when `DEBO_MCP_AUTH_SECRET` is absent, and `apps/mcp/src/index.ts` passes that value to `createMcpAuthResolver`. The TypeScript worker and Python document worker use the same internal secret as a service Bearer credential. `packages/auth/src/tokens.ts` exposes an HMAC identity-envelope signer; `packages/auth/src/resolver.ts` accepts a correctly signed `debo_tok_` envelope and rebinds its user/workspace to current membership, deriving the role from Neon. Membership revalidation does not prove that the asserted user authenticated as the caller. If the fallback/shared secret is used, a compromised internal service holding it can forge an envelope for an existing member and reach MCP read tools. This is a conditional source-confirmed credential-separation weakness; no live secret or deployment was inspected and no impersonation was executed. Require a dedicated MCP secret, remove the fallback, restrict issuance to a trusted authenticated issuer, and bind any remaining envelope to issuer/audience/purpose. Regression tests must prove worker credentials cannot mint MCP identities.
- **P1 — Better Auth/Drizzle adapter peer range is not satisfied by the workspace lock:** `packages/auth` and `packages/db` declare `drizzle-orm ^0.39.3`, resolved to `0.39.3`. The lock entry for `@better-auth/drizzle-adapter@1.7.7` declares optional peer `drizzle-orm: ^0.45.2 || >=1.0.0-rc.1 <2.0.0`. `packages/auth/src/better-auth.ts` imports and uses Better Auth's Drizzle adapter. This is a declared peer-compatibility mismatch, not proof of a runtime crash; adapter integration is unverified. Reconcile the supported version pair and Drizzle Kit/schema migration path before production, then test signup, sign-in, session lookup, API-key creation and revocation against disposable PostgreSQL. Do not blindly upgrade around the unresolved migration chain.
- **P1 — personal-workspace provisioning errors are swallowed after user creation:** the Better Auth `user.create.after` hook inserts a workspace and owner membership as two separate operations inside a `try/catch` that logs and suppresses errors. A workspace or membership insert failure therefore does not propagate as a failed provisioning result and can leave an authenticated user without the required personal tenant or leave an orphan workspace. The existing canonical checklist already tracks atomic workspace/invitation provisioning; this run revalidated the concrete failure path and did not create a duplicate gate. Implement an atomic or explicitly recoverable provisioning boundary with retry/orphan-repair tests.
- **P1 — duplicate membership rows still resolve nondeterministically:** `workspace_members` has non-unique `(workspace_id,user_id)` indexes, while MCP identity resolution, session selection and OAuth/API-key paths contain `LIMIT 1` membership reads. The canonical security spec requires exactly one matching membership and fail-closed behavior on duplicates. The checklist already tracks the database uniqueness and all-resolver cardinality work; no duplicate item was added.
- **P2 — unset `NODE_ENV` can select volatile memory in a deployable MCP process:** `createDefaultMemoryService()` throws for missing Supermemory credentials only when `NODE_ENV === 'production'`; otherwise, including when `NODE_ENV` is unset, it selects `DegradedMemoryProvider`. `apps/mcp/src/index.ts` constructs this service at startup and does not check `isInDegradedMode`. A misconfigured production MCP process can therefore start with process-local memory and return empty/non-durable results instead of failing readiness. Permit this adapter only in explicit development/test and fail closed for unset, staging and production. The existing memory checklist gate was clarified rather than duplicated.
- **P2 / test-only placeholder — document processing can index fabricated text:** `apps/worker/src/tasks/document-process.ts` substitutes `Extracted content for document <id>` when `extractedMarkdown` is absent, indexes it, and returns `pageCount: 1`. The current worker constructor fails closed in production without a durable executor, and the repository tree has no registered Trigger.dev task entry for this handler; no production reachability was established. Treat this strictly as a placeholder/test adapter, never as authentic extraction or a production integration. The canonical checklist already requires removing synthetic Markdown and hardcoded page counts.
- **Storage source-of-truth correction:** round 48's operational note treated SHA-256 content addressing as an already accepted ADR-0010 requirement. Re-reading accepted ADR-0010 shows its decision describes a cryptographically random object key while using the ambiguous placeholder name `fileHash`; the newer normative storage spec and DEBO-0006/0032 require exact-byte SHA-256 content addressing; the MCP contract/tests still use filenames. These are conflicting conventions. Do not silently reinterpret the immutable ADR. A superseding/clarifying ADR must decide random per-source identity plus independently verified digest versus deterministic SHA-256 identity before any key migration. Conditional create, signed Content-Type/conditional headers, actual-byte verification and replay protection remain required either way.
- **Checklist additions:** added two distinct open gates: (1) require dedicated MCP identity-signing secret and prove service-secret separation; (2) reconcile Better Auth 1.7.7's Drizzle adapter peer range with the resolved ORM and execute PostgreSQL auth-adapter tests. Clarified that degraded memory is permitted only in explicit development/test and that an unset `NODE_ENV` must fail closed. Canonical product checklist: **20 [x], 0 [v], 140 [ ], 0 [!], 0 [~] = 160** top-level requirements (nested subtasks, status legend and audit history excluded).
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false` and protection disabled. Exact-head check-runs = 0; combined status contexts = 0; exact-head Actions workflow runs = 0. No successful current-main CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2 and Git 2.47.3 are present. Bun 1.4.2, Docker and psql are unavailable. Working directory is `/`; no repository checkout exists under `/openai`, `/mnt` or `/home`; shell DNS resolution for github.com returns no address.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, MCP identity-isolation tests, Better Auth/Drizzle PostgreSQL tests, signup provisioning failure tests, membership-cardinality PostgreSQL tests, storage/R2 integration, migration tests, browser/auth, checkpoint restart/isolation, official MCP interoperability, provider/workflow recovery, Docker reproducibility and deployment smoke tests are **NOT RUN**. Source/document checks are not repository test passes. No live database, R2 bucket, provider or deployment was used.
- **Library inventory (carried forward; manifests/lockfile unchanged since the prior inventory):** 18 package manifests (16 app/package workspaces, root and one standalone skill-template manifest); 17 Bun lockfile workspace records including root; 612 resolved lockfile entries; 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external); 10 unique direct development dependencies across root/workspaces (13 including the standalone template); 8 Python requirements. Major declared libraries are imported in parts of the source but are not all end-to-end integrated, tested this run or production verified. Official MCP SDK v2 remains accepted/planned but absent; OpenUI Lang remains proposed; CopilotKit, optional assistant-ui, official Composio/Nango/Supermemory SDKs, direct OpenAI/Anthropic/Google SDKs, unified `@debo/ai`, direct Sentry and direct Playwright/Stagehand remain absent. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local step cache, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic document extraction/provenance, volatile memory fallback, worker task placeholders and memory-consolidation no-op are not production integrations. **Have all listed libraries been completely utilized? No.**
- **Estimates:** whole-project implementation **3.0–3.4%**; production readiness **0–0.001%**. The canonical checklist has 20 implemented-unverified and zero verified requirements; raw implemented-unverified ratio is 12.5% (20/160), weighted down for missing auth/tenant, ingestion, migration, durable execution, reasoning, privacy and provider integration. The two new open gates and the revalidated fail-closed gaps lower the prior estimate slightly. These are engineering estimates, not measured metrics.
- **Changes this round:** documentation-only audit record and two checklist gates; no application source, SQL migration, package manifest, lockfile, secret, live database/provider or deployment changed. No repository test/build/CI pass is claimed.

---
## 2026-11-02 — Audit round 48: immutable content-addressed R2 uploads

- **Live Git review first:** audited `refs/heads/main` at `721abc1b09f58c9e46aa59a0db9e0ac849f676e0`. Compared with application implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: **29 commits ahead, 0 behind, 23 changed files**. Reviewed the ten newest commit diffs and the complete baseline comparison. The comparison contains documentation/specification/planning/status changes plus one blank-line-only Python test edit; no application runtime source, package manifest, or lockfile changed.
- **P1 pre-enable — R2 object identity contradicts the accepted immutable-storage decision:** `packages/storage/src/keys.ts` builds `workspaces/<workspace>/sources/<source>/<sanitized filename>`, while accepted ADR-0010 specifies a `fileHash` object key and `docs/specs/storage-spec.md` specifies a content-hash key. `packages/storage/tests/storage.test.ts` explicitly locks in the filename-based key. Different bytes can therefore target the same object key for a given source when the same filename is reused; the helper does not implement the canonical content-addressed immutability contract.
- **P1 pre-enable — presigned PUT is reusable and not conditional:** `packages/storage/src/r2.ts` signs only `ContentType`; it does not bind a conditional create or an integrity digest. Cloudflare's official R2 documentation says a presigned URL can be reused until expiry, and R2's S3 compatibility table lists conditional `PutObject` support including `If-None-Match`. AWS SDK v3 presigner documentation describes signing non-`x-amz` headers. A leaked/replayed URL can therefore overwrite the same filename key during its validity window under the current helper. No live R2 request or overwrite was performed; this is a source-confirmed pre-enable integrity gap.
- **Source-of-truth reconciliation:** accepted ADR-0010 requires immutable R2 raw sources and a `fileHash` key; the storage spec requires content-addressed keys; current helper/test behavior conflicts with both. No ADR is changed. The normative storage spec and DEBO-0006/DEBO-0032 acceptance criteria now require a server-verified SHA-256 content identity, filename-only metadata, signed conditional creation (`If-None-Match: *` or an R2-tested equivalent), and actual-byte digest verification before the source is accepted or processed. If conditional creation cannot be verified against R2, direct reusable PUT must remain disabled/fail closed.
- **Required implementation:** change the key helper contract from filename to a validated 64-character lowercase SHA-256 hex digest; keep the original filename in Neon metadata. Treat a browser-provided digest only as an untrusted expected value, then stream/read the uploaded object and independently compute/compare SHA-256 before marking it verified. Sign the conditional-create header and prove URL replay cannot overwrite an existing object. Add same-name/different-content, digest mismatch, URL replay/overwrite, malformed digest, and R2 integration tests. No application code was changed because Bun, a local checkout, and R2 integration credentials/runtime are unavailable.
- **Canonical tickets:** expanded DEBO-0006 (R2 client/key/presigner) and DEBO-0032 (authenticated upload/process API). No new ticket or dependency edge was needed. The checklist gained one open immutable-upload acceptance gate.
- **Checklist accounting:** before this round, the canonical product section contained **20 [x], 0 [v], 137 [ ], 0 [!], 0 [~] = 157** (top-level requirements only; nested subtasks, status legend and audit history excluded). One new open requirement produces **20 [x], 0 [v], 138 [ ], 0 [!], 0 [~] = 158**. No verification credit was awarded.
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false`; repository rulesets = 0; exact-head check-runs = 0; combined status is `pending` with 0 status entries; exact-head Actions runs = 0. The branch-protection detail endpoint returned HTTP 403 to this integration. No successful current-main CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, Git 2.47.3. Prescribed Bun 1.4.2 is unavailable; Docker and psql are unavailable; no local checkout exists; shell DNS lookup for github.com returns no address.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, storage unit tests, R2 conditional-PUT/replay tests, source upload/process integration, PostgreSQL/migration, browser/auth, checkpoint, MCP, provider/workflow, Docker and deployment smoke tests are **NOT RUN**. Git/source/document consistency checks are not repository test passes. No live database, R2/provider or deployment was used.
- **Library inventory:** 18 package manifests (16 app/package workspaces, root, and one standalone skill-template manifest); 17 Bun lockfile workspace records including root; 612 resolved lockfile entries; 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external); 10 unique direct development dependencies across root/workspaces (13 including the standalone template); 8 Python requirements. Major libraries are declared/imported but only partially end-to-end integrated; no repository tests ran and none is production verified. `@langchain/core` is declared but direct model-backed use is not established. Official MCP SDK v2 is accepted/planned but absent; OpenUI Lang remains proposed; CopilotKit, optional assistant-ui, official Composio/Nango/Supermemory SDKs, direct OpenAI/Anthropic/Google SDKs, unified `@debo/ai`, direct Sentry and direct Playwright/Stagehand remain absent. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local cache/compensation, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic extraction/provenance, worker placeholders and memory-consolidation no-op are not production integrations. **Have all listed libraries been completely utilized? No.**
- **Estimates:** whole-project implementation **3.80–4.30%** (20/158 = 12.66% raw implemented-unverified, weighted at 30–34% because authenticated ingestion, immutable object integrity, relational tenant constraints, auth, migrations, durability and provider integrations remain incomplete); production readiness **0–0.002%** (zero verified product requirements, unresolved P0 migration/MCP/release controls, incomplete auth/tenant enforcement, and no exact-head CI/deployment evidence). These are engineering estimates, not measured metrics.
- **Changes this round:** documentation/specification/planning only. No application source, SQL migration, package manifest, lockfile, secret, live database/provider, or deployment changed. No repository test/build/CI pass is claimed.

---

## 2026-11-02 — Audit round 47: source-ingestion API absence and tenant-consistent relational integrity

- **Live Git review first:** `refs/heads/main` was confirmed at `b4195a43ce1e98818578a0bbe60cee97a61cde81`. Compared with application implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: **28 commits ahead, 0 behind, 21 changed files**. The ten newest commit diffs and full baseline comparison were reviewed. The only test-file delta is one added blank line in `apps/document-worker/tests/test_worker.py`; no application runtime source, package manifest, or lockfile changed.
- **P1 — contracted source endpoints are absent:** the live GitHub directory listing for `apps/web/src/app/api` contains only `agent`, `auth`, `chat`, `health`, `journal`, `oauth`, `privacy`, and `workspaces`; there is no `sources` route directory. Yet `docs/contracts/http-api.md` describes `POST /api/sources/upload` and `POST /api/sources/{sourceId}/process` without an implementation-status caveat. `@debo/storage` has low-level R2 signing/key helpers and the DB has `sources`/`source_chunks`, but no authenticated web handlers create source rows, issue upload URLs, verify uploaded objects, or durably dispatch processing. This is a missing product/API surface, not a reproduced exploit. The contract now marks both routes planned/not implemented; DEBO-0032 owns implementation.
- **P1 pre-enable — source graph relationships are not tenant-consistent at the database boundary:** `packages/db/src/schema/sources.ts` and migration `0000_windy_gideon.sql` define independent foreign keys for `source_chunks.source_id -> sources.id` and `source_chunks.workspace_id -> workspaces.id`. `memories` and `citations` likewise reference source/chunk IDs independently of their workspace IDs. There is no composite constraint proving that a child row's workspace matches its source, that a citation's chunk belongs to its cited source, or that `journal_entries.source_id` belongs to the same workspace as the journal row. `JournalRepository.createEntry()` accepts an optional source ID without checking its workspace. The database can therefore accept individually valid IDs from different workspaces if a writer supplies a mismatched pair. This was not reproduced against PostgreSQL; it is a source-confirmed pre-enable relational-isolation gap. DEBO-0007/0029 and the data/security specs now require composite tenant-consistent constraints; DEBO-0027 gains PostgreSQL negative tests.
- **Schema/source-of-truth mismatch:** `docs/data-model/entities.md` defines Source lifecycle `PENDING -> PROCESSING -> INDEXED -> FAILED -> DELETED` and relationships to Document and Media. The current Drizzle `sources.status` is `pending | processing | ready | failed` (no `indexed` or `deleted`), and `packages/db/src/schema/index.ts` exports no Document or Media table. DEBO-0007 now requires lifecycle alignment, Document/Media schema, tenant-consistent parent-child constraints, and migration reconciliation.
- **Source-of-truth reconciliation:** reviewed AGENTS.md; architecture and ownership boundaries; accepted ADRs 0001–0017 and 0019 plus proposed ADR-0018; relevant data/storage/security specs, HTTP and document-worker contracts, research, roadmap, backlog, dependency graph, Definition of Done, PROJECT_STATUS.md and the prior operational audit. No ADR or dependency decision changed.
- **Canonical checklist correction:** before this round the product-requirement region contained **20 [x], 0 [v], 135 [ ], 0 [!], 0 [~] = 155**. The previous round-46 conversational report's 21/156 count was incorrect. This round adds two open requirements, producing **20 [x], 0 [v], 137 [ ], 0 [!], 0 [~] = 157**. No item was marked implemented or verified.
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false`; required status enforcement is off; repository rulesets = 0; exact-head check-runs = 0; exact-head Actions runs = 0; combined commit status is `pending` with 0 status entries. The repository Actions API reports 0 workflow runs. No successful current-main CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3. Prescribed Bun 1.4.2 is unavailable; Docker and psql are unavailable; no local repository checkout exists; shell DNS lookup for github.com returned no address.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, source upload/process route tests, PostgreSQL composite-FK/migration tests, browser/auth, checkpoint restart/isolation, MCP interoperability, provider/workflow recovery, Docker reproducibility and deployment smoke tests are **NOT RUN**. Git/source/document consistency checks are not repository test passes. No live database/provider or deployment was used.
- **Library inventory:** 18 package manifests (16 app/package workspace manifests, root, and one standalone skill-template manifest); 17 Bun lockfile workspace records; 612 resolved lockfile entries; 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external); 10 unique direct development dependencies across root/workspaces (13 including the standalone template); 8 Python requirements. Major libraries are declared/imported but only partially end-to-end integrated; no repository tests ran and none is production verified. `@langchain/core` is declared but direct model-backed use is not established. Official MCP SDK v2 is accepted/planned but absent; OpenUI Lang remains proposed, and CopilotKit, optional assistant-ui, official Composio/Nango/Supermemory SDKs, direct OpenAI/Anthropic/Google SDKs, unified `@debo/ai`, direct Sentry and direct Playwright/Stagehand are absent. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local cache/compensation, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic extraction/provenance, worker placeholders and memory-consolidation no-op are not production integrations. **Have all listed libraries been completely utilized? No.**
- **Estimates:** whole-project implementation **4.20–4.72%** (20/157 = 12.74% raw implemented-unverified, weighted at 33–37% because source ingestion, tenant-consistent relational constraints, auth, migrations, durability and provider integrations remain incomplete); production readiness **0–0.002%** (zero verified product requirements, unresolved P0 migration/MCP/release controls, incomplete auth/tenant enforcement, and no exact-head CI/deployment evidence). These are engineering estimates, not measured metrics.
- **Changes this round:** documentation/specification/planning only. No application source, SQL migration, package manifest, lockfile, secret, live database/provider, or deployment changed. No repository test/build/CI pass is claimed.

## 2026-11-02 — Audit round 44: MCP 2026-07-28 protocol conformance

- **Live Git review first:** `refs/heads/main` was confirmed at `df6013a2c03c352312e46394c1e6251e92092c22`. Compared application-runtime baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: **25 commits ahead, 0 behind**. Reviewed the ten newest commit diffs and the complete baseline comparison (**15 changed files**). The comparison contains status/audit/checklist/planning/architecture/contract/specification changes plus one blank-line-only Python test edit; no application runtime source, package manifest, or lockfile changed.
- **P0 — the MCP server claims 2026-07-28 but implements the retired 2025-era handshake:** `packages/mcp/src/protocol.ts` sets `MCP_PROTOCOL_VERSION = '2026-07-28'`, while `packages/mcp/src/server.ts` implements `initialize`, `notifications/initialized`, and legacy `ping`; it has no `server/discover` handler. The existing MCP test explicitly asserts that an `initialize` handshake returns `2026-07-28`. The official 2026-07-28 spec retired `initialize`/`initialized` and `Mcp-Session-Id`; modern requests are self-describing and use per-request `_meta`. This is a source-confirmed protocol/version mismatch, not a reproduced external-client outage.
- **P1 — modern Streamable HTTP routing headers are ignored:** the handler reads only the JSON body. It does not validate `MCP-Protocol-Version`, `Mcp-Method`, or `Mcp-Name`, and does not reject header/body mismatches. The 2026-07-28 SDK migration guide requires the standard headers on modern POST requests (with `Mcp-Name` for methods binding a name/URI/task identifier) and rejects mismatches with HTTP 400 / `-32020`. If an ingress later routes or meters on those headers, the current server boundary cannot prove that the header policy matches the dispatched body; no such bypass was reproduced here.
- **SDK/transport gap:** `apps/mcp/src/index.ts` constructs the custom `DeboMcpServer` and exposes only `Bun.serve({ fetch: server.createHttpHandler() })`; it does not use `createMcpHandler(factory)` or expose `serveStdio(factory)`. Neither `apps/mcp/package.json` nor `packages/mcp/package.json` declares the accepted official SDK, and the current `bun.lock` contains no `@modelcontextprotocol/*` package. This conflicts with accepted ADR-0007. The official v2 migration guide also warns that a hand-constructed server defaults to the legacy era unless the modern serving entry is explicitly selected.
- **Additional wire mismatches:** modern cacheable list/read results require `ttlMs` and `cacheScope`; the custom response builders do not add them. The current dispatcher still serves `ping` on the claimed modern version. It also serializes a response for legacy-shaped notification methods instead of following modern HTTP notification semantics. These remain part of the same DEBO-0022 conformance repair, not separate tickets.
- **Source-of-truth reconciliation:** ADR-0007 is accepted and selects official MCP TypeScript SDK v2, Streamable HTTP, and stdio; `docs/specs/mcp-spec.md` already mandates the official SDK and the 2026-07-28 baseline. The current DEBO-0022 ticket was too vague ("tools handshake and capability discovery") and its tests codified the retired handshake. This round updates the normative MCP spec, transport contract, SDK research, and DEBO-0022 acceptance/security/test criteria. No ADR or dependency decision is changed and no SDK dependency is added in this documentation-only round.
- **Required remediation:** use `@modelcontextprotocol/server` v2 `createMcpHandler(factory)` for modern HTTP and `serveStdio(factory)` for stdio; serve the 2026-07-28 modern era without `initialize`/session headers; implement capability discovery; validate standard routing headers against the JSON-RPC envelope and return the specified mismatch error; emit required cache hints; keep per-request identity bound to canonical Debo auth; preserve the current 1 MiB body cap, auth-before-body parsing, API-key scope checks, tenant-scoped queries, fail-closed write tools, and shared ingress rate limits. Any optional legacy compatibility path must be explicitly negotiated and separately tested, never mislabeled as modern.
- **Exposure qualification:** `/mcp` is currently source-confirmed to be a custom, legacy-shaped protocol handler. No official MCP client interoperability test, production deployment check, or external data exposure was demonstrated. Treat the mismatch as a P0 feature/release blocker and the header/body enforcement gap as a P1 pre-enable security/integration blocker.
- **Other blockers revalidated:** P0 migration 0005/0006 duplicate DDL, missing Drizzle snapshot ancestry and populated-database backfills; main unprotected; Better Auth signed-cookie verification; exact-one membership and atomic workspace/invitation provisioning; checkpoint owner fallback, write-time revocation race and missing native saver; approval primitives not wired to real idempotent executors; excerpt-only reasoning and missing citation/retrieval evaluations; journal-to-memory outbox/provenance gaps; journal-only privacy export and HTTP 501 purge; process-local connector/workflow state; synthetic document processing; incomplete observability and deployment evidence.
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false`; repository rulesets = 0; exact-head check-runs = 0; combined status entries = 0; no Actions run targets this SHA. The ten latest returned Actions runs are on older SHAs; the newest listed `Verify Debo` run is a failure on `a0272adea567616c65e63d97d9e495fd597b0e2a`, dated 2026-09-24. No successful current-main CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3. Bun 1.4.2 is prescribed but unavailable; Docker and psql are unavailable; no local repository checkout exists.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, official SDK client/server interoperability, modern header mismatch tests, stdio integration, PostgreSQL migration/concurrency, browser/auth, checkpoint restart/isolation, provider/workflow recovery, Docker reproducibility and deployment smoke tests are **NOT RUN**. Documentation assertions are not repository test passes. No live database/provider or deployment was used.
- **Library inventory:** 18 `package.json` manifests (17 Bun workspaces plus one standalone skill template); 17 lockfile workspace records; 612 resolved lockfile entries; 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external); 10 direct development dependencies across root/workspaces (13 including the standalone template); 8 Python requirements. Next.js/React, Better Auth, Drizzle/Neon, LangGraph JS, Trigger.dev, S3/R2, Zod, FastAPI/Pydantic, Docling, BlockNote, Mantine and Radix are declared/imported but only partially end-to-end integrated; no tests were executed and none is production verified. `@langchain/core` is declared but direct model-backed use is not established. Official MCP SDK v2 is planned/accepted but absent from manifests, source and lockfile. Planned-but-absent also includes OpenUI Lang (proposed ADR-0018), CopilotKit, assistant-ui (optional), official Composio/Nango/Supermemory SDKs, direct OpenAI/Anthropic/Google model SDKs, unified `@debo/ai`, direct Sentry and direct Playwright/Stagehand. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local cache/compensation, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic extraction/provenance, worker placeholders and memory-consolidation no-op are not complete production integrations. **Have all listed libraries been completely utilized? No.**
- **Canonical checklist arithmetic correction:** the product-requirement region (P0 through P2, excluding status legend, nested subtasks, and audit history) contains **20 [x], 0 [v], 134 [ ], 0 [!], 0 [~] = 154**. The prior round-43 report's 21/155 count was an overcount; this round corrects the canonical denominator without changing any checkbox or granting verification credit. DEBO-0022 already owns this P0 implementation; no duplicate ticket was created.
- **Estimates:** whole-project implementation **5.45–5.97%** (20/154 = 12.99% raw implemented-unverified, weighted at 42–46% because the accepted MCP protocol/SDK path is not actually implemented); production readiness **0–0.003%** (zero verified product requirements, unresolved P0 migration/release controls, incomplete auth/tenant enforcement, and no exact-head CI/deployment evidence). These are engineering estimates, not measured metrics.
- **Changes this round:** documentation/specification/planning-only. No application source, SQL migration, package manifest, lockfile, secret, live database/provider, or deployment changed. No repository test/build/CI pass is claimed.

## Latest audit run — OAuth consent-generation binding (2026-11-02)

- Audited live main at 867f7f775962b0b3bd142bab11731ebf4836c4ee; 24 commits ahead of the application implementation baseline and 0 behind. No runtime source, package manifest or lockfile changed in the baseline comparison.
- **P1 authorization-code gap:** oauth_authorization_codes has no consent_id; CreateAuthorizationCodeParams and both GET/POST authorization call sites omit the consent ID. Code redemption checks code/client/redirect/PKCE/expiry but not consent generation; token issuance reselects the current consent. A code from a revoked generation can therefore be exchanged after same-scope re-consent.
- **P1 refresh-rotation gap:** refreshTokens() checks the original consent before consumption, updates the old token in a separate statement, then calls issueTokens(), which reselects the current consent. Revoke/regrant after consumption can bind replacement tokens to a newer generation.
- Existing tests cover stale consent before refresh preflight and concurrent replay with mocked storage, not the post-consumption interleaving or authorization-code revoke/regrant. PostgreSQL race tests are NOT RUN.
- The two corresponding OAuth checklist requirements remain open. Canonical ticket DEBO-0030 and its dependency-graph row now own implementation sequencing; no duplicate checklist requirement was added.
- Required boundary: code rows bind a non-null exact consent ID and are invalidated on revocation; code exchange and token insertion retain that ID. Refresh consumption and replacement insertion must be one Neon-compatible statement using the original consent ID. A failure must not consume the old token without a replacement.
- Bun 1.4.2 is prescribed but unavailable; Docker, psql and a local checkout are absent. bun install --frozen-lockfile, all Bun gates, PostgreSQL race/migration tests, browser tests, CI and deployment tests are NOT RUN. No database/provider or deployment was accessed.
- Checklist product counts remain 21 [x], 0 [v], 134 [ ], 0 [!], 0 [~] = 155. Estimates: implementation 6.10–6.77%; production readiness 0–0.003%. Library utilization: No.
## Latest audit run — canonical journal projection and checkpoint write authorization (2026-11-02)

- Audited live main SHA 43a3ea0079a7f4673d0462e1ace1f15e0c713ad3; 21 commits ahead of application baseline f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713, 0 behind. Ten recent commit diffs and the full 11-file baseline comparison reviewed; no application runtime, manifest or lockfile changes.
- **P1 detail — journal projection/provenance:** POST commits the journal row before a separate Supermemory write; provider failure can return an error after commit and retry can create a second journal row. PUT creates another provider record for non-empty text but does not update/delete the old record; clearing text leaves stale indexed content. Journal routes do not create canonical Source/SourceChunk rows; Memory has no chunkId, DB memories.source_id is nullable/no chunk_id, and retrieval uses the provider memory ID as the citation chunk ID. This violates the memory spec/ADR-0003 canonical provenance boundary. Added DEBO-0029 and refined the existing memory checklist gate; no duplicate checklist checkbox.
- **P1 pre-enable — checkpoint write race:** NeonAgentCheckpointer.save() validates membership before several separate writes; the final checkpoint INSERT has no membership predicate. Revocation after preflight can race the append. Production graph construction still fails closed because this adapter is not a native LangGraph saver. Refined the existing DEBO-0014/checkpoint acceptance criteria to require a same-statement membership predicate or proven transaction serialization.
- **P1 privacy/authorization decision gate — team-workspace journal visibility:** `GET /api/journal` and `GET /api/journal/:id` call `assertCan(ctx, 'read')`, while `PUT /api/journal/:id` calls `assertCan(ctx, 'write')`. `JournalRepository.listEntries()`, `getEntry()` and `updateEntry()` filter by `workspace_id` (and entry ID where applicable), but not `user_id`. Current behavior is workspace-shared: any workspace reader can list/read all entries and any workspace writer can update another member's entry when its ID is known. The tenancy model places Journals/Health under the private single-member Personal Workspace, but team-workspace journal semantics remain unresolved in DEBO-0029. This is a source-confirmed behavior, not a proven vulnerability if team journals are intentionally shared. Do not enable sensitive team-workspace journaling until user-private filtering or explicitly disclosed shared semantics are decided and tested.
- CI: branch metadata protected=false; rulesets 0; exact-head check-runs 0; exact-head Actions runs 0; combined status pending/0 entries. Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun/Docker/psql/local checkout unavailable.
- Install/test/test:python/typecheck/lint/build, provider failure/idempotency, canonical provenance, checkpoint revocation concurrency, PostgreSQL, browser/auth, MCP, workflow, Docker and deployment gates NOT RUN. No live database/provider or deployment.
- Library inventory unchanged: 18 manifests, 17 Bun workspace records, 612 lockfile entries, 43 direct runtime dependencies (13 internal/30 external), 10 direct development dependencies across root/workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Checklist remains 20 [x], 0 [v], 134 [ ], 0 [!], 0 [~] = 154. Estimates: implementation 6.88–7.40%; production readiness 0–0.003%. No verification credit.

## 2026-11-02 — Audit round 39: workspace invitation service boundary

- **Live Git review first:** `refs/heads/main` was confirmed at `d945b2143b73565e4e1b6cd46b12ba616468bd70`. Compared implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`: **20 commits ahead, 0 behind**. Reviewed the ten newest commit diffs. The full comparison changes nine files (status, audit/checklist, planning, security spec, document-worker contract, and one blank-line-only Python test edit); no application runtime source, package manifest, or lockfile changed.
- **P1 pre-enable finding — `DeboWorkspaceService.inviteWorkspaceMember()` is not a safe membership mutation:** `packages/auth/src/workspace.ts` checks only the caller-supplied `ctx.role` before performing database reads. It does not revalidate the inviter's exact current membership and role in the final INSERT. Workspace-plan lookup, member count, target-user lookup, duplicate-membership lookup, and INSERT are separate operations, so revocation, duplicate-invite, and member-quota races are possible. The method accepts any `TenantRole` without a server-owned role-grant policy; `ROLE_HIERARCHY` is an ordering helper, not a grant matrix. `workspace_members` has no lifecycle/status column even though the entity model specifies `INVITED -> ACTIVE -> REVOKED`, and the method immediately inserts a membership row.
- **Exposure qualification:** `DeboWorkspaceService` is exported by `packages/auth/src/index.ts`, but no member-invitation route exists under the current `apps/web/src/app/api` tree. Treat this as a service-boundary/pre-enable blocker, not a reproduced externally reachable exploit. The current `packages/auth/tests/auth.test.ts` only exercises rejection of an unsupported persisted plan for invitations; it does not test successful invitation, stale/revoked inviter, role grants, lifecycle, or quota/duplicate concurrency.
- **Role taxonomy reconciliation:** the Drizzle schema, `TenantRole`, and permission role type include `guest`; `docs/data-model/entities.md` and the tenancy capability matrix omitted it. The data-model docs are aligned in this documentation change with the existing security specification's read-only guest capability. The role-grant matrix remains an explicit open decision; no privilege-grant policy was invented.
- **Required remediation:** revalidate exactly one current inviter membership and required role in the same atomic mutation; define a server-owned role-grant matrix and deny when absent/ambiguous; keep personal workspaces single-member; reconcile and persist the invitation lifecycle; atomically reserve member quota and prevent duplicates; reconcile existing duplicates and enforce `UNIQUE(workspace_id,user_id)`; add stale/revoked, role-grant, lifecycle, personal-workspace, duplicate-invite, and concurrent-quota tests. Do not expose an invitation route before these gates pass.
- **Source-of-truth correction:** the previous conversational round-38 report overclassified the `owner_id` alternative in API-key administration and the approval ledger. `docs/specs/security-spec.md` API-key mutation requirements expressly permit the current workspace owner OR current admin/owner membership, and `docs/contracts/approval-ledger.md` requires the current membership/owner predicate. Those two branches are not independent authorization bypasses under the current contracts. The checkpoint adapter's `owner_id` fallback remains open because the checkpoint security requirement explicitly requires current workspace membership and the canonical checklist requires removing that shortcut. Reconcile owner semantics before changing those predicates.
- **Better Auth P1 revalidated against the pinned 1.7.7 source:** upstream `setSessionCookie()` calls `setSignedCookie()` for the primary `session_token`; the upstream `getSession` route calls `getSignedCookie()` before passing the unwrapped token to `findSession()`. Debo's `resolveSessionIdentity()` only URI-decodes the raw cookie value and queries `user_sessions.token` directly. Existing tests use an unsigned literal cookie fixture. This remains a source-confirmed integration incompatibility, not a reproduced live login outage; no sign-in/browser request was executed. The fix must use the pinned Better Auth server API and force authoritative DB validation (`disableCookieCache: true`) for sensitive operations.
- **P2 trusted-origin hygiene remains open:** `packages/auth/src/better-auth.ts` still includes `http://localhost:3002` and `https://ai.campusloop.space` in `trustedOrigins` unconditionally. Production origins must be exact, operator-verified HTTPS origins.
- **Other whole-project blockers revalidated:** migration 0005/0006 duplicate DDL; missing 0005 Drizzle snapshot ancestry; unsafe populated-database NOT NULL backfills; main branch unprotected; exact-one membership gaps across session/MCP/API-key/OAuth resolvers; non-atomic workspace creation and signup provisioning; API-key quota/lookup uniqueness; MCP protocol/pre-auth throttling/typed-error gaps; OAuth consent-generation and refresh races; Nango canonical connection ownership; approval primitives not wired to real idempotent executors; no native durable tenant-bound LangGraph saver; excerpt-only reasoning and missing citation/retrieval evaluations; journal-only privacy export and HTTP 501 purge; process-local connector/workflow state; synthetic document-worker paths; incomplete observability and deployment evidence.
- **GitHub release evidence at audited SHA:** branch metadata reports `protected: false`; repository rulesets = 0; combined status = `pending` with 0 status entries; exact-head check-runs = 0; exact-head Actions runs = 0. No successful current-main CI is established.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3. Bun, Docker, and psql are unavailable; no local checkout exists; shell GitHub DNS resolution fails. No database/provider or deployment was used.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, invitation/auth regression tests, PostgreSQL migration/uniqueness/concurrency tests, Better Auth/browser integration, checkpoint authorization/restart, MCP interoperability, provider/workflow recovery, Docker reproducibility, and deployment smoke tests are **NOT RUN**. Source inspection and documentation checks are not repository test passes.
- **Library inventory:** 18 `package.json` manifests (16 app/package workspaces, root, and one standalone skill template); 17 Bun lockfile workspace records (root plus 16 workspaces); 612 resolved lockfile entries; 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external); 10 unique direct development dependencies across root/workspaces (13 including the standalone template); 8 Python requirements. Next.js/React, Better Auth, Drizzle/Neon, LangGraph JS, Trigger.dev, AWS S3/R2, Zod, FastAPI/Pydantic, Docling, BlockNote, Mantine, and Radix are declared and imported but only partially end-to-end integrated; tests were not executed and none is production verified. `@langchain/core` is declared, but direct model-backed use is not established in the inspected agent source; `@langchain/langgraph` is used. Planned-but-absent: official MCP SDK v2, OpenUI Lang (proposed ADR-0018), CopilotKit, assistant-ui, official Composio/Nango/Supermemory SDKs, direct Sentry, direct Playwright/Stagehand, and unified `@debo/ai`. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local step cache/compensation, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic extraction/provenance, worker placeholders, and memory-consolidation no-op are not complete production integrations. **Have all listed libraries been completely utilized? No.**
- **Canonical checklist:** top-level product requirements remain **20 [x], 0 [v], 134 [ ], 0 [!], 0 [~] = 154**; one nested `[x]` subtask is excluded. No verification credit is granted.
- **Estimates:** whole-project implementation **7.53–8.18%** (20/154 = 12.99% raw implemented-unverified, weighted at 58–63% because of incomplete authorization, lifecycle, adapter, and runtime evidence); production readiness **0–0.005%** (zero verified requirements, unresolved P0 migration/release controls, incomplete auth/tenant enforcement, and no successful exact-head CI/deployment evidence). These are engineering estimates, not measured metrics.
- **Changes this round:** documentation/specification/planning-only. No application source, SQL migration, package manifest, lockfile, secret, live database/provider, or deployment changed. No repository test/build/CI pass is claimed.

---

## 2026-11-02 — Audit round 36: exact-one membership across every credential resolver

- **Live Git review first:** `refs/heads/main` was confirmed at `2affc1f068b8ff56073581407dd8007f760759db`; the prior round-35 final ref is identical (0 ahead/0 behind). Compared implementation baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713` with audited main: **19 commits ahead, 0 behind**. Reviewed the ten newest commit diffs. They are audit/status/planning/contract documentation changes; the full comparison contains no application runtime source, package-manifest, or lockfile change.
- **P1 scope expansion — duplicate membership rows can make multiple credential resolvers choose an arbitrary role:** round 35 identified the active-session resolver's unordered `.limit(1)`. Fresh source review shows the same cardinality assumption in `createMcpAuthResolver()` (`packages/auth/src/resolver.ts`), `DeboApiKeyService.verifyApiKey()` (`packages/auth/src/api-keys.ts`), and `OAuthTokenService.issueTokens()`, `refreshTokens()`, and `verifyAccessToken()` (`packages/auth/src/oauth/token-service.ts`). These paths derive the effective `TenantContext.role` from the first matching `workspace_members` row. The current Drizzle schema and migration snapshots contain only non-unique user/workspace indexes; `docs/data-model/entities.md` requires a unique compound index on `(workspace_id,user_id)`. If duplicate rows with conflicting roles exist, browser-session, MCP, API-key, and OAuth authorization can depend on an unordered row.
- **Exposure qualification:** this is a source-confirmed conditional authorization-integrity defect, not a reproduced production exploit. No live database was queried, no duplicate rows were observed, and no privilege escalation was reproduced. The existing workspace-switch path is stronger: it fetches up to two memberships and the final session UPDATE requires exactly one. Preserve that behavior.
- **Regression-test gap:** the session test still asserts a query limit of one. MCP, API-key, and OAuth tests exercise single-row fixtures and do not prove duplicate-role denial. The schema test/migration also does not establish the required compound unique constraint.
- **Required remediation:** reconcile existing duplicate rows before adding `UNIQUE(workspace_id,user_id)`; use one shared canonical membership resolver or equivalent per-path guards that fail closed for zero or more than one row before deriving role; update session, MCP, API-key and OAuth tests with valid-single, missing and conflicting-duplicate cases; add PostgreSQL uniqueness and concurrent-write tests. Do not weaken owner/admin/role, scope, CSRF, origin, or tenant checks. No dependency or new ADR is required.
- **Related existing blockers remain distinct:** checkpoint membership still has the documented `workspaces.owner_id` fallback; workspace creation still separates workspace and owner-membership inserts; Better Auth still compares the complete signed cookie value to the raw stored token. These were not re-counted as new findings.
- **GitHub release evidence at audited SHA:** combined status is `pending` with zero status entries; exact-head check-runs = 0; Actions workflow runs = 0; repository rulesets = 0. The branch-protection detail endpoint returned HTTP 403 (`Resource not accessible by integration`), so this run cannot independently verify the current protection flag or required-check configuration. Do not carry forward a prior `protected: false` statement as newly verified evidence.
- **Runtime:** Node.js v22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3. Bun, Docker and psql are unavailable; no local repository checkout is present; `git ls-remote` fails because shell DNS cannot resolve github.com.
- **Gates:** `bun install --frozen-lockfile`, `bun run test`, `bun run test:python`, `bun run typecheck`, `bun run lint`, `bun run build`, duplicate-membership resolver tests, PostgreSQL migration/uniqueness/concurrency tests, Better Auth/browser integration, checkpoint authorization/restart, MCP interoperability, provider/workflow recovery, Docker reproducibility and deployment smoke tests are **NOT RUN**. Source inspection is not a repository test pass. No live database/provider or deployment was used.
- **Library inventory (manifests/lockfile unchanged):** 18 `package.json` manifests (17 Bun workspaces plus one standalone skill template), 17 workspace records, 612 resolved lockfile entries, 43 unique direct runtime dependencies (13 internal `@debo/*`, 30 external), 10 unique direct development dependencies across root/workspaces (13 including the standalone template), and 8 Python requirements. Next.js/React, Better Auth, Drizzle/Neon, LangGraph JS, Trigger.dev, AWS S3/R2, Zod, FastAPI/Pydantic, Docling, BlockNote, Mantine and Radix are declared/imported but only partially end-to-end integrated; tests were not executed and none is production verified. LangChain Core is declared, but direct model-backed use is not established in the inspected agent source. Planned-but-absent: official MCP SDK v2, OpenUI Lang (proposed ADR-0018), CopilotKit, assistant-ui, official Composio/Nango/Supermemory SDKs, direct Sentry, direct Playwright/Stagehand, and unified `@debo/ai`. Custom MCP JSON-RPC, Neon snapshot checkpointer, Trigger.dev process-local cache/compensation wrapper, in-memory ConnectorRegistry, custom provider HTTP adapters, connector-sync simulation, heuristic extraction/provenance, worker placeholders and memory-consolidation no-op are not complete production integrations. **Have all listed libraries been completely utilized? No.**
- **Checklist:** canonical product region remains **20 [x], 0 [v], 134 [ ], 0 [!], 0 [~] = 154**. This round expands the existing exact-one-membership acceptance gate to all credential resolvers; it adds no duplicate checklist item and grants no verification credit.
- **Estimates:** whole-project implementation **8.57–9.09%** (20/154 = 12.99% raw implemented-unverified; confidence weighting reduced to 66–70% after finding the same arbitrary-role assumption in MCP, API-key and OAuth paths); production readiness **0–0.005%** (zero verified requirements, unresolved P0 migration/release controls, incomplete auth/tenant enforcement, and no successful exact-head CI/deployment evidence). Estimates, not measured metrics.
- **Changes this round:** documentation/specification-only reconciliation. No application source, SQL migration, package manifest, lockfile, secret, live database/provider, or deployment changed. No repository test/build/CI pass is claimed.


## Latest audit run — active-workspace role ambiguity and audit-ledger reconciliation (2026-11-02)

- Audited live main `6e1dedd9be853a0b4d077e39bd1f81d329dcf226`; the previous reported head is identical. Current main is 18 commits ahead/0 behind the application-runtime baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`. The ten newest diffs are documentation/status/planning changes; the full comparison has no runtime, manifest or lockfile changes (one Python test diff is blank-line-only).
- **NEW P1:** `DeboAuthMiddleware.resolveTenantContext()` uses unordered `.limit(1)` for an explicit active workspace and immediately derives the role from that row. The `workspace_members` schema has no unique `(workspace_id,user_id)` constraint. If duplicate rows with conflicting roles exist, the session resolver may select an arbitrary role. `workspace-switch` correctly uses `.limit(2)` and rejects duplicates, but this protected-route resolver does not.
- `packages/auth/tests/auth.test.ts` explicitly asserts a membership query limit of 1 for an active workspace and truncates fixtures to that limit, so conflicting duplicate roles are not tested. No live DB was queried and no duplicate row or privilege escalation was observed. Treat this as a source-confirmed conditional P1 pre-enable authorization defect, not a reproduced exploit.
- Required: query up to two matching memberships; deny zero and reject more than one before deriving role; reconcile existing duplicates and enforce a composite unique index; add conflicting-role regression and PostgreSQL uniqueness/concurrency tests. No dependency/ADR change.
- Round-34 workspace-create non-atomicity/quota race remains open. Better Auth signed-cookie mismatch, checkpoint owner-membership fallback, migration 0005/0006 and snapshot ancestry, branch protection, OAuth, MCP, approval executor, native LangGraph saver, model reasoning/evals, multi-store privacy, connector/worker/workflow durability blockers remain open.
- **Checklist correction:** product region before this run is 20 [x], 0 [v], 133 open = 153. Round 34's 21/154 included the `[x]` status-vocabulary legend outside the product region. Adding this gate gives 20 [x], 0 [v], 134 open = 154. No requirement verified.
- Library inventory: 18 manifests, 17 workspaces, 612 lock entries, 43 unique direct runtime dependencies (13 internal/30 external), 10 unique dev dependencies across root/workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.** Major frameworks are only partially integrated; tests were not executed; no major library is production verified. Planned-but-absent and custom adapters/simulations remain as recorded above.
- CI/release: `main` protected=false; required checks off; rulesets empty; exact-head check-runs 0; combined status entries 0/pending; PR-triggered exact-head workflow query 0; Actions history 283 with latest returned failure on old SHA dated 2026-09-24. Current-main CI success not established.
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun/Docker/psql/local checkout unavailable; shell DNS fails; Docling absent.
- Required install/test/test:python/typecheck/lint/build, duplicate-membership/role, PostgreSQL migration/concurrency, Better Auth/browser, checkpoint, MCP, provider/workflow, Docker and deployment gates NOT RUN. No live DB/provider or deployment.
- Estimates: implementation **8.83–9.48%**; production readiness **0–0.01%**. No verification credit.

---

## Latest audit run — workspace creation atomicity and quota reservation (2026-11-02)

- Audited exact live source main `43675974e59aa49c2272842bef789a4146f7e2a1`; reviewed ten recent commit diffs and compared 17 commits since application baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713` (0 behind). No runtime source, package manifest or lockfile changed.
- **NEW P1:** `DeboWorkspaceService.createWorkspace()` performs owner-workspace count/check, workspace INSERT, and owner-membership INSERT as separate statements. A failed second INSERT leaves an invisible owner-linked workspace that still consumes quota; concurrent creates can exceed the free-plan limit of three. The exposed `POST /api/workspaces` route uses this path. This is distinct from the existing Better Auth signup provisioning hook.
- Required: one Neon-compatible atomic statement/CTE or proven transaction that serializes quota reservation and creates workspace plus exactly one owner membership; test second-insert failure rollback and concurrent creates at the cap. No database or concurrency test was run.
- Existing P0/P1 auth, migration, tenant, checkpoint, approval, LangGraph, reasoning/evaluation, privacy, connector, worker and CI blockers remain open.
- Product checklist count: **21 implemented-unverified, 0 verified, 133 open, 0 blocked, 0 superseded = 154**.
- Library inventory: 18 manifests, 17 Bun workspaces, 612 lockfile entries, 43 direct runtime dependencies (13 internal/30 external), 10 unique direct dev dependencies across root/workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun/Docker/psql/local checkout unavailable; shell DNS fails; Docling absent.
- CI/release: main protected=false, required checks off, rulesets empty, exact-head check-runs 0, combined status entries 0/pending, Actions history 283 with latest returned failure on an old SHA dated 2026-09-24.
- Required install/test/test:python/typecheck/lint/build, PostgreSQL/concurrency, browser/security, MCP, provider/workflow, Docker and deployment gates NOT RUN. Source inspection is not a repository test pass.
- Estimates: implementation **9.27–9.95%**; production readiness **0–0.01%**. No verification credit.

---

## Latest audit run — checkpoint membership and planning-registry integrity (2026-11-02)

- Audited live main SHA `6eb7347720dc30755a3d1eb03928b673a967e7d6`; reviewed ten recent commit diffs and compared 15 commits since application-runtime baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713` (0 behind). No application runtime, package manifest or lockfile changes in that range.
- **NEW P1:** `NeonAgentCheckpointer.currentMembershipPredicate()` accepts `workspaces.owner_id = userId` even without a current `workspace_members` row. The checkpoint unit test explicitly expects `owner_id`, contradicting the security spec, agent-state contract, ADR-0015 membership hierarchy and WorkspaceMember lifecycle. The graph remains fail-closed in production until a native durable LangGraph saver exists; no production exposure or DB test was established.
- **NEW P2:** `TASKS.yaml` is a stale 2026-10-04 registry: DEBO-0008/0009 IDs conflict with different canonical BACKLOG tickets, and 15/17 entries say `verified` despite unmet DoD criteria and null commit/PR fields. BACKLOG.md is canonical. The YAML is marked legacy/non-authoritative until remapped; no IDs were renumbered.
- **Checklist count correction:** excluding status legend and audit-log checkboxes, the canonical requirement region was 20 [x], 0 [v], 130 [ ], 0 [!], 0 [~] = 150 before this round. Round 31 accidentally counted the legend's [x]. Two new open gates yield **20 [x], 0 [v], 132 [ ], 0 [!], 0 [~] = 152**.
- Library inventory: 18 manifests, 17 Bun workspaces, 612 resolved lockfile entries, 43 unique runtime dependencies (13 internal/30 external), 10 direct development dependencies across root/workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun/Docker/psql/local checkout unavailable; shell GitHub DNS fails; Docling/docling-core unavailable.
- CI/release: main metadata says protected=false, required status enforcement off; rulesets empty; exact-head check-runs/status entries/Actions runs are zero. Current-main CI success not established.
- Required install/test/test:python/typecheck/lint/build, PostgreSQL, Better Auth/browser, checkpoint membership/restart, MCP, provider/workflow, Docker and deployment gates NOT RUN. Documentation/source assertions are not repository test passes.
- Estimates: implementation **8.9–9.6%**; production readiness **0–0.01%**. No verification credit.


## Latest audit run — Better Auth signed session-cookie verification (2026-11-02)

- Audited live main SHA `c83fe947baeb0a97d1f4f8da5f65b08cc4a056a3`; inspected the ten newest commit diffs and compared 13 commits since application baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713` (0 behind). The full comparison contains only status/audit/checklist/worker-contract documentation and one blank-line-only Python test change; no application runtime, package manifest or lockfile changes.
- **NEW P1:** Better Auth 1.7.7 signs the primary `session_token` cookie via `ctx.setSignedCookie()`; its own `getSession` route verifies/unpacks it via `ctx.getSignedCookie()` before DB lookup. Debo's `resolveSessionIdentity()` only URL-decodes the complete cookie value and compares it directly with raw `user_sessions.token`. It never verifies/unpacks the signature. The current unit fixture uses an unsigned literal raw token, not an actual Better Auth `Set-Cookie`. Browser-session protected routes are therefore expected to reject normal signed cookies; no live request was executed.
- Affected paths include journal, chat, workspace, agent UI-action and privacy routes using `resolveTenantContext()`, plus workspace switching using `resolveSessionIdentity()`.
- Required: use the pinned Better Auth server API to validate the signed cookie, then independently resolve current canonical membership/role. Add actual sign-in `Set-Cookie` to protected-route integration tests, plus tampered/invalid/expired/revoked cookie cases. Do not trust cookie presence or disable origin/CSRF controls.
- No auth bypass or production outage was reproduced; source compatibility defect confirmed. No DB/provider was accessed.
- Checklist product count after this gate: 21 implemented-unverified, 0 verified, 130 open, 0 blocked, 0 superseded = 151.
- Library inventory unchanged: 18 manifests, 17 Bun workspaces, 612 lock entries, 43 direct runtime dependencies (13 internal/30 external), 10 direct development dependencies across root/workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable; shell GitHub DNS fails.
- Exact-head check-runs 0; combined statuses 0/pending; Actions runs query returned 0; rulesets empty; branch-protection read 403. Current-main CI success and current branch protection are not established.
- Required install/test/typecheck/lint/build, PostgreSQL, Better Auth/browser, MCP, provider/workflow, Docker and deployment gates NOT RUN.
- Estimates: implementation 9.4–10.2%; production readiness 0–0.01%. No verification credit; no application code/dependency/database/provider/deployment changes.

## Latest audit run — Better Auth production trusted-origin allowlist (2026-11-01)

- Audited exact live main SHA c2d8fa266f652662ec2f42cf363f2ccf077c35eb; compared 12 commits since application baseline f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713. No application runtime, package manifest, or lockfile changes; latest commits are audit/status/contract updates plus a blank-line-only test change.
- NEW P2: createDeboAuth() unconditionally trusts http://localhost:3002, including when NODE_ENV=production. Production validates BETTER_AUTH_URL but does not filter the trusted-origin list. Extra BETTER_AUTH_TRUSTED_ORIGINS entries are appended without environment-specific validation. Better Auth uses this allowlist for CSRF origin and redirect/callback validation; official guidance says localhost must not remain in a production instance.
- Not a reproduced exploit: no browser/redirect request was executed and no production deployment was tested. The auth tests cover secret strength but no trusted-origin production assertion.
- Required: localhost/loopback only in development/test; production exact verified HTTPS origins only; validate environment-supplied origins; test CSRF and callback/redirect rejection. Review the continuing need/control of https://ai.campusloop.space.
- Canonical product count after this gate: 21 implemented-unverified, 0 verified, 129 open, 0 blocked, 0 superseded = 150.
- Library inventory unchanged: 18 manifests, 17 Bun workspaces, 612 lock entries, 43 direct runtime dependencies (13 internal/30 external), 10 direct development dependencies across root/workspaces (13 including standalone template), 8 Python requirements. Have all listed libraries been completely utilized? No.
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable; shell GitHub DNS fails.
- Required install/test/typecheck/lint/build, PostgreSQL, MCP/browser/security, provider/workflow, Docker and deployment gates NOT RUN. Exact-head checks/statuses and PR-triggered runs are empty; Actions history has 283 runs with latest returned main push failure #75 on old SHA dated 2026-09-24. Rulesets empty; branch-protection read 403 (last available metadata protected:false).
- Estimates: implementation 9.5–10.2%; production readiness 0–0.01%. No verification credit; no application code, dependencies, DB/provider or deployment changed.

## Latest audit run — Nango sync connection identity binding (2026-11-01)

- Audited exact live main SHA 5fe71828f09e172b68490e2fc14fb55127997809; inspected ten recent commits/diffs and re-read connector ADR/spec/contract/research, source, tests, project status and prior operational audit.
- **NEW P1:** NangoConnector.sync() receives a Debo connectionId but forwards it directly as Nango's provider Connection-Id. It does not resolve the canonical connection, enforce exact workspace/user ownership, verify CONNECTED, or load the stored externalAccountId. The raw adapter is exposed by ConnectorRegistry.getSyncConnector() without a tenant-aware wrapper. Returned records are tagged with the caller workspace. The connector test currently asserts a con_-shaped value is forwarded to Nango. This contradicts docs/contracts/connector-provider.md and ADR-0008's connector boundary.
- **Not a reproduced incident:** the worker connector-sync task still returns a fixed count of 12 and does not call Nango; production worker execution remains fail-closed. No live provider or tenant data was accessed. Fix before enabling sync.
- Required: resolve internal ID against canonical Neon connection and exact (workspaceId,userId), verify current membership/status, pass stored externalAccountId, validate provider markers, and test cross-user/cross-workspace/revoked/forged-ID no-dispatch cases.
- Checklist product count: 21 implemented-unverified, 0 verified, 128 open, 0 blocked, 0 superseded = 149.
- Library inventory unchanged: 18 manifests, 17 Bun workspaces, 612 lock entries, 43 direct runtime dependencies (13 internal/30 external), 10 dev dependencies across workspaces (13 including standalone template), 8 Python requirements. Have all listed libraries been completely utilized? No.
- Runtime gates unavailable: Bun, Docker, psql and local checkout; GitHub DNS fails in shell. Install/test/test:python/typecheck/lint/build, DB, browser/security, provider/workflow and deployment gates NOT RUN.
- Estimates: implementation 9.4–10.1%; production readiness 0–0.01%. No verification credit.

## Latest audit run — MCP authentication error classification (2026-11-01)

- Audited exact live main SHA 0d44e77630a1ff0845d819723b548e698c328b97; compare against main was identical. Reviewed 10 newest commits/diffs; no application runtime or dependency/lockfile changes.
- **New P2:** createMcpAuthResolver swallows all errors from canonical membership lookup and first-party API-key verification. verifyApiKey throws typed 429 RateLimitError on quota exhaustion and can surface database errors; the MCP handler maps thrown resolver failures to generic 503 but maps null to generic 401. Quota exhaustion and DB outages therefore appear as invalid credentials. Fail-closed; no bypass or incident reproduced.
- Required: preserve generic 401 for invalid/expired/revoked credentials, generic 403 for forbidden capabilities, 429 plus bounded Retry-After for quota exhaustion, and generic 503 for database/infrastructure failures. Never expose raw exception details or credentials. Add resolver-to-HTTP tests for each path.
- Round 26's pre-authentication DB-throttling finding remains separate and open.
- Revalidated: approval primitives exist but no executor/resume; no native LangGraph saver; excerpt-only reasoning; journal-only export and HTTP 501 purge; migration 0005/0006 conflict and missing 0005 snapshot; missing membership uniqueness; process-local connector/Trigger state; worker placeholders; custom MCP protocol mismatch.
- Release controls: branch object protected: false, rulesets empty; exact-head check-runs 0; combined status pending with 0 entries. Build/test workflow is configured for push/PR to main, but no run exists for this head. Actions history: 283 runs; latest returned main push run #75 failed on old SHA a0272adea567616c65e63d97d9e495fd597b0e2a on 2026-09-24. Current-main CI success not established.
- Checklist correction: pre-round-26 product section was 21 [x], 0 [v], 118 [ ] = 139; post-round-26 was 21 [x], 0 [v], 126 [ ] = 147. The previous round-26 note incorrectly reported 20 implemented items. Adding this gate gives 21 [x], 0 [v], 127 [ ] = 148.
- Library inventory unchanged: 18 manifests, 17 Bun workspaces, 612 lockfile entries, 43 direct runtime dependencies (13 internal, 30 external), 10 direct dev dependencies across root/workspaces (13 including standalone template), 8 Python requirements. Major libraries remain partial/unverified; planned-but-absent and custom adapters are listed in the operational audit. Have all listed libraries been completely utilized? No.
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable.
- Required install/test/typecheck/lint/build, PostgreSQL, MCP/browser/security, provider/workflow, Docker and deployment gates NOT RUN.
- Estimates: implementation 9.6–10.4%; production readiness 0–0.01%. No verification credit.
- Documentation-only update; no application/dependency/DB/provider/deployment change and no test/build/CI pass claimed.
## Latest audit run — MCP pre-authentication database-load boundary and checklist reconciliation (2026-11-01)

- Audited exact live main SHA `0483028850dc69a358d8e1e0e5c28516a82ece74`; reviewed nine commits since application-runtime baseline `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`. No application runtime source changed.
- **New P2:** MCP authenticates before calling its per-identity limiter. Random invalid `debo_live_` credentials still trigger SHA-256 plus a Neon `api_keys.key` lookup; valid keys perform more DB admission/membership work before the MCP limiter. The in-process limiter cannot throttle unauthenticated attempts. Source-confirmed ordering; no production incident/load test reproduced.
- Edge rate-limit configuration and origin/tunnel isolation are not verifiable from this repository/integration. The Wrangler config has no rate-limit binding. Do not infer external Cloudflare dashboard rules are absent; verify them before production.
- Required: trusted pre-auth source-IP/connection throttle before DB-backed credential resolution; no trust in caller-supplied forwarding headers; verify origin is tunnel-only; retain shared per-identity limits and test invalid/valid credential floods, proxy spoofing and multiple instances.
- **Checklist reconciliation:** product region was 21 [x], 0 [v], 118 [ ], 0 [!], 0 [~] = 139, not the previous summary's 21 [x], 125 [ ] = 146. Integrated seven previously logged but missing gates (Trigger retry-aware compensation; worker placeholders; API-key unique lookup; migration 0005/0006; no-extractable-content; whitespace-free worker secret; parser error redaction) and split MCP pre-auth vs shared identity throttling. Canonical product count is now **21 [x], 0 [v], 126 [ ], 0 [!], 0 [~] = 147**.
- Main remains unprotected; exact-head check-runs 0, combined status pending with zero entries, Actions runs total_count 0, rulesets empty.
- Library inventory unchanged: 18 manifests, 17 workspaces, 612 lockfile entries, 43 direct runtime dependencies, 10 direct dev dependencies across workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling/docling-core unavailable.
- Required install/test/typecheck/lint/build, PostgreSQL, MCP/browser/security/provider/workflow, Docker and deployment gates NOT RUN.
- Estimates: implementation **9.7–10.4%**; production readiness **0–0.01%**. No verification credit.
- Documentation-only synchronization; no application/dependency/database/provider/deployment changes and no tests/build/CI pass claimed.

## Latest audit run — Trigger.dev retry/compensation semantics (2026-11-01)

- Audited exact source main SHA `b7176fc1c4d56c48fe83b12a873d6db331044603`; inspected eight recent commits/diffs. Application implementation remains `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`.
- **New P2:** `packages/workflows/src/trigger.ts` executes all registered compensations on every thrown error, then rethrows into Trigger.dev's configured retry policy. The normative workflow spec requires compensation for non-retryable failures. Compensation failures are logged/swallowed, allowing retry with uncertain partial state. Source-confirmed mismatch; no production incident reproduced.
- The existing process-local Trigger `runStep` cache remains a separate open blocker and is not duplicated. The in-memory TaskExecutor's retry/compensation loop is not proof of Trigger adapter correctness.
- Production worker still fails closed without a durable executor. No production Trigger task registration or deployed exposure was established. Existing wrapper test covers success/workspace guard only; retry/compensation/restart cases were not executed.
- Required fix: verify current Trigger.dev 4.x retry/error API, compensate only after terminal failure, make compensation durable/idempotent/observable, and fail safely on cleanup failure. Test retry, terminal failure, cleanup failure, duplicate delivery and restart.
- Revalidated P0 migrations 0005/0006, unprotected main, tenant membership/lifecycle gaps, MCP mismatch, incomplete approval executor, native LangGraph saver, model/evaluation, multi-store privacy and document-worker blockers.
- Library inventory: 18 package manifests, 17 workspace records, 612 lockfile entries, 43 direct runtime dependencies (13 internal, 30 external), 10 direct development dependencies across workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable.
- CI: main unprotected, required checks off, rulesets empty; exact-head check-runs/statuses/Actions runs are zero. Historical main Actions query returned 283 runs; latest returned run is a failure on old SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` from 2026-09-24. Current-main CI success not established.
- Gates: frozen install, TypeScript/Python tests, typecheck, lint, build, PostgreSQL, Trigger retry/recovery, MCP, browser/security, provider/workflow, Docker and deployment NOT RUN.
- Checklist: **21 [x], 0 [v], 125 [ ], 0 [!], 0 [~] = 146**.
- Estimates: implementation **9.6–10.4%**; production readiness **0–0.01%**.
- Documentation-only audit synchronization; no application/dependency/DB/provider/deployment change and no test/build/CI pass claimed.

### New open acceptance gate

- [ ] Make the Trigger.dev adapter compensation policy match `docs/specs/workflow-spec.md`: do not compensate on retryable failures before the platform retry; use current supported Trigger.dev 4.x retry/error semantics to identify terminal failure; persist compensation execution/idempotency and surface cleanup failures rather than logging and swallowing them. Test transient retry, terminal failure, compensation failure, duplicate delivery and process restart with side-effect fixtures. Keep production workflow execution fail-closed until durable steps and recovery are verified.

## Latest audit run — worker task placeholder and false-completion audit (2026-11-01)

- Audited exact source main SHA 03adfa80908555968d31a21d26c21a76ab9ce5ec; inspected eight recent commit diffs. Latest application implementation remains f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713.
- **New P2:** document-process.ts fabricates extracted text when Markdown is absent, indexes it, and hardcodes one page without R2/Docling/provenance. ingest-source.ts returns QUEUED_FOR_PARSING without actually dispatching parsing when no initial content exists. memory-consolidation.ts reports every searched memory as consolidated without performing a consolidation. These are development/test task stubs; production worker currently fails closed because its executor is null outside development/test. Do not promote/count these as production integrations.
- Existing connector-sync fixed-count simulation and Docling heuristic/provenance gaps were already recorded; no duplicate gates added.
- Required fix: authentic R2/source validation, real Docling dispatch, canonical Neon source/chunk/outbox persistence, durable Trigger.dev idempotency/recovery, actual memory consolidation and truthful counters.
- Revalidated P0 migrations 0005/0006, main protection disabled, lifecycle/role gaps, duplicate membership ambiguity, MCP protocol mismatch, approval executor, native LangGraph saver, model reasoning/evals, privacy export/erasure and document-worker boundaries.
- Library inventory: 18 package manifests (17 workspaces + standalone template), 17 workspace records, 612 lockfile entries, 43 unique direct runtime dependencies (13 internal, 30 external), 10 direct development dependencies across workspaces (13 including standalone template), 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest available; FastAPI/Pydantic/pypdf/httpx/multipart installed; Docling absent; Bun/Docker/psql/local checkout unavailable.
- CI: main unprotected, required status enforcement off, rulesets empty; exact-head statuses and PR-triggered runs empty; repository Actions runs endpoint returned total_count 0. Current-main CI success not established.
- Gates: frozen install, TS/Python tests, typecheck, lint, build, PostgreSQL, MCP, browser/security, provider/workflow recovery, Docker and deployment tests NOT RUN.
- Checklist: 21 [x], 0 [v], 124 [ ], 0 [!], 0 [~] = 145.
- Estimates: implementation 9.7–10.4%; production readiness 0–0.01%.
- No application code, dependencies, database/provider or deployment changed; no tests/build/CI pass claimed.

### New open acceptance gate

- [ ] Replace worker task placeholders with real source-grounded durable processing: no synthetic Markdown fallback or hardcoded page count; verify workspace-bound source metadata and exact R2 object before parsing; dispatch Docling through a durable accepted Trigger.dev task; persist canonical Neon source/chunk/provenance plus an outbox; do not return QUEUED_FOR_PARSING without a durable enqueue; implement real memory consolidation and truthful counters; prove idempotent retries, restart recovery, provider failure handling and cross-tenant isolation. Keep production worker fail-closed until these gates pass.

## Latest audit run — identity lifecycle and authorization-model reconciliation (2026-11-01)

- Audited exact source main SHA `ea0f8d39d162de978df95c112c76faef99b277d0`; inspected eight recent commit diffs before source review. Latest application implementation remains `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`.
- **New P1:** domain entity lifecycle requires User ACTIVE/SUSPENDED/DELETED, Workspace PROVISIONING/ACTIVE/SUSPENDED/DELETED, and WorkspaceMember INVITED/ACTIVE/REVOKED with soft-delete/revocation, but the current Drizzle schemas have no corresponding state/deletion fields and auth paths do not enforce them. Add a safe state migration, transition/audit rules and canonical active-state checks across session/API-key/OAuth/MCP/workers.
- **New P2:** role vocabulary conflicts: DB schema, permissions and security spec include guest; accepted ADR-0015 and domain entity spec omit guest. Reconcile canonical role set and grant matrix before changing auth behavior.
- **Policy ambiguity:** Better Auth explicitly sets requireEmailVerification=false; the entity spec requires an email-verified flag but does not clearly state whether unverified users must be denied sessions. Better Auth has no verification delivery callback configured. Decide/document policy; this is not classified as a confirmed violation.
- **Deduplication:** MCP 2026-07-28 mismatch was already recorded 2026-10-30 and remains open; journal/Supermemory dual-write and signup provisioning gaps are also already documented. No duplicate checklist items were added for them.
- **Revalidated:** P0 migrations 0005/0006; membership uniqueness/ambiguous lookups; API-key quota not atomic; approval ledger primitives exist but are not wired to real executor; no native durable LangGraph saver; deterministic excerpt reasoning; Trigger local cache; in-memory connector registry; incomplete privacy export and HTTP 501 purge; document-worker auth/provenance gaps.
- **Library inventory:** 18 package manifests, 17 Bun workspace records, 612 resolved lockfile entries, 43 direct runtime dependencies (13 internal, 30 external), 10 direct development dependencies, 8 Python requirements. OpenTelemetry/LangSmith are transitive-only in the lockfile; Sentry is absent. Have all listed libraries been completely utilized? **No.**
- **Runtime:** Node 22.16.0, Python 3.13.5, pytest 9.0.2; Bun 1.4.2, Docker, psql, local checkout and Docling unavailable.
- **CI:** main unprotected; required status enforcement off; rulesets empty; exact-head check-runs 0; combined status pending with zero entries; Actions runs total_count 0. Current-main CI success not established.
- **Gates:** all repository install/test/typecheck/lint/build, PostgreSQL, MCP interoperability, browser/security, provider/workflow, Docker and deployment gates NOT RUN. No live DB/provider or deployment.
- **Checklist:** **21 [x], 0 [v], 123 [ ], 0 [!], 0 [~] = 144**.
- **Estimates:** implementation **9.8–10.5%**; production readiness **0–0.01%**.
- **Changes:** documentation-only; no application/dependency/DB/provider/deployment changes and no test/build/CI pass claimed.

### New open acceptance gates

- [ ] Implement canonical User, Workspace and WorkspaceMember lifecycle states from `docs/data-model/entities.md`; add safe migration/backfill, audit transitions, soft-delete/revocation semantics and enforce active state in session, API-key, OAuth, MCP and worker authorization. Test stale credentials and in-flight work after suspension/revocation.
- [ ] Reconcile the canonical role enum and grant matrix across ADR-0015, domain entities, security spec, Drizzle schema, TypeScript types and `@debo/permissions`; explicitly decide whether `guest` is a supported role and document read/write/admin boundaries before changing role behavior.

## Latest audit run — API-key credential uniqueness and migration backfill review (2026-11-01)

- Audited source main SHA b85818ed2564d7579fbb020a311da1268ec45d66; inspected eight recent commit diffs and current migration/schema/auth source.
- **New P2:** migration 0006 drops unique api_keys_key_hash_unique, then adds only a non-unique index on api_keys.key; current API-key verification queries key with LIMIT 1. Preserve a unique constraint/index on the actual lookup column after safe backfill.
- Refined P0 migration remediation: api_keys.key = api_keys.key_hash and reference_id = user_id are safe deterministic backfills supported by current service code; validate before NOT NULL/unique enforcement. Legacy session tokens cannot be reconstructed from hashes; revoke/delete legacy sessions and require re-authentication rather than copying hashes into plaintext token fields.
- **Correction:** Better Auth's canonical session schema uses a unique raw token; current security spec's explicit hash-only rule covers OAuth codes/access/refresh tokens and client secrets, not Better Auth session tokens. Prior round-21 description of this as a confirmed hash-at-rest policy violation was overstated. Keep session tokens sensitive; resolve any stronger at-rest requirement explicitly.
- Latent pre-enable gate: Better Auth account token fields are plaintext by default, but current config has no external social provider or account-token encryption hooks. Encrypt account tokens before enabling social/SSO providers.
- Revalidated P0 duplicate consent DDL and missing snapshot ancestry; no PostgreSQL migration was run.
- Library inventory: 17 manifests/workspace records, 612 lockfile entries, 43 direct runtime dependencies (13 internal, 30 external), 10 direct development dependencies, 8 Python requirements. Have all listed libraries been completely utilized? No.
- Main protection disabled; rulesets empty; exact-head checks/statuses/Actions runs returned zero. Current-main CI success not established.
- Runtime: Node 22.16.0, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable. Repository test/build/integration/deployment gates NOT RUN.
- Checklist: 21 [x], 0 [v], 121 [ ], 0 [!], 0 [~] = 142.
- Estimates: implementation 10.2–10.8%; production readiness 0–0.01%.

### New open acceptance gate

- [ ] Preserve unique API-key credential identity during migration: safely backfill key from legacy key_hash, validate duplicate/null hashes, enforce UNIQUE(key), and prove verification cannot resolve one digest to multiple workspace rows under PostgreSQL integration tests.

## Latest audit run — migration chain integrity (2026-11-01)

- Audited exact source main SHA `584384bbed910177a3da45a1bf0fec0805907bb1`; recent commits/diffs inspected before source review.
- **New P0:** journal applies migration 0005 before 0006, but 0006 repeats 0005's `oauth_tokens.consent_id` column, unique index and FK without idempotent guards. The current sequential migration chain therefore fails at 0006 after 0005. No DB migration was executed.
- **P0 populated-database hazard:** 0006 adds NOT NULL `api_keys.key`, `api_keys.reference_id`, and `user_sessions.token` without defaults/backfills; existing rows cannot satisfy these columns. The raw session-token column also conflicts with the hash-at-rest security requirement and current middleware reads plaintext token.
- Snapshot history omits `0005_snapshot.json`; 0006 snapshot points to the 0004 snapshot. Drizzle generation was not run.
- Revalidated: no composite workspace membership uniqueness; unordered MCP/OAuth membership lookups; approval ledger not wired to route/graph/executor; no native LangGraph saver; process-local Trigger step cache; in-memory connector registry; incomplete privacy export and HTTP 501 purge. OAuth authorization-code one-time consumption has a conditional atomic UPDATE; this does not prove the separate approval lifecycle.
- Main protection is disabled; rulesets empty; exact-head check-runs 0; combined status pending with zero entries; exact-head Actions runs 0. Current-main CI success not established.
- Library inventory: 17 Bun workspace records, 612 lockfile entries, 43 direct runtime dependencies (13 internal, 30 external), 10 direct development dependencies, 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2; Bun, Docker, psql, local checkout and Docling unavailable. All repository test/build/typecheck/lint/browser/database/provider/deployment gates NOT RUN.
- Checklist: **21 [x], 0 [v], 120 [ ], 0 [!], 0 [~] = 141**. One new open P0 migration gate; no verification credit.
- Estimates: implementation **10–11%** (21 × 0.70 / 141 = 10.4% weighted estimate); production readiness **0–0.01%**.

### New open acceptance gate

- [ ] Reconcile and repair migrations 0005/0006: remove duplicate consent column/index/FK DDL, provide explicit safe backfill/revocation for existing API-key/session rows, preserve session-token hash-at-rest, restore snapshot ancestry, and prove both clean-install and populated-database upgrades using the prescribed PostgreSQL/Drizzle tooling. Do not run against production data until reviewed and authorized.


## Latest audit run — document-worker completion and error-boundary correctness (2026-11-01)

- Audited source SHA `1652a6248573c3aeceb9023a77eac4314c778627`; no application change after `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`.
- **New P2:** whitespace-only text and zero-item Docling output can yield zero chunks while routes return `COMPLETED`; require typed `NO_EXTRACTABLE_CONTENT` and at least one non-empty, provenance-valid chunk.
- **New P2:** embedded whitespace passes the Python secret readiness validator but cannot be represented by the Bearer parser; readiness and auth must share a strict whitespace-free validator.
- **New P2:** both processing routes expose raw exception strings in HTTP errors; use sanitized codes/correlation IDs and redacted server-side diagnostics.
- Revalidated P1s: auth after FastAPI body parsing; Docling-to-heuristic fallback; synthetic provenance; coordinate normalization; text offsets/UTF-8; cross-language box schema.
- Canonical planning files are uppercase `ROADMAP.md`, `PHASES.md`, `BACKLOG.md`; previous lowercase path probes were non-canonical.
- Bun lockfile: 17 workspace records, 612 resolved packages, 43 direct runtime dependencies, 10 direct development dependencies, 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Runtime: Node 22.16.0, Python 3.13.5, pytest 9.0.2; Bun/Docker/psql/local checkout/Docling unavailable. Repository test/build/integration/deployment gates NOT RUN.
- Release controls: branch metadata `protected:false`; rulesets `[]`; exact-head checks/statuses/Actions runs returned zero. Current-main CI success not established.
- Product checklist: **21 [x], 0 [v], 119 [ ], 0 [!], 0 [~] = 140**. Three new open acceptance gates; no verification credit.
- Estimates: implementation **11–12%**; production readiness **0–0.01%**.

### New open acceptance gates

- [ ] Reject whitespace-only input and zero-chunk Docling/PDF results with typed `NO_EXTRACTABLE_CONTENT`; never return `COMPLETED` without a non-empty, provenance-valid chunk.
- [ ] Reject whitespace-bearing `DEBO_INTERNAL_AUTH_SECRET` values and use the same strict validator for readiness and Bearer authentication.
- [ ] Replace raw parser exception details in HTTP responses with stable sanitized error codes and correlation IDs; keep redacted diagnostics server-side.

## Latest audit run — document-worker authentication before body parsing (2026-11-01)

- Audited exact starting main SHA `d71ff9f2329979a8eae14d635605ac649d5f798b`; no application commit landed after the Docling resource-limit implementation `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`.
- **New P1:** FastAPI reads/decodes JSON or parses multipart forms before resolving route dependencies. The document worker puts `verify_bearer_token` in `Depends`, so unauthenticated requests can consume body/form parsing resources before authentication. Confirmed in official FastAPI 0.115.0 (declared minimum) and 0.128.2 (available runtime). Multipart upload spooling precedes the endpoint's bounded file read.
- Added a normative contract gate: enforce bearer auth at an outer ASGI boundary before body/form parsing, reject unauthorized bodies without consuming them, and count actual streamed bytes for JSON/multipart including framing. A route-level dependency and Pydantic field limit do not satisfy this.
- Exact-main check-runs, combined status entries and Actions runs are all zero. Main is unprotected, required status enforcement is off, and repository rulesets are empty. Latest returned main push run is Verify Debo #36023335869 on old SHA `a0272adea567616c65e63d97d9e495fd597b0e2a`, failed 2026-09-24.
- Product checklist: **21 [x], 0 [v], 116 [ ], 0 [!], 0 [~] = 137**. One new open acceptance gate; no verification credit.
- Library inventory: 18 manifests, 17 Bun workspace records, 612 lockfile entries, 43 direct runtime names, 13 direct development names, 8 Python requirements. **Have all listed libraries been completely utilized? No.**
- Estimates: implementation **11.5–12.5%**; production readiness **0–0.01%**. Repository tests/build/typecheck/lint, Python tests, DB/browser/provider/workflow and deployment gates remain NOT RUN.
- Documentation-only change; no application code or dependencies changed.


## Latest audit run — Docling conversion resource limits (2026-11-01)

- **Live main inspected first:** `refs/heads/main` was `da837fe123f1afb0c53927d5ad6502b058d0a7ad`; the four commits after the prior source baseline were reviewed and no parser change had landed.
- **P2 fix implemented:** `DocumentParser._parse_with_docling()` now passes `max_num_pages=self.MAX_PAGES` and `max_file_size=self.MAX_FILE_SIZE_BYTES` to Docling's `DocumentConverter.convert()`. The declared Docling minimum `2.140.0` exposes both parameters; the upstream v2.140.0 source signature and documentation were checked. This closes the successful-Docling-path gap where the 500-page ceiling was not forwarded to the converter.
- **Regression coverage authored:** a focused test injects a fake Docling module and asserts both limits are passed before conversion. This test is authored but was not run in the local environment. Existing pypdf/regex page checks remain in place.
- **Normative contract aligned:** the document-worker contract now requires the 500-page and 50 MiB limits to be passed into Docling conversion. The product checklist moves from 20 implemented-unverified to **21 [x], 0 [v], 109 [ ], 0 [!], 0 [~] = 130**. No item is marked verified.
- **Unresolved document-worker issues:** heuristic pypdf/regex extraction and synthetic bounding boxes remain unsuitable as verified production provenance; `/jobs/parse` remains HTTP 503 pending the SSRF-safe R2 download and durable artifact pipeline. Python dependency/image reproducibility remains open.
- **Runtime limitations:** Bun and Docker are unavailable; no local repository checkout or workspace dependencies exist. Docling is not installed in the local Python environment. The focused test, full Python suite, Bun install, TypeScript tests, typecheck, lint and build were not run locally. Implementation commit is `f761c5b4a068b902cc17fdfb4a0e65f6ff8a6713`. Its combined status has zero entries and the exact-commit workflow query returned no runs. The Actions branch history still shows the last main push run as #75 on older SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` (2026-09-24, failure); no successful current-main CI is established.
- **Whole-project blockers remain:** P0 migration 0005/0006 conflict; session/MCP/OAuth exact-one membership gaps; raw Better Auth session-token lookup; API-key quota race; non-atomic invitation/signup; OAuth consent-generation binding; durable connectors; complete approval/executor/idempotency path; native durable tenant-bound LangGraph saver; model-backed reasoning and citation evaluations; complete multi-store privacy export/erasure; production Trigger.dev integration.
- **Library inventory:** 17 Bun workspace records, 612 resolved lockfile packages, 43 unique direct runtime names (13 internal `@debo/*`, 30 external), 10 unique direct development names and 8 Python requirements. Major libraries are declared/imported but not all end-to-end integrated, tests-executed or production-verified. Planned-but-absent: official MCP SDK v2 (accepted ADR-0007), OpenUI Lang (proposed ADR-0018), CopilotKit, assistant-ui, official Composio/Nango/Supermemory SDKs, direct Sentry, direct Playwright/Stagehand and unified `@debo/ai`. Custom MCP JSON-RPC, Neon snapshot checkpointer, process-local Trigger cache, in-memory ConnectorRegistry, custom provider adapters, sync simulation and heuristic document parser are not complete production integrations. **Have all listed libraries been completely utilized? No.**
- **Estimates:** whole-project implementation completion **14–15%** (21 of 130 product requirements implemented-unverified; 16.2% raw checklist ratio discounted for partial integrations and unverified behavior); production readiness **0–0.01%** (zero verified checklist items, unresolved P0 migration and no successful exact-main CI/deployment evidence). Estimates, not measured metrics.

## 2026-10-31 — Audit round 15: connector ownership and provider identity hardening

- Reviewed live main/source commit `e9f3826ae5899f883d95478e64f077fef10567ec` (parent `5f799e3a66f3da192015fabdc125162aa87c982b`).
- Fixed mutable ConnectionRecord aliases, exact user-owner comparison, canonical provider-ID validation and Composio's internal-ID fallback. Added regression cases; tests are authored but NOT RUN because Bun/local checkout/workspace dependencies are unavailable.
- Marked the in-memory exact-owner guard and provider-ID mapping as implemented-unverified; durable Neon Connection persistence, restart/multi-instance behavior and provider sync remain open.
- Corrected the product-region baseline: **17 [x], 0 [v], 111 [ ], 0 [!], 0 [~] = 128** before this patch; now **19 [x], 0 [v], 109 [ ], 0 [!], 0 [~] = 128**. No item is verified.
- Estimates: implementation **13–14%**; production readiness **0–0.02%**. Library utilization: **No**.

---

## 2026-10-31 — Audit round 14: workspace membership and workflow identity

- Reviewed live main 43f26c6199d7442291d0c0b6dd82b3b49d0c5c97; application-source baseline remains 39f08c001d3baeadc5b6c38abb6d671527481cc9. Three commits after it are documentation-only.
- Added four open requirements covering unique workspace membership/atomic invitation, current inviter authorization and role-grant policy, explicit workflow actor identity, and shared/edge MCP rate limiting.
- Updated the branch-protection requirement with live evidence: main is unprotected and required checks are disabled.
- Product checklist now contains **17 [x], 0 [v], 111 [ ], 0 [!], 0 [~] = 128** substantive requirements. No verification credit added.
- Estimates: implementation **12–13%**; production readiness **0–0.03%**. Library utilization: **No**. Required repository gates remain NOT RUN.

---

## 2026-10-31 — Audit round 13: OAuth entity-ID contract recheck

- Reviewed live main `4d80df48738ff58d1d46696a392e7743cd1f8270`; current application-source baseline remains `39f08c0`. The two commits since that source baseline changed documentation only.
- New P2 contract finding: OAuth client, authorization-code, consent and token row primary keys use a prefix plus 32 hex characters from `generateRandomToken('', 16)`; `docs/specs/data-spec.md` requires prefixed 26-character ULIDs. Reconcile the normative ID rule with ADR-0019 and existing-row migration compatibility before changing IDs. Do not change raw bearer credential generation as part of this ID migration.
- Revalidated the open refresh-token consent-generation race and the separate consume/issue failure boundary. No PostgreSQL reproduction or code fix.
- Checklist count remains **17 [x], 0 [v], 107 [ ], 0 [!], 0 [~] = 124**; the existing ID-prefix/schema reconciliation item now calls out the OAuth rows. No requirement promoted to verified.
- Estimates: implementation **12.5–13.5%**; production readiness **0–0.05%**. Library utilization: **No**. All repository runtime gates **NOT RUN**.

---

## 2026-10-31 — Audit round 12: OAuth consent-generation race and checklist accounting correction

- Reviewed live main 5a59b1a06944a46fc5163e3a9a0c150efc7b5668; the only commit since application source 39f08c0 is documentation-only.
- Source review found a refresh-generation race: refreshTokens() checks the old consent ID before consuming the refresh token, but the conditional consume does not match that ID and issueTokens() re-resolves the current consent by tuple. A revoke/regrant between consume and replacement issuance can therefore let an in-flight old refresh token mint tokens under a new consent row. This violates the normative no-reactivation rule. Source-level only; not reproduced against PostgreSQL.
- Added two open requirements: bind authorization codes to their issuing consent generation, and bind refresh consumption/replacement issuance to the exact original consent ID with an adversarial PostgreSQL race test.
- Corrected checklist accounting: product task region was 17 [x], 0 [v], 105 [ ], 0 [!], 0 [~] = 122. The earlier 131 included nine per-run protocol checkboxes. With two new open OAuth requirements the actual product count is 17 [x], 0 [v], 107 [ ], 0 [!], 0 [~] = 124.
- Implementation estimate 13–14%; production readiness 0–0.05%. Library utilization: No. All repository runtime gates remain NOT RUN; see PROJECT_STATUS.md and the operational audit.

---
## 2026-10-31 — Audit round 11: OAuth state implemented-unverified; connector gaps added

- Reviewed live main `39f08c001d3baeadc5b6c38abb6d671527481cc9`. OAuth state enforcement is now present in GET/POST authorize and the consent page; six focused regression cases were authored but not executed. The requirement is `[x]`, never `[v]`, until CI/runtime evidence exists.
- Connector review found workspace-only ownership checks, process-local connection storage with no Neon connections table, incorrect internal/provider account-ID mapping in Composio, and a fixed-count sync simulation. Existing connector ownership item is now explicit about same-workspace different-user isolation; three additional open requirements cover durable storage, provider-ID mapping and real durable sync.
- **Substantive checklist counts (excluding five legend rows): 17 `[x]`, 0 `[v]`, 114 `[ ]`, 0 `[!]`, 0 `[~]` = 131.**
- Implementation estimate **12.5–13.5%**; production readiness **0–0.05%**. Library utilization: **No**. Repository test/build/CI/browser/PostgreSQL/deployment gates remain NOT RUN; see `PROJECT_STATUS.md` and the operational audit for exact environment and CI evidence.

---

## 2026-10-31 — Checklist count correction

- A post-write reparse excluded the five status-vocabulary legend rows. The actual checklist has **16 `[x]` implemented-unverified, 0 `[v]` verified, 112 `[ ]` open, 0 `[!]` blocked, and 0 `[~]` superseded = 128 status entries**.
- The immediately preceding audit note's `17 / 132` count mistakenly included the five legend rows; that count was incorrect and is superseded here. The implementation estimate remains **12–14%** (16/128 status entries, with partial items weighted conservatively); production readiness remains **0–0.1%** (0/128 verified).
- No source code or verification status changed.

---

## 2026-10-31 audit correction — Python reproducibility and OAuth state

- Audited main base: `853cbe4141c103c8df75daf7079a777b54a5920f`. The current application source baseline is `e6c7ba3`; no application code changed in this documentation round.
- New P1: Python worker dependencies are floating lower bounds with no committed Python lock/hash file; CI and Docker install directly from requirements. The base image tag and OS packages are also mutable/unpinned.
- New P2: the OAuth architecture requires mandatory independent state, while GET authorize and POST consent currently accept missing/empty state. The normative security spec now makes the non-empty state and round-trip requirement explicit; code/tests remain open.
- Reconciled the deployment spec's stale `apps/docs` target with the gateway-rendered docs architecture and marked Phase 0–16 planning as historical.
- Status count after the three new open gates below: **16 implemented-unverified, 0 verified, 112 open, 0 blocked, 0 superseded (128 total)**. Legend rows are excluded. No verification credit was added.

---

## Audit correction — migration 0006 is present but the ordered migration chain is not executable (2026-10-31)

- The prior 2026-10-27 schema-drift note is superseded in part: migration 0001 adds `users.email_verified` and `users.image`; migration 0006 creates `accounts`/`verifications` and adds Better Auth session/API-key fields.
- **Current P0 blocker:** the journal orders 0005 before 0006. Migration 0005 already adds `oauth_tokens.consent_id`, the consent tuple unique index, and the consent FK. Migration 0006 unconditionally adds the same column, FK and index again. The ordered chain therefore fails at the duplicate `consent_id` column on a clean sequential migration run. `0006_snapshot.json.prevId` points to 0004 and no 0005 snapshot exists while the journal includes 0005.
- **Upgrade hazard:** 0006 also adds `api_keys.key`, `api_keys.reference_id`, and `user_sessions.token` as NOT NULL without defaults/backfills. Populated-table upgrades fail; existing hashed session tokens cannot be reversed to raw tokens. Define explicit session invalidation and API-key backfill/rotation policy before applying.
- This is static SQL/journal inspection only. No PostgreSQL connection or migration execution occurred. Bun, Docker and a local checkout are unavailable; all test/build/typecheck/lint and database integration gates remain NOT RUN. No migration is marked verified.
- Current main at audit start: `a84e425c0c1ce8cf10f9362e5016df9007231659`. Implementation estimate **13–15%**; production readiness **0–0.002%**; library utilization: **No**. These are low-confidence estimates, not measured metrics.
- Re-evaluated code changes in `a84e425`: x-api-key reachability, empty-key normalization, awaited security assertions and shared ULID generation are present in source but remain untested.

---

## Audit correction — auth role hierarchy and migration evidence (2026-10-28)

- Code commit: [`10ef00458b9103cae757696d5bbd062826b16a26`](https://github.com/SH20RAJ/debo/commit/10ef00458b9103cae757696d5bbd062826b16a26). Authentication middleware now uses the canonical role hierarchy, including read-only viewer. Regression tests were added but not run.
- Correction: `0001_oauth_provider_security.sql` adds `users.email_verified` and `users.image`; those two columns are not outstanding. The remaining schema/migration mismatch still includes missing `accounts`/`verifications`, session `token`/`updated_at`, and API-key columns not reconciled by migrations `0000`–`0005`.
- Whole-project implementation estimate: **53–58%**; production readiness: **0–2%**; library utilization: **No**. These are low-confidence engineering estimates; the recorded checklist remains 0/112 verified.
- Bun, PostgreSQL tooling, Docker, local checkout, and `node_modules` are unavailable. Tests, typecheck, lint, build, PostgreSQL and browser tests were not run. No live database/provider was contacted; nothing was deployed.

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

- Reviewed main base: [16f9f214a1de1c9684fd88c3a495e0a2218a806e](https://github.com/SH20RAJ/debo/commit/16f9f214a1de1c9684fd88c3a495e0a2218a806e). **Implementation commit:** [0ea9905813a2294ab6b2bd8c4218ed8feab09d52](https://github.com/SH20RAJ/debo/commit/0ea9905813a2294ab6b2bd8c4218ed8feab09d52).
- Hardened workflow input canonicalization against top-level and nested Proxy objects/arrays before reflection. Added adversarial tests for records and arrays; updated normative workflow/security specs.
- No checklist requirement is newly verified: repository tests, typecheck, lint, build, Python, PostgreSQL/provider, browser and deployment gates remain **NOT RUN** (Bun absent; local GitHub DNS unavailable). GitHub reports no current-head check runs/status entries or workflow runs.
- Implementation coverage estimate: **55–60%** (low confidence). Verified production readiness: **0% (0/112 checklist requirements verified)**.
- Library utilization: **No** — the full inventory is recorded in PROJECT_STATUS.md and the production audit report. Official MCP SDK, Composio/Nango SDKs, Supermemory SDK, OpenUI Lang/CopilotKit/assistant-ui, and direct observability SDK integration are absent or not end-to-end verified.
- No database/provider was contacted; nothing was deployed.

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

## Current audit override — action-boundary proxy/accessor hardening (2026-10-27)

- Base `main`: `023df699667b8564d0a9a5699482f21c65c87469`. Implementation commit: [`9477d9941b7914df557369149e4cb446610bb19b`](https://github.com/SH20RAJ/debo/commit/9477d9941b7914df557369149e4cb446610bb19b).
- Added non-trapping Proxy rejection to approval-parameter canonicalization and descriptor-only reads for the action request envelope and tenant context. Added adversarial regression tests; normative security contract updated.
- Tests/typecheck/lint/build/Python/PostgreSQL/browser/deployment gates remain **NOT RUN** (Bun unavailable; GitHub Actions/status evidence empty). Source/diff review only; no verification credit is earned from authored tests.
- Checklist score remains **0/112 verified**. Production readiness remains **NOT VERIFIED**. No deployment or external provider call occurred.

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

## Current audit override — Neon checkpoint persistence (2026-10-27)

- Source implementation and migration were committed in [`f5b8e42`](https://github.com/SH20RAJ/debo/commit/f5b8e42c83b90eaf232666a71235d29e29aa9e90), [`1a75d0d`](https://github.com/SH20RAJ/debo/commit/1a75d0d0db877db3c1b9a591c220878be33ecfcd) and [`8ccd37b`](https://github.com/SH20RAJ/debo/commit/8ccd37b5e6fbd043b684604083849cecf11e1a20).
- A tenant-scoped append-only Neon snapshot adapter now exists and the chat route selects it when `DATABASE_URL` is a valid Neon connection. The shared graph resolver now rejects this snapshot adapter in production even when DATABASE_URL is configured; only explicit development/test runtimes may use it until a native LangGraph saver is implemented and verified.
- This is Debo's own per-node state snapshot adapter, **not yet a verified native LangGraph saver or atomic whole-graph transaction**.
- Migration application, persistence/restart/concurrency/cross-tenant integration tests, Bun test suites, typecheck, lint, full build, Python tests, browser tests, CI, and deployment remain **NOT RUN**. The P0 durable-checkpoint verification gate stays unchecked.

---

## Current audit override — API-key service boundary and source offset correction (2026-10-27)

- Implementation commits: [`07ee6280411229723ba0a907be8157b119a0f3b9`](https://github.com/SH20RAJ/debo/commit/07ee6280411229723ba0a907be8157b119a0f3b9), [`14e4fde93a8d2c0fdfa99ebebafd65b51157026d`](https://github.com/SH20RAJ/debo/commit/14e4fde93a8d2c0fdfa99ebebafd65b51157026d).
- API-key create/update/revoke service methods require an owner/admin caller context; create checks current workspace ownership or admin membership, and update/revoke include a current membership/owner predicate in their SQL mutation. Creation expiry and name inputs are bounded at the service boundary.
- Added direct service regression tests and Unicode citation-span regression tests. Citation search now preserves offsets into the original source string rather than offsets in a lowercased copy.
- Tests/typecheck/lint/build/Python/PostgreSQL/browser/deployment checks remain **NOT RUN**. Bun is unavailable in this environment; no CI run or test pass is claimed.
- Checklist counts do not change: source implementation is not verified until its tests and required gates pass. Production readiness remains **NOT VERIFIED**.

---

## Current audit override — API-key metadata visibility (2026-10-26)

- Reviewed live `main` at base SHA `52fa4ea5d2ba9b6121023cdfb7da0f6161bae200`; implementation commit: [`84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc`](https://github.com/SH20RAJ/debo/commit/84fd2db52a7be67cb8c62b6d9fa264b1aaf0eccc), pushed directly to `main` with a non-force ref update.
- Finding: `GET /api/auth/api-keys` resolved a tenant context without a minimum role and `listApiKeys()` queried every key in the workspace. Because the service returned creator ID, scopes, enabled state, usage counters, and timestamps, an ordinary member (and a viewer if routed through a session) could enumerate other members' key metadata.
- Change: the list endpoint now requires member-or-higher role; owners/admins retain workspace-wide listing; ordinary members are restricted by canonical `referenceId = userId` in the database predicate and a second response-layer filter. No API-key scopes or route capabilities were expanded. Added focused service-query/response and route-boundary regression tests; updated the HTTP contract, normative security specification, and decision changelog.
- Source assertions for the staged change passed before commit. The Bun tests, typecheck, lint, production build, Python tests, PostgreSQL/browser integration, and deployment were **NOT RUN**. Environment recheck: Node `v22.16.0`, Python `3.13.5`, global TypeScript `5.8.3`; Bun is unavailable and local GitHub DNS resolution fails. At the implementation SHA, the combined status endpoint returned no entries and the workflow-run query returned zero runs; this is absence of evidence, not a pass.
- **Production readiness remains NOT VERIFIED.** Tests are authored but unexecuted. No deployment, external provider call, or secret change occurred.

---

## Latest audit run — Supermemory tenant/source metadata and search filters (2026-10-26)

- Reviewed live `main` base `a13f242a6821c8710cd4ee2a55744ac9c0a763b8`.
- Adapter rejects explicit provider workspace mismatches and conflicting source IDs, applies `types` / `sourceId` / `minConfidence` filters locally, and preserves original creator metadata.
- Focused regression tests were added but **NOT RUN**. Bun is absent; typecheck, lint, build, Python tests, live provider integration, cross-workspace probes, and deployment remain **NOT RUN**. No provider API was contacted.
- Readiness remains **NOT VERIFIED**. Implementation commit: [`afb453322aa2a2dec91fd28f2c5cb16991492739`](https://github.com/SH20RAJ/debo/commit/afb453322aa2a2dec91fd28f2c5cb16991492739), pushed directly to `main` from the reviewed base using a fast-forward-only ref update.

---

## Latest audit run — authoritative OIDC discovery and JWKS routing

- Reviewed live `main` base `61a563f3d96fb762818dc5b306fca093ca4b1f1e`.
- Removed the gateway's fabricated HS256 discovery metadata and placeholder octet JWKS; OIDC discovery and JWKS now proxy to the canonical configured auth/web upstream, failing with 503 when no trusted origin exists.
- Added regression tests for exact upstream forwarding, RS256 metadata, public-only RSA JWK shape, and missing-upstream behavior.
- Tests/typecheck/lint/build/Python/browser/OAuth integration/deployment: **NOT RUN** (Bun absent; local GitHub DNS resolution fails; no status entries and zero workflow runs observed for the reviewed base).
- Readiness remains **NOT VERIFIED**. No checklist item is marked verified. Implementation commit: [`742632df1bf03199ee433592d6ce587f172dad95`](https://github.com/SH20RAJ/debo/commit/742632df1bf03199ee433592d6ce587f172dad95), pushed directly to `main` without a candidate branch or force-push.

---

## Latest audit run — atomic first-party API-key rotation (2026-10-26)

- Reviewed live `main` base `3716b978b4616536a714365cb3922bec00878b93`; the intervening commit since the prior API-key HTTP-boundary audit only isolated test module mocks and did not change rotation behavior.
- Replaced separate revoke-then-create API-key rotation with a single parameterized PostgreSQL CTE statement. The old active row is deleted only when the replacement insert can occur in that same statement, so an insertion failure rolls back the deletion. Current owner/admin membership, workspace plan, active-key quota, active/unexpired state, and stored scope-array bounds are rechecked in the mutation.
- Disabled or expired keys cannot be reactivated. Omitted `expiresInDays` preserves the existing absolute expiry; supplied expiry is validated to 1–3650 days. API-key IDs now use a cryptographically random ULID-form identifier (`key_` plus 26 Crockford Base32 characters), aligning newly generated IDs with the data-spec ULID contract.
- Added regression coverage for one-statement rotation, expiry preservation, invalid expiry rejection and disabled-key non-reactivation; updated HTTP API and security specifications. The full scope allowlist and route-by-route API-key capability enforcement remain open.
- Tests, typecheck, lint, build, Python tests, browser smoke, PostgreSQL integration and deployment were NOT run: Bun is unavailable, local GitHub DNS resolution fails, current-head status/check entries are empty, and the latest returned workflow failure is on stale SHA `a0272adea567616c65e63d97d9e495fd597b0e2a` from 2026-09-24. - Contract conflict discovered during the audit: ADR-0017 and the normative plans spec list Free/Pro active API-key quotas as 5/25 and rate limits as 100/600 RPM, while `packages/auth/src/plans.ts` and its tests currently use 3/15 and 60/300 RPM (and also differ on workspace counts and Free retention). Rotation reuses `getPlanQuotas` and does not introduce a second quota source, but billing/plan compliance remains NOT VERIFIED. No quota values were changed; a product/ADR/spec reconciliation is required before further quota changes.
Readiness remains **NOT VERIFIED**; no checklist item was promoted to verified.
- Atomic-rotation implementation commit: [`c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3`](https://github.com/SH20RAJ/debo/commit/c9ed3f410e23c8e7faab8a96fbb9b1c7ffc318a3). This follow-up also aligns new key IDs with the ULID contract and records the existing plan-quota discrepancy. No verification or readiness claim is inferred from the commit.

---

## Latest audit run — first-party API key management boundary (2026-10-26)

- Reviewed live main at 2e3d68bd21383832318de7565113951b6a7c4f57 and inspected the latest commit diffs before editing.
- Bounded API-key mutation bodies to 16 KiB of actual streamed bytes; added strict field/type checks, private response headers, safe errors and a regression guard so malformed rotation JSON cannot trigger revoke/reissue.
- Tests were authored but NOT run: Bun is absent, local GitHub DNS fails, and no current-head CI result exists. Readiness remains NOT VERIFIED.

## Latest audit run — developer OAuth client registration boundary (2026-10-26)

- Reviewed live `main` at `86f1b70314e064e12cf9f7b6ddf0357de156999b` and the 61-commit diff since the previously supplied reference.
- Bounded OAuth client registration JSON to 16 KiB of actual streamed bytes, added strict input validation, excluded `secretHash` from client responses, added no-store/no-cache/nosniff headers to GET/POST/DELETE responses, and rejected duplicate delete identifiers.
- Regression tests were authored for malformed/oversized requests, field validation, auth-before-parse, cache headers, hash non-disclosure and safe error mapping. Bun is absent; tests, typecheck, lint, build and browser/database smoke tests were NOT run. Current-head CI evidence is absent; readiness remains NOT VERIFIED.

## Latest audit run — interactive OAuth consent boundary (2026-10-26)

- Reviewed live main at cdc22ac872080abccb00594b154e0c12bdf0a141 and the intervening commit diffs; no previous change covered browser-session-only OAuth consent.
- Added browser-session-only OAuth authorization, duplicate query-parameter rejection, a 16 KiB actual streamed JSON limit for consent, and no-store/nosniff response headers. Added focused regression tests.
- Verification remains source-only: Node v22.16.0 and Python 3.13.5 are available; Bun is absent and local GitHub DNS resolution fails. No current-SHA CI result is available. No requirement is marked verified; readiness remains NOT VERIFIED.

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

## Latest audit run — approval ledger lifecycle primitives

- Reviewed live `main` at `b5b4e05c88491b2b2bf3021f45961c52019f1f06` and the recent diff; the previous approval-schema work is not repeated.
- Added `ApprovalLedgerService` in `@debo/agent` with server-owned policy lookup, membership-scoped issuance/resolution, lazy expiry, and atomic consume-plus-event SQL statements. Added regression tests and the `@debo/db` workspace dependency.
- The service is not wired to routes/graph/execution and no production policy registry is enabled. No side effects or signed tokens are emitted.
- Tests/typecheck/lint/build/PostgreSQL integration are NOT RUN: Bun is unavailable, local GitHub DNS fails, and Actions is disabled. No checklist item is newly verified; readiness remains NOT VERIFIED.

## Latest audit run — durable approval ledger schema foundation

- Reviewed live `main` at `60442e8aef3fa9b89c93cd4458921548d70b0c2b`, the latest OAuth token endpoint diff and recent commit history. Re-read the agent rules, architecture, ADR index and security/multi-tenancy/database/workflow decisions, normative security/agent specs, contracts, roadmap, backlog, Definition of Done, project status and prior audit.
- Added the approval lifecycle schema fields, state constraints, idempotency index, bounded tenant-bound event table, Drizzle migration/snapshot/journal, contract and schema/migration regression tests.
- Implementation commit: [`edff9b0875165d4a9e74c1ff3dda4dbedaa42a7b`](https://github.com/SH20RAJ/debo/commit/edff9b0875165d4a9e74c1ff3dda4dbedaa42a7b). Follow-up corrected the migration journal timestamp and a test assertion; neither change is runtime-verified.
- Post-write consistency audit corrected the approval-event primary-key flag in the Drizzle snapshot (commit `7e73f4156f7794bccdeee4754239fa235b0200e3`) and added a test assertion. The test was formatted manually; Prettier/lint remain unrun.
- Legacy pending/approved records lacking canonical bindings are transitioned to `expired` by the migration and receive an expiry event; they cannot be used as approvals.
- Schema/migration are authored only. The migration has not been applied to Neon; Bun is unavailable, GitHub DNS fails locally, and GitHub Actions is disabled. No tests, typecheck, lint, build, database migration, browser smoke test or deployment ran.
- No approval service/route or real executor was enabled. Readiness remains NOT VERIFIED.

# Debo Production Completion Checklist

> Schedule: [Production completion schedule (2026-10-26)](production-completion-schedule-2026-10-26.md). Every implementation commit must update this checklist and the status/audit records. Tick only when evidence exists; documentation-only commits do not increase the verified completion score.

This is the persistent gap ledger to revisit on every production-audit run. It does not claim the repository is complete. Source presence, tests authored, tests executed, CI results, deployment health, and production evidence are different levels of proof.

## Latest audit run — workspace discovery without active tenant (2026-11-03)

- Audited live main `a4f2141a37fe283582d32e194f235df5e71f5179`; 35 commits ahead of application baseline, 0 behind, 25 changed files. The latest ten commits are documentation-only apart from one blank-line-only Python test edit; no runtime, manifest, or lockfile changes.
- Found that `GET /api/workspaces` calls `resolveTenantContext()`, so it cannot list target memberships when active workspace selection is absent/ambiguous or stale. `POST /api/workspaces/switch` is independent of active tenant but requires a target ID, and no alternate list route exists.
- Added DEBO-0033 and aligned the security spec, HTTP contract, dependency graph, and checklist. This is a P2 recovery/availability issue, not a cross-tenant disclosure.
- Runtime: Node 22.16.0, npm 10.9.2, Python 3.13.5, pytest 9.0.2, Git 2.47.3; Bun/Docker/psql/local checkout unavailable. Exact-head check-runs 0, combined status pending/0, Actions runs 0; branch metadata protected=false, rulesets 0.
- Install/test/test:python/typecheck/lint/build and all integration/browser/security gates NOT RUN. No live database/provider/deployment. No verification credit awarded.
- Checklist top-level accounting after this addition: 20 implemented-unverified, 0 verified, 141 open, 0 blocked, 0 superseded = 161. Implementation estimate 2.4–2.8%; production readiness 0–0.001%. **Have all listed libraries been completely utilized? No.**

## Latest audit run — OAuth token endpoint parsing

- Reviewed live `main` at `0302e22915bb455bdb2d0477a5420161356dabaf`, recent commit history and the diffs since the supplied prior reference.
- Added a 16 KiB actual-stream request limit, duplicate form-field rejection, strict form content type, and unambiguous OAuth client authentication to the token endpoint. Regression tests were authored but have not been run.
- Bun remains unavailable and local GitHub DNS resolution fails. Actions/status evidence was absent for the reviewed head. No requirement is verified by this source-only change; readiness remains NOT VERIFIED.

## Status vocabulary
- [ ] Not implemented or not verified.
- [x] Source/documentation change implemented, but the relevant gates have not necessarily passed.
- [v] Verified with recorded commands/results and exact commit/CI evidence.
- [!] Blocked by external configuration, provider access, permissions, unavailable runtime or unresolved design.
- [~] Superseded; link the replacement.
Never promote an item to [v] because a commit exists, tests were authored, or a service returned HTTP 200.

## Mandatory per-run audit protocol
- [ ] Fetch the live main ref and recent commit history before editing.
- [ ] Compare current main diffs/tree with the prior audit; do not repeat completed work without new evidence.
- [ ] Read AGENTS.md, architecture, relevant ADRs, specs/contracts, research, roadmap/backlog/Definition of Done, PROJECT_STATUS.md and latest audit report.
- [ ] Recheck Node/Bun/Python versions, lockfile/package manager, GitHub connectivity, Actions runs and commit status checks.
- [ ] Map each requirement to code, tests, CI and deployed evidence; distinguish partial, implemented-unverified, blocked and verified.
- [ ] Select a bounded high-risk slice; retain auth/tenant protections; add adversarial regression tests; run all available gates.
- [ ] Update this checklist, PROJECT_STATUS.md and the audit report with exact reviewed base and factual verification results.
- [ ] Make one cohesive commit directly on main when ready; never force-push, commit secrets, contact anyone or imply deployment without evidence.
- [ ] Re-read main and commit metadata after writes; recheck resulting workflow/check state.

## P0 — Build, test and release reproducibility
- [ ] Install dependencies with pinned Bun using the frozen lockfile.
- [ ] Reconcile Better Auth 1.7.7's optional Drizzle adapter peer range with the resolved drizzle-orm 0.39.3 (outside the declared supported range); choose a compatible pair, reconcile drizzle-kit/schema migrations, and run signup/sign-in/session/API-key adapter integration tests against disposable PostgreSQL.
- [ ] Run root-level security tests and workspace tests; prove root test directories are included in CI/Turbo.
- [ ] Run document-worker Python tests using the pinned interpreter/dependencies.
- [ ] Pass gateway and all-workspace TypeScript typechecks.
- [ ] Pass formatting/lint on all relevant source and configuration files.
- [ ] Build all workspaces/apps from a clean checkout with validated environment fixtures.
- [ ] Obtain completed CI for the exact release SHA; expose failed, cancelled and skipped jobs clearly.
- [ ] Require branch protection and required status checks on main; current branch metadata at `d71ff9f2329979a8eae14d635605ac649d5f798b` reports `protected: false`, protection disabled, required-status enforcement off, and repository rulesets empty (branch-protection detail endpoint returned 403 to this integration).
- [ ] Add dependency vulnerability, license-policy, secret-scanning, lockfile-reproducibility, SBOM and provenance gates.
- [ ] Commit a hash-locked Python worker dependency resolution and make CI/Docker install from the same locked set; no floating lower-bound-only production installs.
- [ ] Pin the document-worker base image by immutable digest and pin/snapshot OS packages; verify reproducible image digest, SBOM and provenance.
- [ ] Execute authenticated browser smoke tests for auth, onboarding, workspace switching, journal, upload/process, Ask Debo, citations, settings, privacy controls and errors.
- [ ] Associate actual runtime health with exact deployed SHA; gateway health alone does not prove product readiness.
- [ ] Document/test rollback and roll-forward; failed gates must stop deployment and prevent success banners.

## P0 — Authentication, authorization and tenant isolation
- [x] Require non-empty OAuth state at GET/POST authorization and consent boundaries; preserve the exact value through login/consent and success/error redirects; missing/empty, duplicate-query and exact-round-trip regression cases are authored at main commit `39f08c001d3baeadc5b6c38abb6d671527481cc9` (tests NOT RUN; not verified).
- [ ] Bind each authorization-code record to the exact consent generation that authorized it; reject exchange after that generation is revoked/replaced even when the same scopes are later re-granted; test revoke/regrant before code exchange.
- [ ] Bind refresh-token consumption and replacement issuance to the exact original consent ID; a revoke/regrant interleaving after old-token consumption MUST NOT mint replacement tokens under a newer consent generation; test the race against PostgreSQL.
- [x] Bound developer OAuth client registration parsing and response caching; enforce field limits and keep `secretHash` out of client responses (source and tests authored; runtime verification remains open).

- [ ] Audit every API route, server action, MCP tool/resource, worker route, webhook, gateway proxy and scheduled job for server-derived identity. For `apps/worker`, the shared internal bearer is service identity only: event `workspaceId`/`userId` must be resolved against canonical source/connection and current membership, and `GET /runs` must never return a global record by idempotency key alone; bind run inspection to trusted tenant/actor and test guessed-key cross-tenant access.
- [x] Require client authentication and client-bound token updates for OAuth revocation; regression tests are authored but runtime verification remains open.
- [ ] Prove caller-controlled body/query/header workspace/user IDs cannot override verified session/API-key identity or canonical membership.
- [ ] Verify Better Auth session expiration/rotation/revocation, cookie attributes, CSRF for mutations, origin checks, logout and API-key hashing/rotation.
  - [x] Bound API-key management HTTP parsing and private responses; tests authored, runtime verification still open.
- [x] Re-bind MCP HMAC token claims to current Neon workspace membership and derive role from membership; secret-only token verification fails closed (runtime gates still unverified).
- [ ] Require a dedicated DEBO_MCP_AUTH_SECRET and remove fallback to DEBO_INTERNAL_AUTH_SECRET; prove worker/document-worker service credentials cannot mint or validate MCP user-identity tokens, and bind any remaining signed envelope to a trusted issuer, audience and purpose.
- [ ] Prove every workspace SQL query, vector lookup, storage key, cache, checkpoint, connector and workflow is tenant-bound before access.
- [ ] Test owner/admin/member/guest/viewer capabilities for every protected read and mutation.
- [ ] Enforce a database UNIQUE(workspace_id, user_id) invariant for workspace_members; safely reconcile existing duplicates and prove concurrent invitations cannot create multiple canonical roles.
- [ ] Enforce exactly-one current membership across every credential resolver before deriving a role: active-workspace sessions, MCP signed/custom bearer identity, first-party API-key verification, and OAuth token issue/refresh/access verification. `middleware.ts`, `resolver.ts`, `api-keys.ts`, and `oauth/token-service.ts` currently use unordered `.limit(1)` membership lookups while the schema has no composite unique index; duplicate rows with conflicting roles can make authorization depend on an arbitrary row. Reconcile duplicates, enforce `UNIQUE(workspace_id,user_id)`, and add valid-single, missing and conflicting-duplicate tests for each resolver plus PostgreSQL uniqueness/concurrency coverage. Preserve the workspace-switch final-statement checks and fail-closed production gates.
- [ ] Harden `DeboWorkspaceService.inviteWorkspaceMember()` before exposing an invitation route: revalidate exactly one current inviter membership and role in the same atomic mutation; enforce an explicit server-owned role-grant matrix (deny when absent/ambiguous); reject personal-workspace invitations; reconcile the `INVITED -> ACTIVE -> REVOKED` lifecycle; atomically reserve member quota and prevent duplicate membership. Current source trusts `ctx.role`, accepts any `TenantRole`, and performs separate plan/count/target/duplicate SELECTs before INSERT. No invitation route is currently present. Add stale/revoked inviter, role-grant, lifecycle, personal-workspace, duplicate-invite, and concurrent-quota tests.
- [ ] Add IDOR, guessed-ID, forged-tenant, stale-membership, thread collision, provider metadata mismatch and concurrent workspace-switch tests.
- [x] Make workspace switching conditional on the exact unexpired session and exactly one current target membership in the final SQL UPDATE; use RETURNING and fail closed on zero rows or ambiguous membership (regression tests authored; NOT RUN; PostgreSQL race behavior unverified).
- [ ] Enforce server-side rate limits, payload/page ceilings, budgets and plan quotas.
- [ ] Review upstream allowlists, SSRF/DNS rebinding, proxy headers, redirects, CORS and cross-origin credential leakage. The gateway's `proxyToConfiguredService()` forwards caller `Cookie` and `Authorization` headers; `resolveTrustedOrigin()` currently performs HTTPS/public-host syntax checks but no exact per-service ownership allowlist. Verify the exact operator-controlled origin for every service (including `DEBO_WEB_APP_ORIGIN=https://ai.campusloop.space`), DNS/TLS and service identity before deployment; prove no credential reaches an unapproved origin. Reconcile `app.debo.life` code/Wrangler/architecture routing before advertising the alias.
- [ ] Prevent private source text, secrets and third-party tokens from leaking into logs, errors, traces, source maps or client bundles.

## P1 — Better Auth session-cookie verification

- [ ] Resolve the primary Better Auth `session_token` cookie through the pinned Better Auth 1.7.7 server API (or another explicitly supported signature verifier), not by comparing the complete signed cookie string directly with raw `user_sessions.token`. Better Auth's `setSessionCookie()` signs the underlying session token; its `getSession` route verifies/unpacks the cookie before DB lookup. Debo's `resolveSessionIdentity()` currently only URL-decodes the whole cookie value and queries it as the raw token. Preserve current canonical membership/role revalidation after session verification. Add integration tests using a real Better Auth-issued `Set-Cookie` from sign-in and protected journal/chat/workspace-switch requests, plus tampered, invalid, expired and revoked cookies. The current unsigned raw-token fixture is insufficient. Do not weaken CSRF, origin, role or tenant checks.

## P1 — User, workspace and membership lifecycle

- [ ] Implement the normative User `ACTIVE → SUSPENDED → DELETED`, Workspace `PROVISIONING → ACTIVE → SUSPENDED → DELETED`, and WorkspaceMember `INVITED → ACTIVE → REVOKED` state machines from `docs/data-model/entities.md`; add safe schema migrations/backfills, soft-delete/revocation semantics, immutable transition audit, and current-state enforcement in every session/API-key/OAuth/MCP/worker authorization path. Verify stale credentials and in-flight work are denied after suspension/revocation.
- [ ] Make `DeboWorkspaceService.createWorkspace()` atomic: the current `POST /api/workspaces` path inserts `workspaces` and `workspace_members` in separate statements after a preflight quota count. A failed owner-membership insert leaves an invisible owner-linked workspace that still consumes quota; concurrent creates can exceed the free-plan three-workspace limit. Use one Neon-compatible SQL statement/CTE (or a proven transaction) to serialize the per-user quota check and insert both workspace and exactly one owner membership; return success only when both rows exist. Test membership-insert failure rollback and concurrent creation at the quota boundary.

## P2 — Authorization model reconciliation
- [ ] Make `GET /api/workspaces` a verified-session discovery endpoint independent of `active_workspace_id`; the current route calls `resolveTenantContext()` and cannot list target IDs when selection is absent/ambiguous or stale, while `POST /api/workspaces/switch` requires a target ID. Use canonical Better Auth session verification, list only current memberships, fail closed on duplicates, deny API-key/OAuth credentials, and return no-store/nosniff. Add null/stale/multiple-membership, tampered-session, duplicate-row and PostgreSQL tests (DEBO-0033).

- [ ] Reconcile the canonical role enum/grant matrix: schema, permissions and security spec include `guest`, while accepted ADR-0015 and domain entities omit it. Resolve the conflict before modifying role checks or migrations.

## P0 — Approval lifecycle and real action execution
- [x] Add canonical Neon approval lifecycle schema and migration with user/workspace/action/risk bindings, canonical parameter hash, expiry, state, idempotency key and lifecycle-event table (source only; migration not applied or runtime-verified).
- [ ] Issue approval IDs only after deterministic authorization, durable persistence, and a server-derived canonical run binding. The current `agentRunId` input is only syntax-validated/free text and has no FK to a durable run record; derive it from trusted graph/workflow context and verify workspace/user/thread ownership.
- [ ] Cryptographically bind approval to user, workspace, registered action, risk tier, exact parameters, record ID and expiry.
- [ ] Atomically consume approval exactly once before side effects; reject replay, expiry, altered parameters and concurrent double consumption.
- [ ] Implement registered server-side executors with strict runtime schemas, server-owned risk classification and connection/role checks. `ApprovalToolPolicy.idempotentExecutorRegistered: true` is only a declarative boolean, not proof of registration: bind policy to an actual handler in one server-owned registry and verify durable idempotency plus ambiguous-provider recovery. The current `ActionExecutor` intentionally rejects every non-read risk tier, and `ApprovalLedgerService` never dispatches.
- [ ] Add idempotency/reconciliation for retries and upstream timeout/unknown-result cases to prevent duplicate external effects.
- [ ] Audit issue, approve/reject/expire, execution start/result, retry, compensation and terminal failure as immutable records.
- [ ] Test forged IDs/tokens, risk downgrade, role mismatch, replay, expiry, concurrency and partial provider failure.
- [x] Keep unimplemented sensitive actions fail-closed; never synthesize approvals, fake handlers or false success.
- [x] Harden the standalone approval-token helper to require complete cryptographic bindings and canonical JSON parameters; this is not durable issuance or one-time consumption.
- [ ] Keep external/destructive writes disabled until the approval, executor, audit, idempotency and adversarial gates pass.

## P1 — Checkpoint membership authorization
- [ ] Remove the `workspaces.owner_id` shortcut from `currentMembershipPredicate()` in `packages/agent/src/neon-checkpointer.ts`. Every checkpoint save/latest/history operation must require a current canonical `workspace_members` row for the exact workspace/user; owner access must be represented by an owner membership row, never by `workspaces.owner_id` alone. Fail closed on absent or duplicate membership, and require ACTIVE status once lifecycle fields exist. **For writes, thread registration/update and the final checkpoint append must recheck current membership at the mutation boundary in the same SQL statement or a transaction with proven serialization against membership revocation; a preflight SELECT is insufficient.** Replace the test that expects `owner_id` with owner-without-membership denial, valid owner membership, revoked membership, revocation-between-preflight-and-append, and cross-workspace/user/thread cases. Keep production graph construction fail-closed until a native LangGraph saver and restart/concurrency tests pass.

## P0 — Agent reasoning, durable checkpoints and citations
- [ ] Replace the default in-memory LangGraph checkpointer with transactional Neon checkpointing bound to canonical user/workspace/thread identity.
- [ ] Define checkpoint schema, concurrency, retention, recovery and authorization; test restart, interruption, collisions and cross-tenant reuse.
- [ ] Implement a real model-backed reasoning node with approved provider config, schema validation, bounded retries/timeouts and token/cost budgets.
- [ ] Keep permissions outside model authority; treat user, document, connector and retrieved-memory text as untrusted prompt-injection-capable input.
- [ ] Verify factual claims against canonical source/chunk IDs and exact provenance, not merely ID existence or similarity scores.
- [ ] Create versioned citation evals for missing/wrong sources, quote mismatch, temporal/conflicting facts, retrieval misses and prompt injection.
- [ ] Measure citation precision/recall, unsupported-claim rate, retrieval quality, latency and cost; never promise zero hallucinations.
- [ ] Enforce graph step limits, cancellation and budgets; redact sensitive content from telemetry.
- [ ] Keep assistant settings labeled browser-local/framing-only until model reasoning and canonical account-synced persistence exist.

## P0 — Memory provider and canonical data
- [x] Reject malformed Supermemory responses, missing IDs/content, invalid types/scores/timestamps and malformed profile structures.
- [x] Do not invent successful provider IDs or high confidence/score; unknown values are treated conservatively.
- [x] Surface provider/JSON/schema errors instead of false empty results or fabricated profiles; do not echo response bodies.
- [x] Require a credential-free HTTPS origin and bounded search limits before sending bearer credentials.
- [ ] Execute memory adapter tests for valid, malformed, partial, timeout, 4xx/5xx, invalid metadata/scores/timestamps and tenant edge cases.
- [ ] Verify current Supermemory API/auth/payload against primary docs and a controlled non-production tenant.
- [ ] Keep Neon authoritative for business/provenance data; provider indexes must be reproducible derived state.
- [ ] Make remember/update/forget idempotent and reconcile partial provider failure without duplicate/stale records. For journal POST/PUT, persist a canonical Neon Source/SourceChunk/Memory mapping plus an outbox; provider indexing must be asynchronous/retryable and provider IDs must never substitute for canonical chunk IDs. Update or supersede the same derived record on content edits, invalidate the prior provider record when content is cleared, and expose indexing state without turning a committed journal write into an ambiguous retryable create. Keep DELETE at HTTP 501 until the approved deletion executor exists; when enabled, tombstone canonical state and purge the derived index idempotently. Resolve every provider search hit back to canonical Neon source/chunk provenance before citation.
- [x] Reject explicit provider workspace metadata contradictions, conflicting source IDs, and enforce declared search filters in the adapter (source-reviewed; runtime verification remains open).
- [ ] Execute cross-workspace isolation probes against the adapter and a controlled provider namespace; verify provider deletion and canonical Debo deletion behavior together.
- [ ] Propagate source deletion across Neon/R2/provider indexes and verify documented purge timing.
- [ ] Permit process-local degraded memory only in explicit development/test; unset NODE_ENV and staging/production must fail closed when Supermemory is not configured. Never advertise degraded memory as durable or equivalent to the canonical provider.

## P0 — Privacy, export and erasure
- [ ] Replace partial journal-only export with versioned/resumable export of required PostgreSQL records, provenance, original R2 objects and memory relations.
- [ ] Explicitly disclose provider/third-party exclusions; never call a partial export complete.
- [ ] Include schema version, stable IDs, pagination cursor, checksums/integrity manifest, error report and resume support.
- [ ] Implement durable deletion jobs with idempotency, retries, compensation, audit and terminal failure visibility.
- [ ] Purge Neon, R2, Supermemory, checkpoints, workflow state, caches and supported connected-provider records.
- [ ] Recheck owner permission/confirmation and tenant-bound keys for destructive privacy operations.
- [ ] Never return purge success after partial failures; provide retryable partial-failure status.
- [ ] Test provider outage, pagination truncation, duplicate events, partial object deletion, concurrent writes and restart/retry.
- [ ] Implement/test Private Mode so conversation content never enters long-term memory or persistent tables.
- [ ] Document retention/deletion limits for logs, traces, backups and provider caches.

## P1 — Ingestion, storage and document worker
- [ ] Enforce server-side size/type/content-signature policy and defend against oversized/archive-bomb input.
- [ ] Verify server-derived tenant-bound R2 keys, private bucket access and signed URL lifetime no longer than 15 minutes.
- [ ] Preserve immutable raw-source identity: use the object-key identity selected by an accepted superseding/clarifying ADR for ADR-0010 (which currently says cryptographically random key, while the storage spec/backlog currently prescribe SHA-256 content addressing); do not implement or mark the key path complete until that conflict is resolved. Regardless of key identity, independently verify SHA-256 of uploaded bytes, sign a conditional create (`If-None-Match: *` or R2-tested equivalent), and test same-name/different-content, digest mismatch, and presigned-URL replay/overwrite against disposable R2.
- [ ] Confirm uploaded object presence, expected size/checksum and canonical source record before success.
- [ ] Complete processing dispatch, typed failures, retry, idempotency, cancellation, user-visible retry and orphan cleanup.
- [ ] Validate TS/Python worker contracts at runtime and authenticate internal worker calls.
- [ ] Implement authenticated `POST /api/sources/upload` and `POST /api/sources/{sourceId}/process` handlers; derive tenant/actor and storage keys server-side, verify actual R2 object metadata, and return 202 only after durable idempotent dispatch. These routes are absent from the current web API tree and MUST remain unadvertised until DEBO-0032 is implemented and verified.
- [ ] Enforce database-level tenant-consistent source relationships: source chunks, memories, citations, and journal source links MUST reference parents in the same workspace; citation chunks MUST belong to the cited source. Reconcile existing mismatches before adding composite constraints, and align Source/Document/Media tables and lifecycle values with the canonical data model.
- [ ] Defend against private/link-local/loopback IPv4/IPv6, unsafe schemes, DNS rebinding and redirect-based SSRF.
- [ ] Preserve PDF page/bounding-box, audio timecode, text offsets, email/message IDs and canonical web URL/segment provenance.
- [x] Pass `MAX_PAGES` and `MAX_FILE_SIZE_BYTES` to Docling's `DocumentConverter.convert` call so over-limit documents are rejected before expensive conversion; a focused forwarding regression test is authored (NOT RUN locally; CI pending).
- [ ] Test malformed/large documents, OCR errors, timeouts, worker crashes, missing objects and partial processing.
- [ ] In production, make Docling conversion/resource exceptions terminal typed failures; disable heuristic PDF fallback and placeholder/synthetic extraction results.
- [ ] Normalize every Docling bounding box against the actual page `Size`, convert `coord_origin` to the documented top-left convention, and reject missing/invalid/out-of-page geometry.
- [ ] Reconcile Python worker bounding-box keys with TypeScript `ProvenanceLocation.boundingBox`; define one cross-language schema and add a shared serialization fixture.
- [ ] Preserve original-source character offsets for text chunks, reject invalid UTF-8, and never serialize text provenance as fabricated PDF page/bounding-box coordinates.
- [ ] Authenticate protected document-worker routes at the ASGI boundary before FastAPI reads/parses JSON or multipart bodies; reject unauthorized requests without consuming their body.
- [ ] Enforce a streamed ASGI request-body byte ceiling before FastAPI JSON/multipart parsing; Pydantic field `max_length` alone is not a transport-memory limit.
- [ ] Enforce the 300-second processing timeout, cancellation and memory-based admission at the worker boundary; verify the actual container memory limit and concurrency budget.
- [ ] Verify raw-source retention/cleanup when ingestion or account deletion fails.
- [ ] Replace worker task placeholders with real source-grounded durable processing: no synthetic Markdown or hardcoded page count; verify workspace-bound source metadata and exact R2 object; dispatch Docling only through an accepted durable task; persist canonical Neon source/chunk/provenance plus outbox; implement actual memory consolidation and truthful counters; prove idempotent retry, restart recovery, provider failure and cross-tenant isolation.
- [ ] Return typed `NO_EXTRACTABLE_CONTENT` when Docling/PDF processing yields no non-empty provenance-valid chunks; never mark a zero-chunk job `COMPLETED`.
- [ ] Reject whitespace-bearing `DEBO_INTERNAL_AUTH_SECRET` values with the same strict validator at readiness and Bearer authentication; test leading, trailing and embedded whitespace.
- [ ] Redact document-parser/provider exception details from HTTP responses; return stable error codes/correlation IDs and retain sanitized diagnostics server-side.

## P1 — Workflows, events and connectors
- [ ] Wire a durable Trigger.dev adapter into the TypeScript worker event path; resolve canonical source/connection, tenant, and current membership before processing; bind run inspection to trusted tenant/actor rather than a global idempotency key; keep production readiness fail-closed until durable event and run-ledger isolation are verified.
- [x] Bind in-memory TaskExecutor idempotency keys to workspace/user/task/canonical input; reject mismatched reuse and terminal failed-key replay (regression tests authored, not executed).
- [ ] Replace/verify the Trigger.dev wrapper's process-local `runStep` cache with durable step-level idempotency; prove restart/retry behavior before enabling side-effecting workflows.
- [ ] Verify deployed Trigger.dev 4.x use and remove stale v3 references from active code/specs.
- [ ] Require versioned runtime-validated event envelopes, tenant IDs, correlation IDs and bounded payloads.
- [ ] Reconcile optional workflow userId with AGENTS.md: require a canonical user actor or an explicit authenticated system/service actor, and resolve authorization before every side effect.
- [ ] Enforce idempotency keys and causal ordering; test replay/duplicate delivery.
- [ ] Add bounded retry/backoff, dead-letter visibility, cancellation, compensation, operator repair and alerting.
- [ ] Make Trigger.dev compensation terminal-failure-only: do not compensate before platform retries; persist idempotent compensation state and surface cleanup failures. Test transient retry, terminal failure, compensation failure, duplicate delivery and process restart.
- [ ] Keep third-party OAuth tokens in approved vaults/encrypted storage, never plaintext product tables.
- [x] Enforce exact `(workspaceId, userId)` ownership and `CONNECTED` status in the in-memory registry; return detached connection snapshots so callers cannot mutate canonical owner/provider identity; same-workspace cross-user and mutation regression cases are authored in `${sourceSha}` (tests NOT RUN; durable Neon persistence remains open).
- [ ] Persist canonical Connection records in Neon with durable status/revocation and exact workspace/user ownership; remove the process-local registry from production paths.
- [x] Keep Debo internal connection IDs distinct from Composio provider account IDs; require a non-empty canonical `externalAccountId` and fail closed instead of falling back to the internal ID; adapter regression cases are authored in `${sourceSha}` (tests NOT RUN; Nango/canonical Neon integration remains open).
- [ ] Replace fixed-count connector-sync simulation with authenticated tenant-bound provider sync, durable record/cursor persistence, idempotent replay and restart tests.
- [ ] Resolve every Nango sync's Debo internal connection ID to a canonical Neon connection using the exact authenticated (workspaceId, userId) pair; require current membership and CONNECTED, pass only the stored provider externalAccountId as Nango Connection-Id, and reject forged/unbound IDs or cross-user/cross-workspace access before provider dispatch. Do not relabel unbound provider records with the caller's workspace; test owner, status, provider-ID and no-dispatch failures.

- [ ] Keep external writes blocked until approval/audit gates exist.
- [ ] Handle upstream 401/403 with connection state update and safe re-authentication.
- [ ] Test stale cursors, duplicate/partial batches, outages, revoked credentials and timeout recovery.

## P1 — MCP, gateway and deploy safety
- [ ] Verify official pinned MCP SDK/protocol, Streamable HTTP and stdio implementations.
- [ ] Test real auth/tenant/capability/rate/output limits and audit for every MCP tool/resource.
- [ ] Enforce trusted edge/source-IP or connection throttling before MCP bearer authentication and database-backed API-key lookup, including invalid `debo_live_` attempts; verify the origin cannot be reached outside the trusted proxy/tunnel and never trust caller-supplied forwarding headers.
- [ ] Configure and verify shared per-identity MCP rate limits across instances and restarts; the process-local MemoryRateLimiter MUST NOT be the sole production quota control.
- [ ] Validate MCP response contracts and ensure provider errors never masquerade as successful empties.
- [x] Replace static gateway 200 OK health claims with a non-monitor notice.
- [x] Remove unmeasured zero-hallucination and exact-zero tenant-fuzzing claims.
- [x] Require main/clean/fast-forward sync, broad gates and explicit deployment opt-in in deploy wrapper.
- [ ] Add shell integration tests for wrong branch, dirty tree, divergent history, failed gates and proof deployment is skipped.
- [ ] Verify real origins, TLS, redirects/cache policy, proxy loops and service health after authorized deployment.
- [ ] Match every live health/deployment report to the exact deployed source SHA.

## P2 — MCP authentication failure classification
- [ ] Preserve typed MCP authentication outcomes end-to-end: invalid/expired/revoked credentials remain generic HTTP 401; authenticated forbidden capabilities use generic 403; API-key quota exhaustion returns generic 429 with bounded Retry-After; canonical membership/Neon and unexpected infrastructure failures return generic 503. Do not swallow RateLimitError or database failures into null/401, and never expose raw SQL/provider errors, tokens, hashes or sensitive metadata. Add resolver-to-createHttpHandler integration tests for invalid, expired, revoked, malformed-scope, removed-membership, quota-exhaustion and database-outage paths, including response status/body/headers and credential non-disclosure.

## P2 — Better Auth production trusted-origin hygiene

- [ ] Exclude http://localhost:3002 and all loopback/local origins from production Better Auth trustedOrigins; allow localhost only in explicit development/test. Validate BETTER_AUTH_TRUSTED_ORIGINS at startup and permit only exact, operator-verified HTTPS production origins (no unreviewed wildcard). Test production configuration, CSRF Origin rejection, and callback/redirect allowlist behavior; review every extra origin, including https://ai.campusloop.space.
## P1 — UI, generative UI and product claims
- [ ] Audit responsive layout and WCAG 2.1 AA keyboard/contrast/screen-reader/reduced-motion behavior from mobile to ultrawide.
- [ ] Verify citations open authentic sources and highlight exact quotes/pages/timecodes; remove mock previews.
- [ ] Keep the custom generative renderer disabled by default until allowlist/Zod, malformed stream, XSS, truncation and accessibility tests pass.
- [ ] Complete bounded OpenUI Lang + AG-UI + Debo-design-system POC with license/compatibility/security review before ADR-0018 acceptance.
- [ ] Do not add OpenUI/CopilotKit packages without accepted ADR and reproducible proof-of-concept gates.
- [ ] Add account-synced preferences only after canonical schema/migration/API authorization exists.
- [ ] Verify loading, empty, offline and error paths; blocked actions never appear successful.
- [ ] Remove hardcoded activity, benchmark, health and readiness statements lacking evidence.

## P1 — Plans, quotas and schema
- [ ] Enforce plan quotas in authenticated APIs/transactions, not only in UI.
- [ ] Test workspace/member/API-key limits, per-plan connector gates, rate limits and concurrent quota races.
- [ ] Preserve unique API-key credential identity through migration: backfill `api_keys.key` from `key_hash`, validate duplicate/null digests, enforce `UNIQUE(api_keys.key)`, and prove one digest cannot resolve to multiple workspace rows.
- [ ] Audit workspace tables for tenant foreign keys, indexes, timestamps, uniqueness and cascade behavior.
- [ ] Reconcile ID prefix/schema conventions with data spec or document accepted exceptions; OAuth client/code/consent/token row IDs currently use prefix + 32 hex characters instead of the required prefixed 26-character ULID (source review 2026-10-31; no code/migration change).
- [ ] Verify repeatable migrations against clean PostgreSQL and a safe upgrade/rollback strategy.
- [ ] Repair the ordered migration 0005/0006 chain and restore Drizzle snapshot ancestry: remove duplicate consent column/index/FK DDL, backfill existing API-key fields safely, explicitly revoke legacy sessions that cannot be reconstructed, and prove clean-install plus populated-database upgrade/rollback against PostgreSQL.

## P2 — OAuth consent application identity and redirect disclosure

- [ ] Replace the client-ID-derived placeholder in `/oauth/authorize` with canonical server-returned client metadata bound to the validated client ID and exact redirect URI. Display registered application name/description, exact redirect host/origin, active workspace name, and requested scopes. Do not infer identity from a client ID or query-only metadata.
- [ ] Mark developer-supplied website URLs unverified unless domain ownership is proven; do not load unverified remote logos as trusted identity. Fail closed on missing/mismatched metadata and keep client secrets, `secretHash`, and unrelated tenant data out of the consent page.
- [ ] Add route/component and browser-flow tests proving that the displayed client, redirect, workspace and scopes match the exact consent/token records. See DEBO-0034.

## P2 — Workspace credential metadata listing authorization
- [ ] Make workspace-wide API-key and OAuth-client metadata listing derive privilege from the current canonical workspace owner/admin predicate inside the database query or a transaction with proven authorization ordering. A request-time `TenantContext.role`, caller-supplied `ownerUserId`, or omitted owner filter MUST NOT widen visibility. Members see only their own records; viewers/guests and missing/duplicate memberships fail closed. Add role-demotion/revocation interleaving, forged service-context, cross-workspace, and no-secret-leak tests against PostgreSQL.

## P2 — Planning registry identity integrity
- [ ] Reconcile or retire `docs/planning/TASKS.yaml`: its DEBO-0008/0009 IDs identify different work than canonical `docs/planning/BACKLOG.md`, and 15/17 task statuses are `verified` despite unmet Definition-of-Done criteria and null commit/PR evidence. Keep `docs/planning/dependency-graph.md` aligned with all canonical BACKLOG IDs, titles, and declared prerequisites; its prior 14-node graph reused stale IDs and omitted 13 of 27 tickets (remapped in audit round 33). Choose one canonical task registry; remap IDs, dependencies, statuses and verification SHAs before any automation consumes the YAML. Until then, treat TASKS.yaml as legacy/non-authoritative and never use its `verified` values as completion evidence.

## P2 — Observability, recovery and assurance
- [ ] Propagate request/trace/workspace/agent/tool/workflow IDs across web, graph, workers, MCP and providers.
- [ ] Verify OTel/LangSmith/Sentry without leaking secrets or private source/prompt content.
- [ ] Define SLOs/alerts for request errors, provider outages, queue backlogs, privacy jobs and failed actions.
- [ ] Test PostgreSQL backup restoration, R2 retention/versioning, key rotation and RPO/RTO.
- [ ] Run disaster-recovery and provider-outage drills; document operator repair/reconciliation.
- [ ] Complete dependency/license/secret scans, threat review and privacy retention review before production claims.

## Run log — 2026-10-25
- Reviewed base main: 071d81550ef1afed8619e957611fc7dcec8aa185.
- Read governing instructions, architecture, ADR-0001–ADR-0018, applicable specs/contracts, roadmap/backlog/DoD, project status and audit report.
- Environment: Node v22.16.0 and Python 3.13.5 available; Bun absent; local GitHub DNS resolution fails.
- Base combined status query returned no reported checks. Workflow-run count for the base has not yet been established.
- Source and regression test changes in this round are authored but not runtime-tested; test/typecheck/lint/build/Python/browser/deploy gates have not run locally.
- Production readiness remains NOT VERIFIED.


### Run log — 2026-10-25 (approval-token helper audit)
- Reviewed live `main`: `b149db9c440cad9b833ea8d6687a2a456ff423b4` (seven commits ahead of the prior recorded baseline `99893672bbe469e6c8489127203955c68653e242`).
- Hardened the standalone approval-token envelope and authored adversarial regression tests; no action executor was enabled.
- Node `v22.16.0`, Python `3.13.5`; Bun unavailable; local GitHub DNS unresolved; base SHA has 0 Actions runs and 0 combined status checks.
- Tests/typecheck/lint/build/Python/browser/deployment gates not executed. Readiness remains NOT VERIFIED.


### Run log — 2026-10-25 (MCP canonical identity audit)
- Reviewed live `main` at `755f81a7010a5da74e3dbef8af5c229198d6ae16` and inspected the current authentication/tenant implementation.
- Found that the production MCP entrypoint accepted HMAC-signed workspace, user and role claims without checking current Neon membership; token roles could therefore remain authoritative after membership/role changes. Static/hash/custom resolver paths also lacked a mandatory canonical identity re-check.
- Added canonical membership re-resolution and database-derived roles for signed tokens and non-database credential adapters; a secret-only resolver now fails closed. Production MCP startup requires `DATABASE_URL` and wires the canonical database. Signed token issuance/verification now enforces strong secrets, exact bounded claims, valid roles and a 15-minute maximum lifetime.
- Added regression coverage for absent membership lookup, revoked membership, role spoofing, malformed/expired/future/overlong claims and weak secrets.
- Environment: Node `v22.16.0`, Python `3.13.5`; Bun absent; local GitHub DNS resolution still fails. The current main head reports zero Actions runs and zero combined status checks. Tests, typecheck, lint, build, Python suite and browser/deployment smoke tests were not executed.
- Readiness remains **NOT VERIFIED**.


### Run log — 2026-10-26 (CI baseline execution)
- Reviewed base `8b45c2a492f89a46e9647e3409c7737da09775d1`; updated `.github/workflows/build-test.yml` to execute the complete root security and skills test directories, retain main run evidence, and enforce a fail-closed aggregate gate over TypeScript and Python jobs.
- Tests, typecheck, lint and build are delegated to GitHub Actions on push; results for the resulting commit must be checked before verification.
- Local runtime gates: NOT RUN (Bun unavailable; local GitHub DNS resolution failed). CI status at commit creation: not yet available. Branch protection: disabled on main at reviewed baseline.
- Checklist items remain unchecked until exact-SHA evidence is available. Readiness: NOT VERIFIED.

### Run log — 2026-10-26 (TypeScript worker ingress hardening)
- Reviewed base `daa3995c10f346df8dcf927fae93be81ab15c7f9`; implementation commit: `daa3995c10f346df8dcf927fae93be81ab15c7f9`.
- Closed unauthenticated `/events` and `/runs/{idempotencyKey}` access, bounded streamed event bodies to 64 KiB, added runtime-secret validation and constant-time bearer comparison, and added no-store/nosniff responses.
- Limited the process-local executor to explicit development/test environments. Production/staging/unset environments remain unready and reject processing with HTTP 503 until durable Trigger.dev wiring and canonical tenant binding are implemented.
- Four additional regression tests authored; total worker tests now 9. Runtime execution: NOT RUN.
- GitHub Actions dispatch was attempted and rejected with HTTP 422 because Actions is disabled for this user. Exact SHA `daa3995c10f346df8dcf927fae93be81ab15c7f9`: 0 workflow runs, 0 statuses, 0 check runs. Bun unavailable; local GitHub DNS resolution fails. Branch protection disabled. No deployment.
- Checklist verification count unchanged: 12/112 implemented-unverified, 0/112 verified, 100/112 open/not verified. Readiness: NOT VERIFIED.


### Run log — 2026-10-26 (approval parameter serialization bounds)
- Reviewed live base `516aeb580a3274a6fdcf06fc5af532a4ab482384`; supplied baseline `99893672bbe469e6c8489127203955c68653e242` is an ancestor, with 36 newer commits on live main.
- Implementation commit: [`0666ede5bfa7314ea6c43f021f14439eabd0c399`](https://github.com/SH20RAJ/debo/commit/0666ede5bfa7314ea6c43f021f14439eabd0c399). Documentation pin added after confirming the exact live commit; no verification score changed.
- Added bounded approval parameter canonicalization (256 KiB UTF-8 aggregate, 20,000 nodes, depth 32) and whitespace-free strong signing-secret validation. Added adversarial regression tests and updated the normative security spec.
- This hardens only the token-envelope utility. It does not provide a durable approval ledger, endpoint issuance, atomic consumption, idempotent executor or immutable audit transaction. Write-capable actions remain disabled.
- Tests/typecheck/lint/build/Python/browser/deployment gates: NOT RUN (Bun unavailable; GitHub DNS resolution fails; Actions is disabled). No checklist items newly verified. Readiness: NOT VERIFIED.


### Run log — 2026-10-26 (approval audit append-only guard)
- Reviewed live main base `896c22e40193b74a8b67db333b30d3038a8901a8`; implementation commit: [`ea3f8224011fedae65e836436ab515188f02e73f`](https://github.com/SH20RAJ/debo/commit/ea3f8224011fedae65e836436ab515188f02e73f). Inspected the intervening approval-ledger commit and did not repeat its implementation.
- Added migration `0003_tool_approval_events_append_only.sql` to block ordinary direct UPDATE/DELETE/TRUNCATE of approval lifecycle events; nested FK cascade deletes remain permitted for tenant erasure. Added a role/membership predicate to lazy expiry.
- Added schema/migration and expiry-authorization regression assertions. PostgreSQL cascade behavior and all runtime tests remain unverified.
- Local tests/typecheck/lint/build/migration: NOT RUN (Bun absent; GitHub DNS resolution fails; Actions/status evidence unavailable). No deployment.
- Verification count unchanged: 0/112 verified. Readiness: NOT VERIFIED.
