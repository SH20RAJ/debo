# Engineering Dependency Policy & Registry Management

**Document Version:** 1.0.0  
**Classification:** Mandatory Engineering Operating Policy  
**Effective Date:** October 25, 2026  
**Auditor / Policy Owner:** Core Engineering & Security Architecture  
**Governing Standard:** `AGENTS.md` (Section 3: Architecture Baselines & Section 6: Definition of Done)  

---

## 1. Purpose & Core Principles

Debo maintains an uncompromising stance on dependency governance. As a source-grounded personal memory operating system handling sensitive personal documents, reflections, and credentials, our attack surface must be minimized at all times.

The dependency policy enforces five core principles:
1. **Single-Responsibility Component Model**: Exactly one approved library per architectural capability. No duplicate frameworks (e.g., no adding Inngest alongside Trigger.dev; no adding ChromaDB alongside Supermemory/pgvector).
2. **Deterministic Permissive Licensing**: Every package must possess an OSI-approved permissive license compatible with enterprise distribution. Viral copyleft or non-compete licenses are strictly prohibited.
3. **Lockfile Hygiene & Frozen Installs**: Monorepo builds in CI/CD and production environments must run with `--frozen-lockfile`. Unpinned dependencies or non-reproducible resolution trees are fatal build errors.
4. **Zero Unvetted Postinstall Scripts**: Every package lifecycle script must be reviewed to prevent software supply-chain poisoning.
5. **Decoupled Provider Boundaries**: External SaaS and library integrations must be wrapped behind Debo-owned interface abstractions (`MemoryProvider`, `StorageService`, `ConnectorRegistry`) to ensure zero vendor lock-in.

---

## 2. Dependency Selection & Evaluation Criteria

Before any third-party dependency is added to `package.json` in any package or application, it must pass a formal 7-point evaluation:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   DEPENDENCY SELECTION FUNNEL                          │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Necessity Check: Can this be implemented in <200 lines of TS?      │
│    └─ YES ──> Implement internally. Do NOT add dependency.             │
│    └─ NO  ──> Proceed to step 2.                                       │
│ 2. Single Responsibility: Does Debo already have a tool for this?       │
│    └─ YES ──> Reuse existing dependency. Do NOT add second library.    │
│    └─ NO  ──> Proceed to step 3.                                       │
│ 3. Permissive License: Is it MIT, Apache 2.0, BSD-2/3, or ISC?         │
│    └─ NO  ──> REJECT IMMEDIATELY. Prohibited license.                  │
│    └─ YES ──> Proceed to step 4.                                       │
│ 4. Maintenance Health: Has it been updated within the last 90 days?    │
│    └─ NO  ──> Caution. Requires architecture exception approval.       │
│    └─ YES ──> Proceed to step 5.                                       │
│ 5. Runtime & TypeScript Fit: Does it run cleanly on Bun / Node / Edge? │
│    └─ NO  ──> REJECT. Avoid C++ native build dependencies if possible. │
│    └─ YES ──> Proceed to step 6.                                       │
│ 6. Supply Chain Security: Zero high/critical CVEs in audit?           │
│    └─ NO  ──> REJECT. Fix or find alternative.                         │
│    └─ YES ──> Proceed to step 7.                                       │
│ 7. ADR & Scorecard: File ADR & update docs/engineering/dependencies.md│
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. License Compatibility Matrix

Debo enforces strict compliance with software licensing to protect users, contributors, and operators:

| License Category | Specific Licenses | Status | Policy & Conditions |
|---|---|---|---|
| **Approved (Permissive)** | **MIT**, **Apache 2.0**, **BSD-2-Clause**, **BSD-3-Clause**, **ISC** | **APPROVED** | Permitted without exception. Attribution notices must be preserved in third-party notice files. |
| **Conditionally Approved** | **PostgreSQL License**, **Python Software Foundation (PSF)** | **APPROVED WITH REVIEW** | Approved for database extensions (`pgvector`) and Python standard library utilities. |
| **Restricted (Source Available)** | **BSL 1.1**, **SSPL**, **Elastic License 2.0** | **RESTRICTED** | Generally deferred or rejected. Permitted only if used via client SDK without hosting competing services (e.g., Nango client). Requires explicit ADR. |
| **Strictly Prohibited (Copyleft)** | **GPL (v1, v2, v3)**, **AGPL (v1, v3)**, **LGPL** (in TS client bundles) | **PROHIBITED** | **STRICTLY REJECTED**. Cannot be linked or imported into Debo codebase or distributed bundles. |

---

## 4. Version Pinning & Lockfile Hygiene

### 4.1 Pinning Rules in Monorepo
- **Internal Workspace Packages**: Must be referenced using `workspace:*` (e.g., `"@debo/types": "workspace:*"`).
- **External Dependencies in `package.json`**:
  - Critical infrastructure packages (Next.js, React, Better Auth, Drizzle, LangGraph) must use strict minor pinning (e.g., `^16.3.0` or `16.3.8`).
  - No wildcard `*` or unconstrained `latest` tags are permitted under any circumstances.
- **Lockfile Source of Truth**:
  - `bun.lock` is the canonical lockfile for the monorepo.
  - All CI/CD workflows and Docker container builds must invoke `bun install --frozen-lockfile`.
  - If a pull request modifies `package.json` without corresponding changes in `bun.lock`, the CI pipeline terminates immediately.

### 4.2 Lockfile Integrity Audit
Automated security scans must run on every commit:
```bash
# Run vulnerability audit across lockfile
bun audit

# Check for outdated packages against registry
bun outdated
```

---

## 5. Approved Core Monorepo Dependencies

The table below catalogs the approved core production dependencies:

| Package Name | Approved Version | License | Upstream Repository | Architectural Role in Debo |
|---|---|---|---|---|
| `@langchain/langgraph` | `^0.2.0` | MIT | `github.com/langchain-ai/langgraphjs` | Cyclic agent state machines & checkpointer |
| `@langchain/core` | `^0.3.0` | MIT | `github.com/langchain-ai/langchainjs` | Standardized message envelopes & model adapters |
| `@modelcontextprotocol/sdk`| `^1.0.0` | MIT | `github.com/modelcontextprotocol/typescript-sdk` | Official Model Context Protocol TypeScript SDK |
| `@trigger.dev/sdk` | `^4.0.0` | Apache 2.0 | `github.com/triggerdotdev/trigger.dev` | Durable background workflow tasks (Trigger.dev 4.x) |
| `better-auth` | `^1.1.0` | MIT | `github.com/better-auth/better-auth` | Core multi-tenant authentication & session manager |
| `drizzle-orm` | `^0.38.0` | Apache 2.0 | `github.com/drizzle-team/drizzle-orm` | TypeScript ORM for Neon PostgreSQL |
| `zod` | `^3.24.0` | MIT | `github.com/colinhacks/zod` | Runtime schema validation across all boundaries |
| `@supermemory/client` | `^0.3.0` | MIT | `github.com/supermemoryai/supermemory` | Client SDK for Supermemory engine (in `MemoryProvider`) |
| `@composio/core` | `^0.6.0` | Apache 2.0 | `github.com/composiohq/composio` | External SaaS tool execution gateway |
| `@aws-sdk/client-s3` | `^3.700.0` | Apache 2.0 | `github.com/aws/aws-sdk-js-v3` | S3 API client for Cloudflare R2 object storage |
| `next` | `16.3.8` | MIT | `github.com/vercel/next.js` | Canonical App Router web application (`apps/web`) |
| `react` / `react-dom` | `19.0.0` | MIT | `github.com/facebook/react` | Frontend component rendering engine |
| `@blocknote/core` | `^0.55.0` | MIT | `github.com/TypeCellOS/BlockNote` | Calm, block-based rich text journal workspace |
| `docling` (Python) | `^2.0.0` | MIT | `github.com/DS4SD/docling` | PDF layout parsing and OCR extraction (isolated worker) |

---

## 6. Upgrade Protocol & Staged Rollouts

Upgrades must follow a controlled four-step promotion pipeline:

```
[ Automated Weekly Scanner (Dependabot / Renovate) ]
                         │
                         ▼
[ 1. Staged Dependency Bump on Isolated Branch ]
  - Update version in package.json
  - Run `bun install` to update bun.lock
                         │
                         ▼
[ 2. Automated Quality & Security Gate ]
  - `bun install --frozen-lockfile`
  - `bun test` (151+ tests must pass with 0 failures)
  - `cd apps/web && bun x tsc --noEmit`
  - `cd apps/web && bun run build`
  - `bun audit` (0 high/critical CVEs)
                         │
                         ▼
[ 3. Integration & Multi-Tenancy Fuzzing ]
  - Run 1,000-probe tenant isolation suite
  - Verify Better Auth session exchange and API key hashing
                         │
                         ▼
[ 4. Production Merge & Deployment ]
  - Fast-forward merge to main
  - Trigger Docker Compose / Cloudflare deployment
```

---

## 7. Rollback Paths & Vendor Lock-In Mitigations

Debo strictly implements the **Vendor Lock-in & Portability Policy** (`docs/architecture/vendor-lock-in.md`). If any approved third-party provider or open-source library changes its license, suffers a critical unpatched vulnerability, or discontinues maintenance, Debo can execute an immediate zero-downtime rollback:

1. **Memory Subsystem Rollback**:
   - `Supermemory` is isolated behind `packages/memory/src/provider.ts` (`MemoryProvider` interface).
   - If Supermemory fails or changes terms, switching `DEFAULT_MEMORY_PROVIDER="pgvector"` activates Neon PostgreSQL's native `pgvector` store without changing a single line of business logic in `@debo/agent` or `apps/web`.
2. **Workflow Engine Rollback**:
   - `Trigger.dev 4.x` tasks in `packages/workflows` expose standard TypeScript worker functions.
   - If Trigger.dev requires migration, the tasks can be wrapped in plain BullMQ workers or Inngest handlers within 48 hours.
3. **Database Portability**:
   - Drizzle ORM schemas use standard ANSI PostgreSQL primitives without proprietary Neon extensions.
   - The entire database can be migrated to self-hosted Supabase, AWS RDS PostgreSQL, or vanilla Docker Postgres with zero schema rewrite.
4. **Storage Portability**:
   - Cloudflare R2 uses the industry-standard S3 API via `@aws-sdk/client-s3`.
   - Changing environment variables (`S3_ENDPOINT`, `S3_BUCKET`) seamlessly redirects storage to AWS S3, MinIO, or Google Cloud Storage.

---

## 8. Definition of Done for Dependency Changes

A dependency modification pull request is complete only when:
1. `docs/engineering/dependency-policy.md` and `docs/engineering/dependencies.md` are updated.
2. `bun.lock` reflects clean frozen resolution.
3. All unit, security, and typecheck gates pass 100%.
4. Rollback strategy is verified.
