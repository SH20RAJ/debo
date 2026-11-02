# Worker HTTP Boundary Contract

This contract governs the TypeScript worker service in `apps/worker`. It is distinct from the Python document-worker contract.

## Endpoints

- `GET /health`: liveness only. It does not imply that event processing is ready.
- `GET /ready`: returns HTTP 200 only when a strong internal secret is configured and the development/test executor is available. It returns HTTP 503 when authentication is misconfigured or no supported executor is available.
- `POST /events`: internal event ingestion. Requires application-layer bearer authentication before reading the body.
- `GET /runs/{idempotencyKey}`: internal run inspection. Requires service authentication plus canonical tenant/actor authorization because run records can contain private workflow output and metadata. A global key-only lookup is prohibited.

## Internal authentication

- Read `DEBO_INTERNAL_AUTH_SECRET` from runtime configuration only. No repository-known or generated fallback secret is allowed.
- The secret MUST contain at least 32 UTF-8 bytes, contain no whitespace, and be compared in constant time.
- Missing or weak configuration returns HTTP 503. Missing, malformed, or incorrect bearer credentials return HTTP 401.
- Authentication MUST happen before event-body parsing or run-record lookup. Private tunnel/network isolation is defense in depth, not a replacement for this check.
- `DEBO_INTERNAL_AUTH_SECRET` authenticates the calling service only; it MUST NOT be treated as a workspace or user identity. The `workspaceId` and `userId` fields in a `DeboEvent` are untrusted assertions, not authorization claims.
- Before any database, memory, storage, or connector effect, the event consumer MUST resolve the referenced source/connection from canonical Neon state, verify that its workspace matches the event, and verify the actor's current active membership or an explicitly authorized server-owned service principal. Missing, deleted, mismatched, or revoked entities MUST fail closed.
- Run inspection MUST derive/verify trusted tenant and actor context independently of the idempotency key, then constrain lookup by the key and canonical workspace/user or a narrowly defined service policy. An idempotency key, caller-supplied workspace query parameter, or shared internal bearer alone MUST NOT authorize access to a run. Cross-tenant and nonexistent records SHOULD return the same not-found response.

## Request and response bounds

- `POST /events` MUST accept only `application/json`.
- The body MUST be capped at 64 KiB while streaming. `Content-Length` is an early-rejection hint only; the actual streamed bytes MUST also be counted.
- Invalid UTF-8, malformed JSON, unsupported event names and oversized requests MUST return typed errors without echoing payloads or exception details.
- All responses MUST set `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

## Executor and production readiness

- The process-local `TaskExecutor` is permitted only when `NODE_ENV` is explicitly `development` or `test`.
- Production, staging, and an unset `NODE_ENV` MUST NOT select the ephemeral executor.
- Until a real durable Trigger.dev adapter is wired to the worker event path, production readiness and event processing MUST fail closed with HTTP 503. The liveness endpoint may remain healthy so orchestration can distinguish a running process from a ready service.
- The current process-local executor's `/runs` route is development/test-only and MUST NOT be exposed as a shared multi-tenant inspection API. Production run inspection requires a durable tenant-bound ledger and the same canonical authorization boundary as event processing.
- The event's `workspaceId` and `userId` are data, not authentication. A production adapter MUST resolve canonical tenant identity and membership before database, memory, storage, or connector access; this contract does not claim that work has been completed.
