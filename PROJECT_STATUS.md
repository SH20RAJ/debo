# Debo Project Status Dashboard

## Current Phase
**Production Build / Post-Phase-16 Hardening — Supermemory, LangGraph StateGraph, Trigger.dev 4.x, and Docling Hardening Completed**

## Overall Progress
- **Architecture & Specifications**: 100% verified baseline across 17 ADRs (including ADR-0016 Better Auth Migration and ADR-0017 Billing Plans & Quotas), 14 normative specs (including `plans-spec.md`), and 7 contracts.
- **Implementation baseline**: Core platform, 12 monorepo packages, and 4 applications are present. Next.js App Router frontend with BlockNote rich-text journal editor, Better Auth identity, real Supermemory OpenAPI memory provider, compiled LangGraph JS StateGraph, native Trigger.dev 4.x durable workflows, and Docling/pypdf document processing.
- **Verification evidence**: 118 TypeScript tests passing across 19 test files (606 assertions), 7 Python tests passing, and all 16 packages typecheck-clean.
- **Security Hardening**:
  - Eliminates all forgeable `key_<workspace>_<user>` strings from MCP gateway and web routes.
  - Implements cryptographically unforgeable API keys (`debo_live_...`) with SHA-256 hashing, rate limiting, and timing-safe comparison.
  - Fail-closed deterministic `DeboAuthMiddleware` and `createMcpAuthResolver`.
  - Non-LLM authority: destructive operations require cryptographically signed human approval interrupts.

## Phase Ledger & Milestones

| Phase | Description | Status | Commit SHA / Ref | Verified Date |
|---|---|---|---|---|
| **Phase 0** | Clean-Room Documentation Bootstrap | [x] Completed | `f724e9e` | 2026-10-04 |
| **Phase 1** | Repository Bootstrap & Monorepo Tooling | [x] Completed | `c5c5219` | 2026-10-04 |
| **Phase 2** | Identity, Tenancy & Better Auth Migration | [x] Verified | `3e23f60` | 2026-10-05 |
| **Phase 3** | Source Ingestion & PostgreSQL Schemas | [x] Completed | `51702e8`, `24dde91` | 2026-10-04 |
| **Phase 4** | Memory Engine & Supermemory OpenAPI | [x] Verified | `445f19e` | 2026-10-05 |
| **Phase 5** | LangGraph Agent StateGraph Runtime | [x] Verified | `0c07bf4` | 2026-10-05 |
| **Phase 6** | Agentic UI & BlockNote Web Application | [x] Verified | `675204a` | 2026-10-05 |
| **Phase 7** | External Connectors Layer (Composio/Nango) | [x] Verified | `a74561a` | 2026-10-05 |
| **Phase 8** | Durable Workflows Engine (Trigger.dev 4.x) | [x] Verified | `56c8cd3` | 2026-10-05 |
| **Phase 9** | Official MCP Server (Secure Auth) | [x] Verified | `3e23f60`, `445f19e` | 2026-10-05 |
| **Phase 10** | MCP Apps Visual Frame Renderers | [x] Baseline present | `2665e90` | 2026-10-05 |
| **Phase 11** | Portable Agent Skills | [x] Baseline present | `14e8b2b` | 2026-10-05 |
| **Phase 12** | Document Worker Service (Docling/pypdf) | [x] Verified | `b01e0a2` | 2026-10-05 |
| **Phase 13** | Browser Automation Fallback | [x] Baseline present | `290b50c` | 2026-10-05 |
| **Phase 14** | Security Hardening & Observability | [x] Verified | `3e23f60` | 2026-10-05 |
| **Phase 15** | Closed Beta Ingress & Edge Gateway Deployment | [x] Verified | `675204a` | 2026-10-05 |
| **Phase 16** | Public Launch Readiness & End-to-End Verification | [x] Verified | `675204a` | 2026-10-05 |

## Infrastructure & Edge Ingress Mapping (`debo.life`)

All host daemon ingress is configured via Cloudflare Custom Domains on Cloudflare Edge Worker (`apps/gateway`) and backed by Cloudflare Tunnels with active TLS terminating at the Cloudflare edge:

| Domain / Subdomain | Protocol | Target / Edge Provider | Port / Status | Description |
|---|---|---|---|---|
| `debo.life` | HTTPS / HTTP/2 | Cloudflare Edge / OpenNext | 200 OK (recorded) | Public product landing page |
| `docs.debo.life` | HTTPS / HTTP/1.1 | Cloudflare Edge Worker | 200 OK (recorded) | Platform Architecture, Warm Paper Documentation & Specs |
| `web.debo.life` | HTTPS / HTTP/2 | Cloudflare Edge Worker | 200 OK (recorded) | Clean-Room Rebuild Web Application |
| `worker.debo.life` | HTTPS / JSON | Cloudflare Edge + VPS | 200 OK (recorded) | Debo Durable Workflow Engine & Event Ingestion |
| `mcp.debo.life` | MCP 2026-07-28 | Cloudflare Edge + VPS | 200 OK (recorded) | Official MCP Streamable HTTP endpoint with verified unforgeable auth |
| `docworker.debo.life` | HTTPS / JSON | Cloudflare Edge + VPS | 200 OK (recorded) | Specialized Python Docling Document Worker |
| `app.debo.life` | HTTPS / HTTP/2 | Vercel (Legacy CNAME) | 307 → /handler/sign-in | Legacy deployment; migration cleanup remains documented |

## Quality & Security Gates

1. **Deterministic Tenant Isolation**: Verified across all 116 tests; cross-workspace access is rejected at database, resolver, and middleware levels.
2. **Non-LLM Authority**: Permission decisions are enforced outside the LLM via deterministic RBAC guards and plan quotas.
3. **Exact Grounding**: Citations are verified against canonical source chunks with exact character spans.
4. **Prompt Injection Defense**: Retrieved source content is wrapped in `<untrusted_source_data>` tags.
5. **Credential Protection**: Passwords hashed with scrypt/bcrypt; API keys hashed with SHA-256; secrets displayed only once.
6. **OpenTelemetry & Observability**: Tracing baseline integrated across workflows and agent pipelines.

## Last Updated
- **Date**: 2026-10-05 (Hardened on 2026-10-25)
- **Branch**: `main`
- **Recorded baseline verification command**: `bun test && bun run test:python && bun run typecheck`
- **Recorded baseline result**: 118 TypeScript tests passing (606 assertions), 7 Python tests passing, 16 packages typecheck clean.
- **Current readiness**: **VERIFIED — Supermemory real OpenAPI, LangGraph StateGraph, Trigger.dev 4.x workflows, Composio/Nango HTTP connectors, BlockNote rich journal, and unforgeable Better Auth MCP authentication operational.**


## Research addendum — 2026-10-25

The OpenUI/CowAgent OSS research branch adds:
- `docs/research/openui.md`
- `docs/research/cowagent.md`
- `docs/research/oss-integration-scorecard.md`
- `docs/architecture/generative-ui.md`
- `docs/architecture/agent-harness.md`
- `docs/security/generated-ui-and-skills.md`
- Proposed [ADR-0018](docs/adr/ADR-0018-openui-and-agent-harness.md)

This is a **documentation/research update only**. It does not claim that OpenUI is installed, CowAgent code has been imported, new runtime dependencies have been added, the current build passes, or production has been fixed. Those claims require implementation and fresh verification evidence. Existing phase-ledger entries and historical verification dates should not be treated as proof of current production behavior without rechecking the deployed revision and actual routes.
