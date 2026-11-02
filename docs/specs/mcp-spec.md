# Normative Specification: Model Context Protocol (MCP)

This document is normative. The Debo MCP server MUST conform to the pinned MCP specification and SDK version used by the implementation.

## 1. Protocol & Transport

1. **Protocol baseline:** MCP 2026-07-28 unless a later version is explicitly accepted by ADR.
2. **SDK:** official MCP TypeScript SDK v2.
3. **Remote transport:** Streamable HTTP at `https://mcp.debo.life/mcp`.
4. **Local transport:** stdio.
5. **Legacy HTTP+SSE:** MUST NOT be Debo's primary remote transport.
6. **Authentication:** remote requests MUST satisfy Debo's configured authentication mechanism before tool/resource dispatch.
7. **Authorization:** every tool/resource operation MUST resolve tenant context and verify required capabilities deterministically.
8. **Protocol compliance:** wire behavior MUST follow the pinned official spec/SDK rather than hand-written approximations.
9. **2026-07-28 HTTP methods:** `/mcp` is POST-only. GET and DELETE requests MUST return `405 Method Not Allowed` with `Allow: POST`; GET MUST NOT return a metadata JSON object or open the removed standalone GET stream. The separate `/health` endpoint may use GET.

## 1A. MCP 2026-07-28 modern wire conformance

The selected baseline is the modern stateless protocol, not the 2025 `initialize` era.

- Modern Streamable HTTP MUST NOT require or emit `initialize`, `notifications/initialized`, or `Mcp-Session-Id`. The modern method registry does not include legacy `ping`.
- Every modern request carries the reserved per-request `_meta` envelope as defined by the pinned specification. Client metadata is descriptive and MUST NOT be used as Debo identity or authorization.
- Modern request POSTs MUST include `MCP-Protocol-Version: 2026-07-28` and `Mcp-Method`; `Mcp-Name` is required for methods whose body binds a tool name, resource URI, or task identifier. The server MUST validate the standard headers against the JSON-RPC body before dispatch. A mismatch MUST return HTTP 400 and JSON-RPC `-32020` (`HeaderMismatch`).
- Implement `server/discover` for capability discovery. A modern-only client pinned to 2026-07-28 MUST be able to use the server without a legacy fallback.
- Cacheable `tools/list`, `prompts/list`, `resources/list`, and `resources/read` results MUST include `ttlMs` and `cacheScope`; absent an explicit policy, use `ttlMs: 0` and `cacheScope: "private"`.
- The 2026-07-28 Streamable HTTP revision defines no client-to-server notifications. If a notification POST is accepted, respond HTTP 202 with an empty body; do not serialize a JSON-RPC response.
- Use the official SDK v2 modern serving entries: `createMcpHandler(factory)` for HTTP and `serveStdio(factory)` for stdio. A hand-constructed SDK server defaults to the legacy era unless the modern entry is explicitly selected.
- Legacy compatibility, if retained, MUST be a separately negotiated/tested path and MUST NOT be labelled as modern 2026-07-28 behavior.

Primary references: https://blog.modelcontextprotocol.io/posts/2026-07-28/ and https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md.

## 2. Tool Output Security

- Tool outputs containing user source material MUST be clearly delimited as untrusted source data before entering model context. Source-controlled opening/closing tags matching the selected delimiter MUST be escaped before wrapping, including case and whitespace variants, so payload text cannot terminate or nest the server-owned boundary.
- Tools MUST NOT return OAuth credentials, session tokens, API secrets, or other credential material.
- Tool responses MUST conform to `docs/contracts/mcp.md`.

## 3. API-key capability enforcement and destructive tools

- An authenticated first-party API key MUST carry a validated, allowlisted scope set into MCP dispatch. `debo_search_memory` and `debo_recall` require `memory.read`; `debo_get_source` additionally requires configured R2 storage and a canonical source lookup. `debo_get_memory` MUST NOT be advertised until its implementation exists. Write-capable tools such as `debo_save_memory` and `debo_update_memory` MUST remain unavailable until the server-owned approval/executor lifecycle is verified; when re-enabled, they MUST require `memory.write` plus the applicable approval policy.
- `read` and `write` are compatibility aliases for the corresponding memory scope only. Write MUST NOT imply read. Wildcards and unknown scope names MUST NOT grant access.
- The server MUST filter `tools/list` by the caller's API-key scopes and MUST recheck the required scope at `tools/call`; hiding a tool from discovery is not authorization.
- Tools without a reviewed scope mapping MUST be unavailable. Permanent memory deletion (`debo_forget_memory`) MUST NOT be advertised or executed until a server-owned approval record, atomic one-time consumption, and a safe executor are wired and verified.
- Signed internal bearer contexts are still subject to canonical membership/role resolution. These API-key scope controls do not substitute for tenant-bound data queries or approval controls.


## 4. MCP HTTP request and response hardening

- The remote POST handler MUST accept application/json only and MUST enforce a 1 MiB actual streamed-byte ceiling. Content-Length is an early-rejection hint, never the sole limit. Invalid UTF-8, malformed JSON, and invalid JSON-RPC envelopes MUST fail before dispatch.
- The handler MUST validate the JSON-RPC version, bounded method name, ID shape, and object-shaped params. Tool names and arguments MUST be validated by the dispatcher; search/recall text is limited to 2,048 characters and result limits to integers from 1 through 25.
- Auth resolver and tool execution exceptions MUST return generic errors and MUST NOT disclose raw provider/database exception text. All POST success/error responses MUST set Cache-Control: no-store and X-Content-Type-Options: nosniff.
- Dynamic resource paths MUST be exact allowlisted paths; repeated/unknown query parameters MUST be rejected. Untrusted HTML/SVG text MUST be escaped. Caller-supplied confidence values MUST NOT be displayed as verified citations, and approval preview buttons MUST remain inert until a real approval workflow is wired.
- R2 upload/download pre-signed URLs MUST never exceed 900 seconds. The storage service MUST reject invalid or overlong TTL values regardless of caller.
- The process-local rate limiter MUST cap distinct identity buckets at a configured positive safe-integer maximum (default 10,000). When capacity is needed, expired buckets MUST be reclaimed; active buckets MUST NOT be evicted to reset a caller's quota. If the cap remains full, new distinct identities MUST fail closed with HTTP 429 until an active window expires.
- Because this limiter is process-local, production ingress MUST also enforce shared/edge rate limits; per-process counters do not provide a global quota.
- `debo_get_memory` MUST NOT be advertised until a canonical tenant-scoped implementation exists. `debo_get_source` MUST be advertised only when both R2 storage and a canonical source lookup are configured; the lookup MUST filter by both `source_id` and authenticated `workspace_id`. Only `ready` rows with a non-null canonical `raw_storage_key` may be previewed. The dispatcher MUST independently validate row identity, tenant, readiness and the exact storage-key namespace before signing. Caller-supplied filenames MUST be rejected. Missing storage MUST never be replaced with a mock URL.
