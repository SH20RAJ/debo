# Privacy and security

Daksha handles journals, recordings, faces, voices, relationships, and personal context. Privacy is a design constraint.

## Data classes
Account data; journal content; source media; derived transcripts/summaries/embeddings; biometrics; integration credentials.

## Baseline
TLS and encryption at rest; strict tenant isolation; private object storage; short-lived signed URLs; least-privilege service credentials; secret manager; redacted telemetry; quotas/rate limits; backups and restore tests.

## Consent
Separate, revocable consent for recording/transcription, saving live sessions, biometric enrollment, cross-recording matching, scheduled calls, and external integrations/actions.

## User controls
Inspect, correct, merge, export, revoke, and delete memories and data. Deletion propagates through originals, derivatives, transcripts, embeddings, caches, and provider copies.

## Agent security
Imported content is untrusted. Use allowlisted tools, server-side authorization, risk classification, human approvals, and append-only audit. Keep arbitrary shell access disabled by default.

Obtain jurisdiction-specific privacy and telecom review before launch. This document is an engineering baseline, not legal advice.
