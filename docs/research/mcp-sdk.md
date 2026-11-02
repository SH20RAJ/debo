# Model Context Protocol (MCP) TypeScript SDK

## Problem solved

The official TypeScript SDK implements MCP servers and clients and tracks the current protocol revisions.

## Current baseline — rechecked 2026-10-29

- **MCP specification:** 2026-07-28.
- **SDK line:** v2 stable.
- **Server package:** `@modelcontextprotocol/server`.
- **Client package:** `@modelcontextprotocol/client`.
- **Remote transport:** Streamable HTTP.
- **Local transport:** stdio.
- **Legacy HTTP+SSE:** deprecated by the 2026-07-28 specification.
- **Streamable HTTP method behavior:** the 2026-07-28 baseline removes the standalone GET stream endpoint; GET and DELETE to `/mcp` must return `405 Method Not Allowed`. The official v2 server transport documents this behavior.

## Debo fit

Debo uses MCP as its external agent/context boundary. `apps/mcp/` remains a dedicated adapter over Debo domain services so authentication, tenant isolation, audit policy, and business state do not depend on the protocol implementation.

## Versioning rule

Pin exact SDK package versions during Phase 1 after an implementation spike. Re-check migration notes before upgrading protocol eras or SDK major versions.

## Benchmark status

No Debo-run protocol latency or throughput benchmark is claimed here. Any performance number must name its source and measurement environment.

## Sources

- https://github.com/modelcontextprotocol/typescript-sdk
- https://modelcontextprotocol.io
- https://ts.sdk.modelcontextprotocol.io/v2/
- https://blog.modelcontextprotocol.io/posts/2026-07-28/


## Repository compatibility recheck — 2026-11-02

The official 2026-07-28 release is the modern stateless protocol, not a version label for the older `initialize` handshake. The official release notes state that `initialize`/`initialized` and `Mcp-Session-Id` were retired; requests carry per-request metadata and the standard Streamable HTTP headers `MCP-Protocol-Version`, `Mcp-Method`, and applicable `Mcp-Name`. Header/body disagreement is rejected by the official v2 handler. Cacheable list/read responses carry `ttlMs` and `cacheScope`.

The official TypeScript SDK v2 migration guide specifies:
- HTTP modern serving through `createMcpHandler(factory)` from `@modelcontextprotocol/server`.
- Modern stdio serving through `serveStdio(factory)`.
- A hand-constructed `Server`/`McpServer` remains in the legacy 2025 era unless the modern serving entry/version is explicitly selected.
- The modern protocol has no `initialize` handshake or `Mcp-Session-Id`; `server/discover` is the capability-discovery RPC.
- Modern Streamable HTTP notification POSTs do not use the old notification channel; accepted notification POSTs receive HTTP 202 with no body.
- In-process conformance tests should drive `createMcpHandler` with the official `StreamableHTTPClientTransport`.

Primary sources:
- Specification release (2026-07-28): https://blog.modelcontextprotocol.io/posts/2026-07-28/
- TypeScript SDK v2 migration guide: https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/migration/support-2026-07-28.md

### Debo repository observation

At the audited main SHA `df6013a2c03c352312e46394c1e6251e92092c22`:
- `apps/mcp/src/index.ts` constructs the custom `DeboMcpServer` and exposes `Bun.serve({ fetch: server.createHttpHandler() })`; it does not wire the official HTTP or stdio serving entry.
- `packages/mcp/src/server.ts` dispatches `initialize`, `notifications/initialized`, and `ping`, but has no `server/discover` handler and does not inspect the modern standard routing headers.
- `MCP_PROTOCOL_VERSION` is set to `2026-07-28`, while `apps/mcp/tests/mcp.test.ts` asserts the legacy `initialize` handshake returns that value. This does not prove modern protocol conformance.
- `apps/mcp/package.json` and `packages/mcp/package.json` do not declare `@modelcontextprotocol/server`; the root `bun.lock` contains no `@modelcontextprotocol/*` package.
- The custom request parser does enforce a 1 MiB streamed-body limit and authenticates before parsing; these protections must be preserved during SDK migration.
- The process-local rate limiter is bounded and documented as non-distributed; production still requires shared/edge rate limiting.

The conformance gap is tracked in existing P0 ticket DEBO-0022. No SDK dependency was added during this research update. The accepted ADR-0007 is the architectural authority; this research note does not change the decision or claim that the SDK is installed, integrated, tested, or production verified.
