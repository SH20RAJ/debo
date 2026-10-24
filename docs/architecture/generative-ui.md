# Generative UI Architecture Specification

**Document Version:** 1.0.0  
**Status:** Target Architectural Specification (Prototype Phase)  
**Related Decisions:** [ADR-0006 (Agentic UI)](../adr/ADR-0006-agent-ui.md), [ADR-0018 (OpenUI and Agent Harness)](../adr/ADR-0018-openui-and-agent-harness.md)  
**Primary Research:** [docs/research/openui.md](../research/openui.md)  

---

## 1. Architectural Purpose & Boundaries

Debo integrates **Generative UI** to transform raw textual responses into structured, interactive, source-grounded cognitive components. Rather than outputting passive Markdown tables or unformatted lists, the agent can compose interactive evidence tables, citation inspection cards, episodic timelines, and approval dialogs directly in the user's conversation stream.

Generative UI is strictly a **presentation-layer accelerator**. It does not replace:
- Next.js 16 App Router as the host web application.
- Better Auth 1.7.7 as the sole source of authentication and session truth.
- `@debo/permissions` as the deterministic authorization policy gate.
- The AG-UI streaming protocol as the agent-to-client transport.

---

## 2. Trust Boundaries & Threat Model

```
 ┌──────────────────────────────────────────────────────────────┐
 │                     UNTRUSTED ZONE                           │
 │                                                              │
 │   [ LLM Completion Stream ]      [ User Browser / Client ]   │
 │   - Raw OpenUI Lang AST          - Button clicks / Actions   │
 │   - Potential Hallucinations     - Untrusted ActionPayloads  │
 └──────────────┬───────────────────────────────▲───────────────┘
                │ OpenUI Lang                   │ HTTP POST
                ▼ SSE Stream                    │ /api/agent/actions
 ┌──────────────────────────────────────────────┴───────────────┐
 │                      TRUSTED ZONE                            │
 │                                                              │
 │   [ Next.js API & Agent Server ]                             │
 │   1. resolveTenantContext(req) via Better Auth Session Cookie │
 │   2. Component Allowlist & Zod Schema Validation             │
 │   3. Non-LLM Authorization Gate (@debo/permissions)         │
 │   4. Human Approval Gate on Destructive Risk Tiers           │
 │   5. Canonical Provenance Resolver (@debo/citations)         │
 │   6. Idempotent Execution in Neon PostgreSQL / Cloudflare R2 │
 └──────────────────────────────────────────────────────────────┘
```

1. **Untrusted Model Output**: The Large Language Model is an untrusted reasoning engine. It has zero inherent permission authority. It can only select component names from a closed developer-defined allowlist and supply props conforming to strict Zod schemas.
2. **Untrusted Client Renderer**: The client-side React renderer cannot execute mutations directly. OpenUI Lang's `toolProvider` feature is strictly disabled in the browser. The renderer emits typed action intent events (`ActionPayload`) to a secure server endpoint.
3. **Session & Tenancy Enforcement**: Tenant scope (`workspaceId`, `userId`, `role`) is derived solely from the cryptographically verified session cookie on the server. The client cannot spoof identity by passing `workspaceId` in action parameters.

---

## 3. Component Registry in `@debo/ui`

All generative UI components reside within `@debo/ui` and adhere to Debo's calm "Warm Paper" design tokens.

### 3.1 Closed Component Allowlist

| Component | Prop Schema (Zod) | Limits / Budgets | Behavior |
|---|---|---|---|
| `<Stack />` | `direction: z.enum(["row", "col"])`, `gap: z.enum(["sm", "md", "lg"])` | Max depth: 3 | Flexbox container for grouping cards |
| `<Text />` | `content: z.string().max(1000)`, `variant: z.enum(["body", "muted", "title"])` | Max length: 1,000 chars | Clean serif/sans typography |
| `<Metric />` | `label: z.string().max(50)`, `value: z.union([z.string(), z.number()])`, `trend: z.enum(["up", "down", "neutral"]).optional()` | Leaf | Highlight card for key statistics |
| `<Badge />` | `label: z.string().max(30)`, `variant: z.enum(["success", "warning", "info", "error"])` | Leaf | Status badge ("GROUNDED", "VERIFIED") |
| `<Citation />` | `quote: z.string().max(300)`, `sourceId: z.string().startsWith("src_")`, `sourceName: z.string()`, `confidence: z.number().min(0).max(1)` | Leaf | Interactive citation card linking to original R2 document preview |
| `<EvidenceList />`| `items: z.array(z.object({ fact: z.string(), sourceId: z.string(), verified: z.boolean() })).max(10)` | Max items: 10 | Structured comparison of multi-source facts |
| `<Table />` | `headers: z.array(z.string().max(50)).max(8)`, `rows: z.array(z.array(z.string().max(200))).max(20)` | Max 8 cols, 20 rows | Clean tabular data rendering |
| `<Timeline />` | `events: z.array(z.object({ timestamp: z.string(), title: z.string(), description: z.string() })).max(15)` | Max events: 15 | Episodic fact progression stream |
| `<Chart />` | `type: z.enum(["bar", "line"])`, `title: z.string().max(80)`, `data: z.array(z.object({ label: z.string(), value: z.number() })).max(30)` | Max points: 30 | Visualizing confidence or memory distributions |
| `<Progress />` | `value: z.number().min(0).max(100)`, `label: z.string().max(60)` | Leaf | Progress bar for background indexing |
| `<ApprovalCard />`| `actionId: z.string()`, `title: z.string()`, `description: z.string()`, `riskTier: z.enum(["EXTERNAL_WRITE", "DESTRUCTIVE"])`, `expiresAt: z.string()` | Leaf | Human-in-the-loop consent prompt |
| `<EmptyState />` | `title: z.string()`, `message: z.string()` | Leaf | Calm empty state placeholder |

---

## 4. AST Parsing Grammar & Progressive Hydration

OpenUI Lang uses a concise, bracketed domain-specific grammar that maps directly to React component trees:

```
ComponentDeclaration := ComponentName (" " PropObject)? (" {" (ComponentDeclaration | TextContent)* "}")?
PropObject           := "(" (PropKey ":" PropValue ("," PropKey ":" PropValue)*)? ")"
PropValue            := StringLiteral | NumberLiteral | BooleanLiteral | ArrayLiteral
```

### 4.1 Example OpenUI Lang Stream
```openui
Stack (direction: "col", gap: "md") {
  Metric (label: "Memory Recall Accuracy", value: "99.4%", trend: "up")
  EvidenceList {
    Citation (
      quote: "Debo preserves all raw sources immutably in Cloudflare R2",
      sourceId: "src_01JA987",
      sourceName: "Architecture Whitepaper",
      confidence: 0.99
    )
  }
}
```

### 4.2 Progressive Streaming Parser Lifecycle
1. **Token Ingestion**: Server streams chunks over Server-Sent Events (SSE).
2. **AST Reconstruction**: The `@openuidev/react-lang` streaming parser parses tokens into an in-memory Abstract Syntax Tree.
3. **Incomplete Subtree Handling**: If a closing brace has not arrived (e.g., `Table (headers: ["Date", "Event"]) { rows: [ ...`), the parser keeps the node in an `unresolved` state and displays an animated skeleton placeholder.
4. **Hydration & Safety Mount**: Once the node closes and passes Zod schema validation, the React component hydrates smoothly with zero layout shift.

---

## 5. Streaming Protocol Flow

The communication flow unifies the AG-UI streaming protocol with OpenUI component rendering:

```
Client Browser                         Next.js Server                       LangGraph Engine
      │                                       │                                     │
      │ 1. POST /api/chat                     │                                     │
      │ ────────────────────────────────────> │ 2. Verify Session & Permissions     │
      │                                       │ ──────────────────────────────────> │
      │                                       │                                     │ 3. Execute Graph
      │                                       │                                     │    (plan -> retrieve
      │                                       │                                     │     -> reason -> validate)
      │                                       │ 4. SSE Stream Event: "text"         │
      │ <──────────────────────────────────── │ <────────────────────────────────── │
      │                                       │                                     │
      │                                       │ 5. SSE Stream Event: "ui_chunk"     │
      │                                       │    (OpenUI Lang markup)             │
      │ <──────────────────────────────────── │ <────────────────────────────────── │
      │ 6. Progressive AST Parse & Hydrate    │                                     │
      │                                       │                                     │
      │                                       │ 7. SSE Stream Event: "done"         │
      │ <──────────────────────────────────── │ <────────────────────────────────── │
```

---

## 6. Interactive Action Dispatch & Human Approval Gate

When an interactive component (e.g., `<ApprovalCard />`, `<FilterForm />`, or an action button) is triggered:

### 6.1 Action Dispatch Protocol
1. Client renderer calls `onAction(actionEvent)`:
   ```typescript
   interface ActionPayload {
     actionId: string;
     parameters: Record<string, unknown>;
     idempotencyKey: string;
   }
   ```
2. The client dispatches a secure request:
   `POST /api/agent/actions` with payload `{ actionId, parameters, idempotencyKey }`.
3. Server Handler Execution:
   - Derives `tenantCtx = resolveTenantContext(request)` from session cookie.
   - Asserts `actionId` exists in the server action registry.
   - Evaluates `evaluateActionPermission(tenantCtx.role, actionDef.requiredRole)`.
   - If action risk tier is `DESTRUCTIVE` or `EXTERNAL_WRITE`:
     - Checks if an active, unexpired `approvalRecord` signed by the user exists in Neon DB.
     - If missing, server suspends execution, registers an interrupt checkpoint in LangGraph, and emits an `<ApprovalCard />` component event to the user.
   - Upon confirmed approval, executes the mutation, records an immutable entry in `audit_logs`, and returns the result.

---

## 7. Deterministic Fallback & Error Resilience

Generative UI must fail safely and gracefully without disrupting the user experience:

1. **Parser Syntax Error**: If the model emits corrupted OpenUI Lang syntax, the streaming parser catches the exception, strips the markup tags, and renders the raw text content in standard Markdown.
2. **Unrecognized Component**: If the model emits `<UnknownWidget />`, the component mapper ignores the node and renders child text content directly.
3. **Network Disconnection / Truncation**: If the SSE stream terminates prematurely, already-closed AST nodes remain visible, while unclosed leaf nodes are discarded cleanly.
4. **Accessibility & Reduced Motion**: All `@debo/ui` components include full ARIA semantic markup (`role="region"`, `role="table"`, `aria-live="polite"`) and disable streaming animations when `prefers-reduced-motion` is detected.

---

## 8. Verification & Acceptance Criteria

To satisfy the Definition of Done for Generative UI:
- [ ] 100% of props passed into allowlisted components are validated with strict Zod schemas.
- [ ] Zero arbitrary HTML, raw CSS, or JavaScript execution can occur through generated components.
- [ ] All action dispatches are authenticated via Better Auth and verified against `@debo/permissions`.
- [ ] Automated regression tests in `tests/security/` verify fail-closed fallback on malformed streams.
