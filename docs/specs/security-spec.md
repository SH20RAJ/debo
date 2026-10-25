# Normative Specification: Security Architecture

This document is a normative specification using RFC 2119 language.

---

## 1. Authorization & Tenant Isolation

1. **Non-LLM Authority Invariant**: The Large Language Model MUST NOT be the authority for permissions. All access controls, tenant scoping, and authorization checks MUST be enforced deterministically by Debo application code.
2. **Tenant Scoping**: Every database query, vector search, storage lookup, and cache access MUST unconditionally filter on `workspace_id`.
3. **Role Enforcement**: Every request to a protected route or tool MUST verify that the authenticated user possesses the required role capability (`owner`, `admin`, `member`, `viewer`).

---

## 2. Input Sanitization & Threat Defense

- Ingested files, emails, and web clips MUST be stripped of malicious control characters and wrapped in XML data delimiters before being presented to model contexts.
- Pre-signed object storage URLs MUST NOT exceed a 15-minute expiration window.
- Outbound network requests from worker nodes MUST block private IP address ranges (RFC 1918) to prevent SSRF vulnerabilities.
- Destructive operations (permanent file deletion, memory purging, workspace destruction) MUST require explicit user confirmation.

## 3. UI Action Execution and Human Approval

- UI action payloads MUST be treated as untrusted proposals, not authority.
- An approval token prefix, length, or caller-provided string MUST NOT authorize a sensitive action.
- Sensitive actions MUST remain unavailable until a server-owned pending approval record is durably issued, verified cryptographically against the authenticated user, workspace, tool, risk tier, parameters, and pending approval ID, and consumed safely for execution.
- A route MUST NOT return a completed/success response unless a registered server-side handler actually performs the advertised operation. Unimplemented action handlers MUST fail closed without side effects.
- Citation inspection MUST NOT claim verification or a confidence score unless it checks the canonical source and exact provenance.
- Memory-provider errors MUST be surfaced as unavailable/error responses; they MUST NOT be converted into a successful empty search result.
- The in-memory checkpointer MUST reject cross-workspace thread reuse, validate every record before returning history, and return defensive copies. It is not a substitute for the required transactional Neon PostgreSQL checkpointer.



## 4. Approval-token utility boundary

A valid HMAC token is only a cryptographic envelope. It MUST NOT be treated as proof that an approval row exists, that the user still has permission, or that the approval has not already been used. The envelope helper MUST bind the canonical approval-record ID, authenticated user, workspace, registered tool, server-owned risk tier, exact canonical JSON parameters, issue time and expiry. It MUST reject malformed payloads, non-JSON values, prototype-sensitive keys, weak secrets and lifetimes over 15 minutes.

Sensitive execution MUST additionally load the canonical Neon approval row and atomically transition an unexpired, approved row to a consumed state before any side effect. The transition MUST be scoped by record ID, workspace, user, tool, risk tier, parameter hash, status and expiry. A signed envelope alone MUST NOT enable an executor. Until the durable ledger, atomic consumption, idempotent executor and audit path are implemented and tested, write-capable actions remain disabled.


## 5. MCP signed bearer identity

HMAC verification establishes only that a token envelope was signed by a holder of the shared secret. Before any MCP tool or resource dispatch, the server MUST resolve the token's `(workspaceId, userId)` against current canonical Neon workspace membership and MUST derive the effective role from that membership record. A token-supplied role MUST NOT grant or preserve permissions after a role change or membership revocation. A secret-only verifier without a canonical membership lookup MUST reject signed tokens. Token issuers/verifiers MUST require a secret of at least 32 UTF-8 bytes, an exact bounded claim set, a valid role, and a lifetime no longer than 15 minutes.
