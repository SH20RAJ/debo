# Cloudflare Edge, Storage & Tunnel Architecture

Cloudflare serves as Debo's edge security perimeter, DNS provider, immutable object store (R2), and zero-trust tunneling mesh.

---

## 1. Cloudflare Role Invariant

> **Do not force heavy application workloads onto Cloudflare Workers.**
> LangGraph, Docling, and complex LangChain orchestrators exceed Cloudflare Worker bundle limits and CPU budgets. The gateway Worker serves only the public landing/docs pages and routes requests to the configured web, MCP, workflow and document-worker origins. Authentication, persistence and work execution belong to those upstream services.

---

## 2. Cloudflare Tunnel Topology

Debo uses **Cloudflare Tunnel (`cloudflared`)** to connect public internet requests securely to private backend VPS containers without opening inbound firewall ports:

```text
[ External MCP Client ]
          │
          ▼ HTTPS
[ mcp.debo.life ] (Cloudflare Edge Network)
          │
          ▼ Encrypted Outbound-Initiated Tunnel
[ cloudflared Daemon on VPS ]
          │
          ▼ Internal Docker Network (localhost:8080)
[ debo-mcp Container ]
```

### Ingress Benefits:
- **Zero Open Inbound Ports**: VPS firewall (`ufw`) blocks all inbound TCP/UDP traffic on ports 80 and 443. The VPS only makes outbound HTTPS connections to Cloudflare edge nodes.
- **DDoS Immunity**: Cloudflare's global anycast network absorbs L3/L4 and L7 volumetric DDoS attacks before they reach compute instances.
- **Zero Public IP Exposure**: Origin server IP addresses remain completely unlisted in public DNS records.

---

## 3. Required Gateway Upstream Configuration

The gateway does **not** emulate the application or return local mock data. Set these variables in the Cloudflare Worker environment only after verifying the real HTTPS origin for each deployed service:

| Variable | Upstream service |
|---|---|
| `DEBO_WEB_APP_ORIGIN` | Vercel/Next.js `apps/web` deployment |
| `DEBO_MCP_SERVER_ORIGIN` | Bun `apps/mcp` deployment |
| `DEBO_WORKER_ORIGIN` | TypeScript `apps/worker` deployment |
| `DEBO_DOCUMENT_WORKER_ORIGIN` | Python `apps/document-worker` deployment |

Origins must be valid HTTPS origin URLs without path, credentials, query or fragment, and must not point to `*.debo.life` (which would route back to the gateway). The route fails closed with HTTP 503 when an origin is missing or invalid, and 502 when its configured upstream is unreachable. Do not invent origin URLs or put secret values in `wrangler.jsonc`. The origins have not yet been verified in this audit.

## 4. Cloudflare R2 (Immutable Source Storage)

- **Bucket Policy**: Private by default; public read access is permanently disabled.
- **Egress Economics**: $0.00 / GB egress fee allows continuous, high-volume document and audio streaming to processing workers without runaway bandwidth costs.
- **Signed URL Authorization**: Web clients and background workers access source files exclusively through time-limited (15-minute) AWS Signature Version 4 pre-signed URLs generated deterministically by `@debo/storage`.
- **CORS Configuration**: Restricts browser pre-flight requests strictly to `https://app.debo.life`.
