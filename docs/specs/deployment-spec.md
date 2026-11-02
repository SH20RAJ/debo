# Normative Specification: Deployment & Hosting Topology

This document is a normative specification using RFC 2119 language.

---

## Gateway Routing Configuration

The Cloudflare gateway Worker is only a public router; it MUST NOT provide a mock implementation when a service origin is missing. Configure these origin-only HTTPS variables in the Worker environment after verifying each actual deployment: `DEBO_WEB_APP_ORIGIN`, optional `DEBO_AUTH_APP_ORIGIN` (when auth is deployed separately; otherwise auth traffic falls back to the web origin), `DEBO_MCP_SERVER_ORIGIN`, `DEBO_WORKER_ORIGIN`, and `DEBO_DOCUMENT_WORKER_ORIGIN`. Each value MUST be outside `*.debo.life` to avoid routing loops. Missing/invalid origins MUST fail with HTTP 503; unreachable configured origins MUST fail with HTTP 502. Secret values MUST be stored as runtime secrets, not committed to `wrangler.jsonc`.

**Credential-forwarding trust boundary:** `proxyToConfiguredService()` forwards incoming request headers, including browser `Cookie` and bearer `Authorization`, to the selected origin. Each configured origin is therefore a credential recipient. HTTPS syntax and being outside `*.debo.life` are necessary but not sufficient proof of trust. Before deployment, each service origin MUST be bound to an exact service-specific operator-controlled allowlist or equivalent immutable deployment configuration, with verified ownership, DNS/TLS and service identity. The gateway MUST fail closed for unapproved origins and MUST NOT forward credentials to an unverified host. Redirects for credential-bearing requests MUST remain manual and be covered by tests; no automatic redirect may move credentials to another origin.

**Alias reconciliation:** the architecture overview describes `app.debo.life` as a redirect to canonical `web.debo.life`; current gateway source has a proxy branch for both, while the checked-in Wrangler custom-domain list omits `app.debo.life`. Reconcile code, route configuration, redirect behavior and CORS/trusted-origin allowlists before advertising the alias.

## 1. Deployment Invariants

1. **Deployable Boundaries**: The production platform MUST deploy exactly five application targets (`apps/gateway`, `apps/web`, `apps/mcp`, `apps/worker`, `apps/document-worker`). The public documentation portal is rendered by `apps/gateway`; there is no separate `apps/docs` deployable. Uncontrolled microservice fracturing is strictly PROHIBITED.
2. **Web Tier Target**: `apps/web` MUST be deployed on Vercel utilizing the standard Next.js Node.js runtime. Deploying `apps/web` as a Cloudflare Worker is strictly PROHIBITED due to bundle and CPU limits.
3. **Edge Ingress**: All public HTTP traffic MUST ingress through Cloudflare edge nodes with TLS 1.3 encryption and automated DDoS mitigation.
4. **Compute Node Ingress**: Compute worker nodes on dedicated VPS hosts MUST NOT expose public HTTP/TCP listening ports. Ingress to VPS containers MUST route exclusively through private Cloudflare Tunnels (`cloudflared`).
5. **Worker HTTP Authentication**: Internal worker endpoints MUST enforce application-layer authentication even behind a private tunnel. The TypeScript worker MUST remain unready and reject event processing until a durable executor and canonical tenant binding are wired.
6. **Runtime Safety**: An unset or non-development/test `NODE_ENV` MUST NOT select the process-local worker executor.
7. **Zero Secret Hardcoding**: Docker images, build artifacts, and client bundles MUST NOT contain hardcoded secrets, private keys, or API tokens.
