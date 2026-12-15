# Developer productivity and engineering workflow

The goal is to reduce time-to-verified-feature, not merely time-to-generated-code. Prefer boring, typed boundaries and fast feedback over a large framework stack.

## Repository structure

Use a pnpm workspace with Turborepo when multiple packages need shared contracts. Keep services deployable independently but avoid premature microservices.

~~~text
apps/
  web/                  Next.js client and server-rendered UI
  api/                  Daksha Core API
  agent/                Mastra agents, tools, and workflows
  worker-media/         isolated media processing entry point
  voice/                LiveKit agent entry point (later)
packages/
  contracts/            Zod input/output schemas and API types
  db/                   Drizzle schema, migrations, query functions
  auth/                 session and identity helpers
  policy/               authorization, consent, approvals, risk classes
  domain/               journal, memory, people, tasks use cases
  providers/             model, storage, STT, TTS, OCR adapters
  observability/        redaction, trace helpers, metrics
  ui/                    shared presentation components
docs/
  research/
  DECISIONS/
~~~

Keep UI pages and React components out of database access. Pages call typed server functions/API routes; application services enforce policy and call repositories.

## Minimum developer toolchain

- Node.js LTS supported by the chosen packages; pin the exact version in .nvmrc or .node-version.
- pnpm with a committed lockfile.
- Turborepo for build/test/lint/typecheck task caching when the monorepo is useful.
- TypeScript strict mode, Zod at trust boundaries, ESLint/Prettier or one consistent formatter.
- Vitest for unit tests; Playwright for end-to-end journeys.
- GitHub Actions for install, lint, typecheck, tests, build, dependency/security checks.
- Renovate or Dependabot for visible, reviewable dependency updates.
- Changesets when independently versioned packages are introduced; do not add it on day one if there are no packages to release.

## Coding-agent workflow

Give coding agents a durable project contract in AGENTS.md:
1. Read the README, architecture, relevant ADR, and security rules before editing.
2. Inspect the existing implementation before creating a competing subsystem.
3. Work in a focused branch or the explicitly requested branch; never force-push protected or backup branches.
4. State the user-visible outcome and acceptance criteria before coding.
5. Implement one vertical slice with schema, server logic, UI, and tests.
6. Run the exact checks; report command and result without inventing success.
7. Update docs/ADR when public contracts or security boundaries change.
8. Do not commit secrets, real journals, recordings, biometric templates, or production exports.

Recommended reusable task prompt format:
- Context: problem, current files, architecture boundaries.
- Scope: exact files/features in and out.
- Acceptance: observable behavior and failure behavior.
- Security: actor, resource scope, consent, approval, audit.
- Tests: expected unit/integration/e2e cases.
- Delivery: commit, test output, known limitations.

## CI pipeline

Required checks on every pull request:
- Frozen lockfile install.
- Formatting/lint.
- TypeScript typecheck.
- Unit tests.
- API/schema contract tests.
- Build.
- Secret scanning and dependency audit.
- Database migration validation.
- Playwright smoke tests for selected high-value journeys.

Nightly or scheduled:
- Full browser suite.
- Tenant-isolation/IDOR regression suite.
- Prompt-injection and tool-policy evaluations.
- Dependency update checks.
- Performance and media fixture evaluations.

A green unit test suite does not prove provider connectivity, durable retries, deletion propagation, or production readiness. Keep a release checklist with exact evidence.

## Fast test strategy

- Unit-test pure domain rules, policy decisions, parsers, and state machines.
- Mock external model/STT/TTS/storage providers with contract-faithful responses.
- Run integration tests against disposable PostgreSQL and object storage where practical.
- Use synthetic text/audio/video fixtures with known transcripts, timings, and expected scenes.
- Test timeout, quota, retry, cancellation, malformed output, provider 429/5xx, and network loss.
- Use Playwright for text journaling, upload progress, memory correction, approval, export, and deletion.
- Maintain a small golden evaluation set for grounded answers, source citation, memory recall, and refusal/policy boundaries.

## Observability and iteration

Use OpenTelemetry-compatible traces across API → workflow → provider → worker. Add an application error platform (for example Sentry) and select one LLM trace/evaluation platform (for example Langfuse or Phoenix). Do not duplicate three tracing systems.

Track:
- Capture success and time to first usable result.
- Media processing queue age, stage failures, retries, and cost.
- Memory retrieval relevance and source coverage.
- Voice first-audio latency, interruption behavior, and failure rate.
- Tool-call success, policy denials, approvals, and ambiguous execution outcomes.
- Deletion completion and provider reconciliation.

Default telemetry must redact user content, transcripts, names, precise locations, signed URLs, and credentials. Use synthetic data in demos and evaluation.

## Build-speed rules

- Scaffold only the smallest working vertical slice.
- Generate schemas/types from a canonical contract; avoid duplicate hand-maintained DTOs.
- Add a provider adapter only when a second provider is likely or the boundary is unstable.
- Keep architecture decisions short and reversible.
- Use one database, one job engine, one agent framework, and one primary vector index initially.
- Maintain docs/IMPLEMENTATION_PLAN.md with measurable acceptance criteria and docs/PROJECT_STATUS.md only when there is evidence to update it.
- Prefer fixing the root cause over adding generic fallback paths that mask failure.
