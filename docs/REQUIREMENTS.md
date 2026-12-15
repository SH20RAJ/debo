# Requirements

## Functional
- Users can authenticate, manage sessions, and revoke connected integrations.
- Users can create, edit, search, export, and delete text journals.
- Users can upload audio/video through short-lived signed upload URLs.
- Users can see processing progress and retry eligible failures.
- Audio transcripts have timestamps and session-local speaker labels.
- Video scenes/frames are searchable and linked to source timestamps.
- AI summaries and memories link to their source records.
- Users manage people profiles and confirm or reject suggested associations.
- Biometric enrollment and cross-recording matching are separate opt-in features.
- Companion chat and voice use the same authorized memory/tools.
- Agents expose run status, cancellation, audit, and approval state.
- High-impact or irreversible actions require explicit approval.

## Non-functional
- Strict server-side tenant isolation.
- Encryption in transit and at rest.
- Idempotent, retryable, observable processing.
- Provenance and deletion lineage.
- Redacted logs and analytics.
- Rate limits, quotas, media limits, and provider cost controls.
- Backups and tested restore procedures.
- Model/provider evaluation for accuracy, latency, and grounding.
