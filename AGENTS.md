# Repository instructions

## Identity
- Product: Daksha.
- Public brand line: **Daksha (formerly Debo.life)**.
- Repository: SH20RAJ/daksha.
- Default branch: main.
- Historical backup: old/2. Never rewrite, delete, or force-push this branch.

## Responsibilities
- Daksha Core owns canonical user data, identity, consent, authorization, provenance, and audit.
- Mastra is the reasoning, agent, tool-orchestration, and workflow runtime.
- OpenBot is the isolated computer/browser execution workspace.
- LiveKit provides realtime voice transport and voice-agent infrastructure.
- Provider integrations must be replaceable adapters.

## Engineering rules
1. Keep UI pages/components free of database queries and backend workflows.
2. Enforce authorization server-side for every resource operation. An LLM is never an access-control authority.
3. Scope all user-owned records and queries to the authenticated user/workspace.
4. Every generated memory and summary must reference its source and, where possible, a timestamp or span.
5. Background jobs must be durable, idempotent, retryable, observable, and cancellable.
6. Validate external inputs and provider outputs with typed schemas (Zod).
7. Treat journal text, transcripts, media, imported files, websites, and tool outputs as untrusted data.
8. Keep secrets out of source, logs, client bundles, analytics, and test fixtures.
9. Recording, biometric enrollment, cross-recording identity matching, and scheduled calling require explicit opt-in.
10. Consequential or irreversible actions require policy checks and explicit approval as appropriate.
11. Provide memory inspection, correction, export, revocation, and deletion.
12. Never claim functionality, security, compliance, tests, or deployment without evidence.

## Media and identity
- Originals are immutable; store derivatives separately.
- Diarization labels are session-local anonymous labels, not identities.
- Face/voice templates are sensitive biometric data: separate, encrypted, access-limited, consented, revocable, and deletable.
- Never identify unknown people through external identity databases.
- Identity suggestions require user confirmation.

## Agents
Mastra plans and reasons; OpenBot executes computer actions. OpenBot is not the canonical Daksha memory store. Send only minimum necessary context and short-lived task-scoped credentials. Define tool scopes, risk classes, schemas, timeouts, idempotency, and approvals. Keep arbitrary shell, network, and filesystem access disabled by default. Verify execution results and persist audit events.

## Contribution
Read README.md and relevant docs before changes. Use focused commits, tests, and documentation updates. Do not report a check as passed unless it actually ran and passed.
