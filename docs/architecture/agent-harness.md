# Debo Agent Harness Architecture

**Status:** Target architecture; confirm each capability against implementation and tests.  
**Primary runtime:** LangGraph JS, consistent with [ADR-0004](../adr/ADR-0004-agent-runtime.md).  
**Reference project:** [CowAgent](https://github.com/zhayujie/CowAgent); see [research](../research/cowagent.md).

## Core principle

Adopt useful agent-harness capabilities without importing a second full agent framework. Debo's graph and trusted server code own policy, identity, data access and action execution. The model proposes plans and arguments; it never grants itself authority.

## Execution stages

1. **Authenticate and scope:** validate the Better Auth session or cryptographically verified integration credential; derive user, workspace, membership and plan on the server.
2. **Classify and plan:** transform the request into a typed, bounded plan with an explicit allowed goal, step budget, time budget, tool budget and cancellation token.
3. **Retrieve authorized context:** query canonical Debo records and the selected memory adapter under workspace filters. Return source/provenance IDs and only the minimum necessary content.
4. **Reason through LangGraph:** use typed state, validated node input/output and explicit edges. Specialist behavior may be represented as named nodes/subgraphs. Avoid unconstrained autonomous loops.
5. **Validate citations:** check that each asserted fact maps to authentic authorized source spans or metadata. Reject or qualify unsupported claims.
6. **Propose actions:** map tool requests to a registry of typed schemas and server-owned permission declarations. Validate parameters and apply rate and resource budgets.
7. **Request approval where required:** persist a durable approval record bound to the user/workspace, named tool, normalized arguments, risk tier and expiration. Revalidate permission when resuming. For LangGraph JS, use a configured checkpointer with `interrupt()` / `Command` only after verifying the current API; bind the checkpoint thread to authenticated tenant/user scope on the server, never accept a caller-selected thread as authority, and authorize every resume.
8. **Execute tools:** use existing connector/MCP adapters, never direct model-supplied URLs, identities, or authority. Keep irreversible side effects after the approval interrupt and use idempotency keys so graph replay, retries or resume cannot duplicate external actions. Audit the result.
9. **Return structured output:** stream text, citations, typed UI events and tool status through the existing protocol boundary. OpenUI, if enabled, only renders allowlisted components.
10. **Observe and evaluate:** record bounded/redacted traces, latency, token/tool usage, failures, citation quality and policy denials. Do not log raw private memory by default.

## Skills registry

A Debo skill is a reviewed, versioned workflow—not a trusted security principal.

A skill manifest should declare:
- ID, version, description, source/revision and license.
- Inputs/outputs and schema validation.
- Required capabilities/scopes and allowed tools.
- Required approval tiers and maximum resource budgets.
- Test fixtures, evaluation requirements and provenance.
- Enabled/disabled/trust state, workspace availability and audit history.

Skills should default to disabled until reviewed. Pin external revisions; record provenance and license; scan dependencies; sandbox any executable code. A natural-language skill cannot grant permissions or bypass service-layer checks. Generated or third-party skill updates should be proposals with evaluations and rollback—not silent self-modification.

## Memory and knowledge

Use context/episodic/stable memory as a lifecycle concept, not an instruction to create a second source of truth:
- Neon/Drizzle remains canonical for business state and provenance.
- Raw sources stay in R2.
- The memory adapter stores derived retrieval/index state.
- Consolidation jobs must retain provenance, handle conflicting facts, respect retention and support user correction/deletion.
- Optional entity/relation graphs require a measured retrieval or explainability benefit. Do not add a graph database without evaluation.

## Durable work and scheduling

Keep the accepted Trigger.dev 4.x design for durable tasks where retries, schedules or long processing are required. LangGraph orchestrates reasoning; the workflow engine schedules/delivers durable execution. Keep roles separate. Scheduled jobs need visible state and user controls to pause, edit or cancel. All retries must be idempotent, and workflow identity cannot substitute for user authorization.

## Sandboxing browser, shell and file tools

High-risk tools belong in an isolated container or dedicated worker—not inside the web/Cloudflare request path. Enforce outbound network allowlists, SSRF and private-address blocking, DNS/IP revalidation, filesystem sandboxing, per-job permissions, CPU/memory/time limits, secret redaction and audit trails. Destructive or externally visible operations require human approval.

## Observability and evals

Continue the existing OpenTelemetry, LangSmith and Sentry baseline unless an ADR-backed evaluation shows a gap. Consider Langfuse only if a specific self-hosting/evaluation requirement is missing and data handling/cost are acceptable. Redact credentials and personal source content. Keep evaluation data synthetic or consented and define measurable outcomes (citation precision, unsupported claims, retrieval recall, authorization failures, tool success rate and latency) before optimizing.

## Invariants

- Permission checks run in deterministic server code before reading data or executing actions.
- Checkpoint/thread identifiers are not authorization credentials. Every graph read, resume and cancellation must be scoped to the authenticated owner and workspace; reject cross-tenant thread spoofing.
- Interrupted graph nodes may re-run on resume. Place external side effects only after the appropriate authorization/approval point and make them idempotent.
- Every DB, storage, cache and memory lookup is tenant-scoped.
- Every graph and tool call is bounded, cancellable and auditable.
- Untrusted memory, source content, skill prompts and model output cannot change system policy.
- The user can inspect and revoke connectors, skills, API keys, sessions and schedules.
- A capability is not marked implemented until real behavior and regression tests prove it.
