# Observability and testing

## Tools
OpenTelemetry, Sentry, Langfuse, PostHog, Vitest, Playwright, contract and security suites.

Redact journals, transcripts, media URLs, names, and biometric data from routine telemetry. Use synthetic fixtures.

## Metrics
Upload/processing success, queue age, transcription latency/accuracy, media analysis cost, memory recall precision, provenance coverage, voice latency, agent task success, policy rejection, approval correctness, deletion completion.

## Test layers
Unit/state machine; API/provider contracts; database/storage/workflow integration; tenant isolation and IDOR; prompt injection; signed URL abuse; synthetic audio/video; transcript/diarization/memory evaluations; end-to-end capture/search/voice/approval/deletion; concurrency/load.

Record commit, environment, migrations, exact commands, outcomes, known issues, and rollback plan per release.
