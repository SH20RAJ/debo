# Proposed API contracts

These are design contracts, not implemented endpoints.

## Journals
POST/GET /api/v1/journals; GET/PATCH/DELETE /api/v1/journals/:journalId.

## Media
POST /api/v1/media/upload-intents; POST /api/v1/media/:mediaId/complete; GET /api/v1/media/:mediaId/status; GET /api/v1/media/:mediaId/playback.

Upload intents return short-lived signed URLs. Verify ownership, size, MIME, checksum, and quota on completion.

## Memory/search
POST /api/v1/search; GET /api/v1/memories; PATCH/DELETE /api/v1/memories/:memoryId; POST /api/v1/memories/:memoryId/merge.

Search always enforces server-side scope and returns source references.

## Voice
POST /api/v1/voice/sessions; POST /api/v1/voice/sessions/:sessionId/end; POST/DELETE /api/v1/voice/calls/schedules.

Voice credentials are short-lived and room-scoped.

## Agents
POST /api/v1/agent-runs; GET /api/v1/agent-runs/:runId; POST /api/v1/agent-runs/:runId/cancel; POST /api/v1/agent-runs/:runId/approvals/:approvalId.

Writes use typed schemas, server-side policy, and idempotency keys.
