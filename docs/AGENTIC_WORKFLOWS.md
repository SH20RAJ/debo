# Agentic workflows

Mastra is the reasoning and workflow runtime. Daksha Core owns authorization, canonical data, approvals, and audit. OpenBot provides isolated computer/browser execution.

## Initial agents
Companion, Journal, Memory, Reflection, Planner, Research, Execution Coordinator, Notification. Start with one main agent and typed tools; add subagents only when justified.

## Risk classes
- Read-only retrieval.
- Reversible write (draft, task, note).
- External side effect (send, publish, submit).
- Destructive/financial (delete, purchase, revoke).

Every tool declares scopes, risk, schema, timeout, idempotency, and approval policy. Verify actual tool results; a model claim is not proof of execution.
