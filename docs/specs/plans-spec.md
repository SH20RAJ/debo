# Debo Plan Quotas & Feature Gating Specification

## 1. Scope
This document specifies the normative quotas, rate limits, feature availability, and enforcement mechanics for Debo workspace billing plans (`free`, `pro`, `enterprise`).

## 2. Plan Definitions & Quotas

| Metric / Feature | Free Tier | Pro Tier | Enterprise Tier |
| :--- | :--- | :--- | :--- |
| **Max Workspaces Owned** | 3 | 15 | Unlimited (`Infinity`) |
| **Max Members per Workspace** | 3 | 25 | Unlimited (`Infinity`) |
| **Max Active API Keys** | 5 | 25 | Unlimited (`Infinity`) |
| **API Key Rate Limit (RPM)** | 100 req/min | 600 req/min | 3,000 req/min |
| **Audit & Event Retention** | 30 days | 365 days | Unlimited |
| **Composio Action Connectors** | No | Yes | Yes |
| **Nango Durable Sync** | No | Yes | Yes |
| **Stagehand Browser Automation**| No | Yes | Yes |
| **Dedicated Docling Workers** | Shared | Priority | Dedicated Cluster |
| **Custom Domain & SSO** | No | No | Yes |

## 3. Programmatic Enforcement Rules

1. **Workspace Creation Gate**:
   - Caller: `DeboWorkspaceService.createWorkspace(userId, name, plan)`
   - Checks: `count(workspaces WHERE ownerId = :userId) < PLAN_QUOTAS[plan].maxWorkspaces`
   - Failure: HTTP 403 `ForbiddenError("Plan limit exceeded: maximum 3 workspaces allowed on 'free' plan")`

2. **Member Invitation Gate**:
   - Caller: `DeboWorkspaceService.inviteWorkspaceMember(ctx, targetUserId, role)`
   - Checks: `count(workspaceMembers WHERE workspaceId = :workspaceId) < PLAN_QUOTAS[plan].maxMembersPerWorkspace`
   - Failure: HTTP 403 `ForbiddenError("Plan limit exceeded: maximum 3 members allowed on 'free' plan")`

3. **API Key Generation Gate**:
   - Caller: `DeboApiKeyService.createApiKey(ctx, input)`
   - Checks: `count(apiKeys WHERE workspaceId = :workspaceId AND enabled = true) < PLAN_QUOTAS[plan].maxActiveApiKeys`
   - Failure: HTTP 403 `ForbiddenError("Plan limit exceeded: maximum 5 active API keys allowed on 'free' plan")`

4. **API Key Request Rate Limiter**:
   - Enforced by: `DeboApiKeyService.verifyApiKey(rawKey)` and Better Auth API key plugin
   - Sliding window of 60 seconds.
   - Failure: HTTP 429 `RateLimitError("API key rate limit exceeded (100 requests per minute)")`

## 4. Source of Truth
The code implementation lives in `@debo/auth/plans` and is verified by `packages/auth/tests/auth.test.ts`.


## Unknown or missing plans fail closed

Every workspace-derived plan gate MUST validate the canonical persisted tier against exactly `free`, `pro`, or `enterprise` before counting resources or mutating state. Missing or unknown tiers MUST fail closed; they MUST NOT silently inherit Free quotas. The `getPlanQuotas` helper MUST require a plan argument and MUST NOT apply an implicit `free` default: JavaScript default parameters treat an explicit `undefined` as omitted. Only the workspace-creation service boundary may explicitly default an omitted creation plan to `free`; an undefined value read from persisted workspace state MUST fail closed.

## API-key RPM must follow the current workspace plan

A key's persisted `rate_limit_max` is not authoritative after a workspace changes plan. Every verification MUST derive the effective RPM from the canonical current `workspaces.plan`, recheck that plan in the conditional request-counter UPDATE, and enforce the current plan cap in that same statement. Successful admissions normalize legacy per-key rate metadata. Unknown plan values fail closed. Administrative key listings MUST report the current plan RPM rather than stale row metadata.

This does not resolve the separate active-key creation race; that still requires a database-enforced reservation and PostgreSQL concurrency tests. Until that reservation exists, the API-key update service fails closed when a request would transition a disabled key back to enabled. Updating a key that is already enabled remains possible; re-enablement is intentionally unavailable rather than allowing a disabled key to bypass the active-key quota.

## Historical implementation discrepancy — resolved in source, runtime verification pending (2026-10-27)

The prior implementation used Free/Pro values of 3/15 API keys and 60/300 RPM, workspace limits of 2/5, and 90-day Free audit retention. Accepted ADR-0017 and this normative table specify 5/25 keys, 100/600 RPM, workspace limits of 3/15, and 30-day Free retention. Commit [`2e015b9a6aed9565cac1c4589776a1c418c20399`](https://github.com/SH20RAJ/debo/commit/2e015b9a6aed9565cac1c4589776a1c418c20399) aligned `packages/auth/src/plans.ts` and its regression expectations with the accepted values, including 3,000 RPM and unlimited audit retention for Enterprise.

This resolves the documented constant mismatch at source level only. Repository tests were not run. Existing API-key rows retain their stored `rate_limit_max` until rotated, active-key creation still uses a non-atomic preflight count, re-enabling a disabled key does not reserve quota, and the implementation does not separately model every feature tier in the table. Billing/plan compliance remains **NOT VERIFIED** until these behaviors and the repository gates are tested.
