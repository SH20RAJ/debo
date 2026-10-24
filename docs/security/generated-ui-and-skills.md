# Security: Generated UI, Agent Skills and Tool Execution

**Status:** Normative design guidance for future OpenUI/skill integration. Must be enforced by code and regression tests before production enablement.

## Threat model

Generated components, model text, retrieved documents, web pages, skill packages, MCP server descriptions, browser output and connector results are untrusted. Threats include prompt injection, XSS, confused-deputy actions, cross-tenant access, SSRF, path traversal, credential leakage, unbounded tool loops, malicious dependency installation and false success indicators.

## Required controls

### OpenUI/generated components
- Render only components registered by the application. Reject arbitrary JSX, HTML, scripts, dynamic code, CSS, URLs to fetch or unknown component names.
- Validate structured props and cap total output length, nesting depth, number of components, row counts, chart points and render time.
- Use React-safe rendering. Sanitize only explicitly supported rich-text formats; do not treat HTML sanitization or parsing alone as authorization.
- Never put tokens, secrets, internal prompts, unredacted data or unrestricted source records into generated props.
- Provide a safe text fallback when parsing or rendering fails.
- OpenUI's React renderer can accept a `toolProvider` for `Query()` / `Mutation()` calls. Do not supply an unrestricted MCP client or privileged backend tool map from the client. Start without `toolProvider`; any required tool dispatch must go to a server-owned allowlist, with a fresh session check, tenant scope, schema validation, authorization, rate limits and approval gates.

### Actions
- The renderer emits a typed action request, never an instruction to execute directly.
- Authenticate the session independently and derive user/workspace scope server-side.
- Apply authorization and schema validation at the service boundary before any data read/write or tool call.
- For dangerous or externally visible actions, require a durable approval bound to the actor, workspace, exact normalized action/arguments, risk tier and expiry. Recheck authorization and resource ownership on resume.
- Add idempotency keys and audit events for mutations, retries and denials.
- For LangGraph approvals, use checkpointed threads and `interrupt()` / `Command` only with server-derived tenant-bound thread ownership. Do not allow clients to read or resume arbitrary thread IDs. Reauthenticate and re-authorize every resume; account for re-execution/retries so non-idempotent effects are not duplicated.

### Skills and plugins
- Skills are untrusted data/code regardless of source. Review pinned immutable revisions, provenance, license, dependencies and declared capabilities before enablement.
- No one-click installation or model-authored skill may execute automatically in production.
- Use least privilege and isolated execution; block access to secrets and unrelated tenant data.
- Disable skills without a valid manifest or required review. Log enable/disable/upgrade events and maintain rollback.
- Keep connector credentials encrypted and tenant-scoped; never log secrets.

### Browser, shell and file system
- Place risky tools in isolated workloads, not the edge gateway.
- Prevent SSRF to loopback, private ranges, cloud metadata and internal services; enforce network allowlists and revalidate resolved addresses after redirects and DNS changes.
- Enforce workspace-rooted file operations, reject traversal and symlink escapes, limit file size and sandbox subprocesses.
- Apply CPU, memory, wall-clock, output-size and call-count limits. Require confirmation before deleting, sending, publishing or changing external state.

### Observability
- Redact tokens, emails where not needed, private document text, journal content, prompts and connector payloads by default.
- Keep security logs useful through IDs, action metadata, status codes and provenance pointers without storing full content.
- Do not claim a policy worked unless a test or observable enforcement path proves it.

## Mandatory security tests

Cover unauthenticated requests, forged/expired sessions, workspace spoofing, cross-tenant citations/actions, hostile UI strings, malformed streaming output, XSS, prompt injection, unrestricted `toolProvider` attempts, unapproved high-risk tool requests, expired approval replay, spoofed/cross-tenant graph thread IDs, unauthorized checkpoint resume, duplicated side effects after interrupt/retry, SSRF and redirect handling, file path escapes, skill manifest tampering, revoked credentials and retry idempotency.

Production rollout requires passing the tests on the actual canonical route and verification that legacy routes cannot bypass the same controls.
