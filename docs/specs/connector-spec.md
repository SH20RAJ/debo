# Normative Specification: External Connectors

This document is a normative specification using RFC 2119 language.

---

## 1. Credential Ownership & Storage

1. **Zero Raw Token Storage**: Debo product database tables MUST NOT store unencrypted third-party OAuth access tokens or refresh tokens.
2. **Managed Secrets**: All third-party OAuth tokens MUST be managed within dedicated secret vaults (Composio / Nango) or encrypted via AES-256 envelope encryption.
3. **Tenant Binding**: Every `Connection` record in Debo MUST be bound to exactly one `(workspace_id, user_id)` pair. Cross-tenant access to another member's connection is strictly PROHIBITED.

---

## 2. Action Execution Safeguards

- When an agent invokes a tool that interacts with an external service, the connector package MUST verify that the connection status is `CONNECTED`.
- External mutations (sending emails, modifying calendars, pushing code commits) MUST require explicit user authorization recorded in the `Approval` ledger prior to dispatch.
- If an upstream API returns an authentication error (HTTP 401/403), the connection status MUST transition to `EXPIRED`, and the user MUST be prompted to re-authenticate.


## 3. Browser automation provider availability

- Until a real Stagehand/browser runtime is integrated and exercised, browser session creation, navigation, extraction, and actions MUST fail closed with HTTP 503 and `DEGRADED_MODE`.
- URL validation alone MUST NOT be reported as successful navigation. Adapters MUST NOT return synthetic HTTP 200 responses, fabricated extracted text, placeholder schema matches, or successful action results.
- A configured `endpointUrl` MUST NOT imply a working browser runtime unless an actual provider transport is implemented and verified.
- A caller-supplied `approvalId` MUST NOT authorize a browser mutation. Browser actions remain unavailable until server-owned approval consumption, idempotent execution, and a real browser provider are wired together.
- Before enabling browser egress, the implementation MUST enforce DNS/IP validation against loopback, private, link-local, and metadata ranges at connection time, defend against DNS rebinding/redirects, bound response sizes and timeouts, and prove workspace-bound session isolation.

## 4. Production adapter failure semantics

- Connector adapters MUST NOT return synthetic successful records or dry-run action results when provider credentials are absent. Missing configuration MUST fail closed before dispatch.
- Provider requests MUST use HTTPS, a bounded timeout, and actual streamed-response size limits; malformed/non-JSON responses and inconsistent tenant markers MUST fail closed. Provider error bodies MUST NOT be exposed to callers.
- High-risk actions MUST NOT be dispatched based only on the presence of `approvalId`. All non-read actions (risk tiers 1–3) MUST remain unavailable until server-owned atomic approval consumption and idempotent action execution are wired.
