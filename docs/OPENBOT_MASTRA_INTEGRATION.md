# OpenBot + Mastra integration

## Responsibility split
- Mastra: reason, retrieve context, plan, choose typed tools, orchestrate workflows.
- OpenBot: execute bounded computer/browser tasks in isolated workspaces.
- Daksha Core: identity, scopes, policy, approval, audit, and canonical memory.
- AG-UI/MCP: optional integration protocols after compatibility tests.

## Lifecycle
User request -> Mastra plan -> risk classification -> Daksha policy -> optional approval -> scoped OpenBot task -> execution/progress -> result verification -> audit and response.

## Requirements
Pin compatible versions; verify licenses and deployment model. Never send raw DB credentials. Use task-scoped short-lived tokens, restricted network/filesystem/shell/browser access, typed schemas, prompt-injection defenses, cancellation, and complete audit. OpenBot must not write canonical journal/memory records directly.

## Proof of concept gates
Mastra starts a bounded task; structured status/results return; approval gates work; policy rejection fails closed; tenant isolation holds; audit persists; workspace limits are tested.
