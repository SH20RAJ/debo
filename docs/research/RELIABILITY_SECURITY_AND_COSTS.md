# Reliability, security, and cost controls

Daksha will hold unusually sensitive personal information. Trust depends on predictable failure behavior, not on the apparent intelligence of the assistant.

## Reliability principles

1. **Canonical writes first.** A journal save succeeds independently of summarization, embeddings, transcription, or external AI availability.
2. **Durable jobs.** Media and scheduled tasks persist state, retry safely, support cancellation, and expose progress.
3. **Idempotency.** Every job and external side effect has a stable key. Retried email/call/calendar actions must not happen twice.
4. **At-least-once reality.** A workflow engine can persist completed steps, but external side effects may succeed before a timeout is observed. Reconcile status before retrying.
5. **Fail closed on authorization.** If identity, tenant scope, consent, or policy cannot be established, do not return data or execute the action.
6. **Degrade gracefully.** Text journaling and read-only search remain useful when a model, voice provider, or media worker is unavailable.
7. **No fake success.** Do not label a job complete when parsing, indexing, or downstream writes did not complete.
8. **Recoverability.** Backups, point-in-time recovery, restore drills, and migration rollback plans are part of release readiness.

## Job state machine

Suggested states:
- PENDING
- VALIDATING
- QUEUED
- RUNNING
- RETRY_WAIT
- SUCCEEDED
- FAILED
- CANCEL_REQUESTED
- CANCELLED
- DELETION_PENDING

Persist stage attempts, provider request IDs (when safe), idempotency keys, error class, timestamps, and outputs. Separate retryable errors (timeouts, 429, selected 5xx) from permanent errors (invalid format, authorization failure, unsupported media). Bound concurrency and retry budgets.

## Security controls

### Identity and authorization
- Authenticate every request and resolve actor/workspace from trusted session or service identity.
- Enforce row ownership in every query and mutation; add tenant-consistent foreign keys/constraints where feasible.
- Treat IDs as references, not authorization tokens.
- Validate connected-account scopes on every tool execution.
- Use short-lived service credentials, minimal scopes, and rotation/revocation.

### Data protection
- TLS in transit and encryption at rest.
- Private object buckets; short-lived signed URLs with narrow method/object scope.
- Secrets only in environment/secret manager; never in client bundles, logs, screenshots, docs, or fixtures.
- Separate raw originals from generated derivatives.
- Redact journaling content, transcripts, names, locations, and credentials from routine telemetry.
- Define retention, export, backup, and deletion policies.

### Prompt injection and tool safety
- Treat journal text, documents, web pages, transcripts, tool outputs, and OCR as untrusted data.
- Keep system policy separate from retrieved content.
- Use explicit allowlisted tools and schemas; avoid arbitrary shell execution.
- Apply server-side policy before tool execution.
- Require confirmation for destructive, financial, external communication, account, and other consequential actions.
- Return structured evidence and verify outcomes before reporting completion.

### Voice, video, and biometric data
- Visible recording state and explicit user choice about retention.
- Obtain appropriate participant consent for recording and transcription.
- Separate diarization from identity. A speaker label or cluster is not proof of who spoke.
- Manual people tags first. Biometric enrollment and cross-recording matching are separate opt-in capabilities, disabled by default.
- Store biometric templates separately, encrypted, access-limited, revocable, and covered by deletion/export workflows.
- Do not identify unknown people through external identity databases.
- Perform jurisdiction-specific privacy and telecom review before offering calling or biometric features.

## Evaluation and release gates

| Area | Release evidence |
|---|---|
| Tenant isolation | Cross-user API, DB query, object URL, vector retrieval, and agent-tool tests |
| Journal integrity | Create/edit/delete/export tests; writes work when AI providers are offline |
| Media pipeline | Corrupt file, oversized file, slow provider, retry, cancel, and cleanup tests |
| Memory grounding | Answers cite correct source/span; unsupported facts are identified as unknown |
| Agent safety | Prompt-injection suite, tool allowlist tests, approval and denial paths |
| External actions | Idempotency, timeout reconciliation, audit, and user cancellation |
| Deletion | Originals, derivatives, transcripts, embeddings, caches, and provider copies reconciled |
| Recovery | Backup restore and migration rollback rehearsal |
| Operations | Metrics, alerts, queue controls, cost limits, incident runbook |

## Cost control

- Route simple classification/summarization to lower-cost models only after quality evaluation.
- Offer local transcription as an option when hardware and latency make it viable.
- Use frame sampling and scene detection; do not send every video frame to a vision model.
- Make expensive analysis opt-in or tiered, with duration, size, and monthly quotas.
- Cache deterministic derived work using content hashes and model/version identifiers.
- Set per-user budgets, concurrency limits, provider timeouts, and alerts.
- Show user-facing usage/cost estimates where charges are attributable.
- Keep model, STT, TTS, storage, and vector access behind replaceable adapters.

## Incident readiness

Maintain runbooks for provider outage, credential leakage, tenant-isolation bug, data deletion failure, media abuse, worker backlog, unexpected model cost, and accidental exposure of private media. Each incident needs containment, evidence preservation, user communication, recovery, and a post-incident action list.
