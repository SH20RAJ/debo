# Worker HTTP Boundary Contract

This contract governs the TypeScript worker service in `apps/worker`. It is distinct from the Python document-worker contract.

## Endpoints

- `GET /health`: liveness only. It does not imply that event processing is ready.
- `GET /ready`: returns HTTP 200 only when a strong internal secret is configured and the development/test executor is available. It returns HTTP 503 when authentication is misconfigured or no supported executor is available.
- `POST /events`: internal event ingestion. Requires application-layer bearer authentication before reading the body.
- `GET /runs/{idempotencyKey}`: internal run inspection. Requires the same bearer authentication because run records can contain private workflow output and metadata.

## Internal authentication

- Read `DEBO_INTERNAL_AUTH_SECRET` from runtime configuration only. No repository-known or generated fallback secret is allowed.
- The secret MUST contain at least 32 UTF-8 bytes, contain no whitespace, and be compared in constant time.
- Missing or weak configuration returns HTTP 503. Missing, malformed, or incorrect bearer credentials return HTTP 401.
- Authentication MUST happen before event-body parsing or run-record lookup. Private tunnel/network isolation is defense in depth, not a replacement for this check.

## Request and response bounds

- `POST /events` MUST accept only `application/json`.
- The body MUST be capped at 64 KiB while streaming. `Content-Length` is an early-rejection hint only; the actual streamed bytes MUST also be counted.
- Invalid UTF-8, malformed JSON, unsupported event names and oversized requests MUST return typed errors without echoing payloads or exception details.
- All responses MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

## Executor and production readiness

- The process-local `TaskExecutor` is permitted only when `NODE_ENV` is explicitly `development` or `test`.
- Production, staging, and an unset `NODE_ENV` MUST NOT select the ephemeral executor.
- Until a real durable Trigger.dev adapter is wired to the worker event path, production readiness and event processing MUST fail closed with HTTP 503. The liveness endpoint may remain healthy so orchestration can distinguish a running process from a ready service.
- The event's `workspaceId` and `userId` are data, not authentication. A production adapter MUST resolve canonical tenant identity and membership before database, memory, storage, or connector access; this contract does not claim that work has been completed.
