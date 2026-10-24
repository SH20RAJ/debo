# ADR-0018 — Bounded Generative UI and Agent-Harness Patterns

## Status

**proposed — implementation, compatibility, license and security validation pending**

## Context

Debo's current architecture specifies LangGraph JS as the agent runtime, AG-UI as the agent-to-UI protocol boundary, a Debo-owned Radix/Tailwind design system, Trigger.dev for durable workflows, and provider abstractions for memory and connectors. OpenUI Lang offers a way for models to compose interactive UI from a defined component library. CowAgent is a useful reference for planner/skills/memory/tool/knowledge integration, but it is a separate, Python-oriented application with powerful local tools.

This decision is supported by the following research, architectural, and security documents:
- [OpenUI Lang Architecture & Evaluation](../research/openui.md)
- [CowAgent Pattern Review & Adaptation Plan](../research/cowagent.md)
- [Comprehensive OSS Integration Scorecard](../research/oss-integration-scorecard.md)
- [Generative UI Architecture Specification](../architecture/generative-ui.md)
- [Agent Harness Architecture Specification](../architecture/agent-harness.md)
- [Security: Generated UI, Agent Skills & Tool Execution](../security/generated-ui-and-skills.md)

The repository needs evidence-based evolution—not a parallel framework for every feature. Reported production authentication and mock behavior must be fixed before exposing more generated interactions.

## Proposed decision

1. Evaluate OpenUI Lang as an optional renderer inside the existing web UI. Keep AG-UI and the Debo design system as the application/protocol boundary.
2. Use only a Debo-owned component allowlist with schema-validated props. Rendered components cannot authorize operations; all actions are separately authenticated and authorized on the server.
3. Preserve LangGraph JS as the sole primary agent orchestration runtime. Use LangChain JS packages only where specific model/retriever/tool integration gaps justify them.
4. Adapt CowAgent patterns—typed planning, skill manifests, layered memory lifecycle, bounded specialist agents, visible scheduling and tool registry—within Debo's existing architecture. Do not import or deploy the full CowAgent application as a second runtime.
5. Keep Better Auth, Neon/Drizzle, R2, the memory provider abstraction, Trigger.dev, MCP, Composio/Nango and current OTel/LangSmith/Sentry decisions unless new research and an ADR-backed reason justify change.
6. Run a feature-flagged proof of concept and license/security/compatibility review before adding any OpenUI package to the lockfile.
7. Do not add a second workflow engine, vector database, agent framework, telemetry stack or UI library without a measured gap and documented migration plan.

## Alternatives considered

- **Install CowAgent wholesale:** deferred/rejected for the primary web app due to language/runtime gap, broader local-machine tool privileges and overlap with existing Debo services. Use as a design reference.
- **Allow arbitrary generated JSX/HTML:** rejected as an unsafe execution/rendering model.
- **Replace AG-UI with OpenUI:** rejected; the projects address different layers. OpenUI renders generated components; AG-UI remains the event/protocol boundary.
- **Adopt another agent framework alongside LangGraph:** rejected unless ADR-0004 is formally reconsidered based on a demonstrated deficiency.
- **Install every OSS candidate:** rejected due to dependency bloat, overlapping responsibilities, runtime incompatibility and increased operational risk.

## Consequences

**Positive:** adaptive evidence-focused UX, better model interaction affordances, reusable skills/tools, and clearer separation among the planner, runtime, UI, permissions and durable work.

**Costs/risks:** generated UI introduces parser, accessibility, XSS and action-validation risks; a broader agent harness adds debugging and governance requirements; added dependencies increase bundle size and maintenance. These risks justify feature flags, a small prototype, adversarial tests and measured rollout.

## Validation required before acceptance

- Verify current official packages, releases, peer dependencies, licenses and actual deployment/runtime compatibility.
- Build and test a minimal registered-component renderer with a safe fallback.
- Add integration tests for sessions, tenant scope, action approval, source provenance, malformed streams, hostile output and accessibility. Verify that OpenUI `toolProvider` is not unrestricted, graph thread IDs cannot cross tenant boundaries, and LangGraph interrupt/resume cannot duplicate side effects.
- Reproduce the actual build and run frozen install, typecheck, lint, unit/security tests, production build and browser tests.
- Verify canonical production routing and close or secure every legacy bypass path.
- Update research and status docs with evidence. Only then may this ADR become accepted.

## Exit strategy

The renderer is behind a typed Debo UI adapter and feature flag. If OpenUI becomes unsuitable, disable the adapter and retain the same Debo components, backend events, authorization rules and plain-text path. LangGraph nodes and skill contracts remain independent of CowAgent. No canonical business data is owned by an external agent framework.
