# OpenUI Lang — Generative UI Architecture & Evaluation

**Evaluation Status:** Evaluated; bounded proof of concept recommended behind feature flag.  
**Evidence Checked:** October 25, 2026  
**Primary URLs:**
- Official Product & Docs: [OpenUI](https://www.openui.com/) · [Documentation](https://www.openui.com/docs)
- Agent UI Generation Guide: [OpenUI Build Agents UI Generation](https://www.openui.com/docs/build-agents/ui-generation)
- OpenUI Lang Renderer: [OpenUI Lang Renderer Reference](https://www.openui.com/docs/openui-lang/renderer)
- React Lang API Reference: [OpenUI React Lang API Reference](https://www.openui.com/docs/api-reference/react-lang)

---

## 1. Problem Statement & Fit for Debo

Debo is designed as a calm, distraction-free personal memory and context operating system. In traditional conversational AI systems, agent responses are restricted to plain Markdown, leading to dense walls of text, poorly formatted tabular data, and clumsy multi-step forms. 

Debo requires **Generative UI** to present rich, interactive cognitive artifacts directly inside the conversation stream:
- **Evidence Comparison Tables**: Multi-column summaries comparing facts extracted across different source documents.
- **Citation Inspection Cards**: Interactive verification badges linking claims directly to verified character offsets, confidence scores, and preview links.
- **Episodic Timelines**: Chronological visual streams showing fact evolution and state transitions.
- **Metric Badges & Progress Bars**: Quantified confidence, indexing status, and memory consolidation metrics.
- **Interactive Approval & Consent Views**: Explicit human-in-the-loop action approval cards for high-risk tools.

**OpenUI Lang** addresses this exact challenge: it provides a domain-specific structured language for composing interactive React interfaces from a developer-defined, strictly constrained component library. The model outputs structured OpenUI Lang markup rather than raw HTML or executable JavaScript, allowing the client-side parser to stream, validate, and render components safely.

---

## 2. Historical Context: Modern OpenUI Lang vs wandb/openui

A critical architectural distinction must be made between two distinct projects operating under the "OpenUI" umbrella:

| Dimension | Modern OpenUI Lang (`thesysdev` / openui.com) | Historical `wandb/openui` (Weights & Biases) |
|---|---|---|
| **Primary Focus** | Generative UI runtime for AI agents; streaming component rendering DSL | Design-to-code prototype tool; converts sketches/descriptions to HTML/Tailwind |
| **Output Format** | Structured AST / OpenUI Lang markup (e.g., `Stack { Card { Text "..." } }`) | Monolithic HTML, raw Tailwind CSS classes, or raw JSX components |
| **Runtime Boundary** | Developer-defined component allowlist; strict prop schema validation | Unconstrained DOM / HTML elements; arbitrary inline styles |
| **Streaming Support** | First-class progressive streaming AST parser | Full-generation or raw token buffer |
| **Security Posture** | High: No arbitrary HTML, scripts, or styles can be executed | Low for multi-tenant apps: Raw HTML injection, XSS risk |
| **License Model** | Permissive (Verified per published npm package: MIT / Apache 2.0) | Apache 2.0 (`github.com/wandb/openui`) |
| **Debo Recommendation** | **Adopt OpenUI Lang DSL & React Renderer pattern** | **Reject for in-app agent UI rendering** |

At the inspected `main` revision, Debo does **not** depend on the official `@openuidev/*` packages. It contains a Debo-owned parser/renderer in `packages/ui/src/generative/` that is inspired by allowlisted generative-UI patterns; this is not the official OpenUI Lang runtime. CopilotKit's Open Intelligent UI is also not installed or imported.

---

## 3. Package & API Candidates

The official OpenUI Lang ecosystem is split into focused packages:

### 3.1 `@openuidev/react-lang`
The primary client-side library containing the parser, AST transformer, and React `Renderer` component.
- **`defineComponent<P>()`**: Defines a typed component for the library, binding a component name, Zod/JSON schema for props, and the rendering React component.
- **`defineAction<P>()`**: Defines client-side action signatures that interactive components can emit.
- **`createLibrary(components, actions)`**: Assembles a verified component library dictionary.
- **`<Renderer />`**: Takes the streaming or completed OpenUI Lang string and renders the corresponding React component tree.
- **`onAction` callback**: Receives typed action events emitted by user clicks (e.g., button presses, form submissions).

### 3.2 `@openuidev/lang-core`
Server-side utility for transforming a component library into system prompts and tool schemas.
- Generates precise, token-efficient model instructions describing the available components, their valid props, and nesting rules.
- Pre-validates OpenUI Lang ASTs on the server before transmission if non-streaming.

### 3.3 `@openuidev/react-ui`
An optional collection of built-in components (cards, buttons, grids).
- **Debo Decision**: **Omit `@openuidev/react-ui`**. Debo uses its own bespoke editorial design system in `@debo/ui` (built on Radix UI and Tailwind CSS v4) to ensure absolute visual consistency and complete accessibility control.

---

## 4. Component Library Architecture & Safe Allowlist

Debo operates a strict **Closed Component Allowlist** in `@debo/ui`. The model cannot render arbitrary component names or HTML tags. If the model emits a tag not present in the allowlist, the parser rejects it and gracefully falls back to text.

### 4.1 Approved Debo Component Allowlist

| Component Name | Allowed Props | Max Nesting / Budget | Purpose in Debo |
|---|---|---|---|
| `Stack` | `direction` ("row" \| "col"), `gap` ("sm" \| "md" \| "lg") | Max 3 deep | Layout primitive for arranging UI elements |
| `Text` | `content` (string, max 1000 chars), `variant` ("body" \| "muted" \| "title") | Leaf | Safe typography rendering |
| `Metric` | `label` (string), `value` (string \| number), `trend` ("up" \| "down" \| "neutral") | Leaf | Highlighting key stats (e.g., recall accuracy, memory count) |
| `Badge` | `label` (string), `variant` ("success" \| "warning" \| "info" \| "error") | Leaf | State indicators ("GROUNDED", "VERIFIED", "PENDING") |
| `Citation` | `quote` (string, max 300 chars), `sourceId` (ULID), `sourceName` (string), `confidence` (float) | Leaf | Exact quote verification with provenance link |
| `EvidenceList` | `items` (array of objects, max 10 items) | Leaf | Multi-source evidence comparison |
| `Table` | `headers` (array of strings, max 8), `rows` (2D array, max 20 rows) | Leaf | Structured comparisons and record inspection |
| `Timeline` | `events` (array of objects with timestamp, title, description, max 15) | Leaf | Episodic fact history visualization |
| `Chart` | `type` ("bar" \| "line"), `data` (array of points, max 30), `title` (string) | Leaf | Visualizing trends and temporal distributions |
| `FilterForm` | `fields` (array of input descriptors), `actionId` (string) | Max 1 deep | Interactive search filtering |
| `Progress` | `value` (0-100), `label` (string) | Leaf | Long-running task or indexing progress |
| `EmptyState` | `title` (string), `message` (string), `icon` (string) | Leaf | Calm empty placeholder |

### 4.2 React 19 & Next.js App Router Compatibility
- The OpenUI Lang `Renderer` is deployed strictly as a **Client Component** (`'use client'`) in `apps/web`.
- Compatible with React 19's unified actions and transitions.
- Prop validation is executed via Zod schemas during streaming parse, preventing malformed objects from reaching React rendering lifecycles.

---

## 5. Security Model: Strict Server-Side Action Authorization

A critical vulnerability in naive generative UI integrations is trusting client-emitted action calls or passing unrestricted backend tools into the browser.

> [!CAUTION]
> **The `toolProvider` Security Trap**:
> OpenUI Lang's renderer provides a `toolProvider` feature that allows generated UI to invoke `Query()` and `Mutation()` functions.
> **Debo strictly forbids passing an MCP client or internal database function to `toolProvider` in the browser.**
> The appearance of a button or the emission of an OpenUI action is untrusted client data, never proof of authorization.

### 5.1 Action Dispatch Pipeline
```
[ User Clicks Button in Generated UI ]
               │
               ▼
[ OpenUI Renderer emits onAction({ type: "revoke_api_key", payload: { keyId: "..." } }) ]
               │
               ▼
[ Debo Web Client dispatches POST /api/agent/actions ]
  - Headers: Cookie: better-auth.session_token
  - Body: { actionId: "revoke_api_key", payload: { ... }, idempotencyKey: "uuid" }
               │
               ▼
[ Next.js API Route Handler: /api/agent/actions ]
  1. Authenticate Session: resolveTenantContext(req) -> { userId, workspaceId, role }
  2. Validate Action Name against Server Allowlist (Reject unknown actions)
  3. Validate Payload Schema via Zod (Reject malformed arguments)
  4. Non-LLM Authorization Check: @debo/permissions.evaluate(workspaceId, role, action)
  5. Risk Tier Evaluation:
     - If READ_ONLY: Execute directly & return result
     - If DESTRUCTIVE / EXTERNAL_WRITE:
       - Check for valid, unexpired Approval Record in Neon DB
       - If missing, emit Approval Challenge Interrupt
  6. Execute Mutation with Idempotency Key
  7. Write Audit Log to Neon DB
```

---

## 6. Streaming Protocol & Safe Fallback Behavior

Generative UI must be resilient against network interruptions, LLM token truncation, and syntax errors.

1. **Progressive AST Streaming**:
   - The server streams tokens using the existing AG-UI protocol / Server-Sent Events (SSE).
   - The OpenUI Lang streaming parser maintains an open AST stack. If a node is incomplete (e.g., `Table { headers: ["A", "B"], rows: [`), it delays rendering that specific subtree or renders a skeleton placeholder until the closing brace arrives.
2. **Deterministic Fallback**:
   - If the streaming response terminates unexpectedly or syntax parsing fails permanently, the `Renderer` instantly switches to the **Calm Text Fallback**.
   - The raw text content of the message is sanitized and displayed in standard Markdown format.
   - The user's chat experience is never broken by a syntax error in generated UI.
3. **Defense Against Denial of Service**:
   - Nesting depth capped at 3 levels.
   - Total rendered components capped at 50 per message.
   - String inputs capped at 1,000 characters per text node.
   - Charts capped at 30 data points.

---

## 7. Integration Status & Feature Flag Guide

OpenUI Lang integration is currently in the **Evaluation & Specification** stage. The repository uses a custom Debo-owned parser/renderer and has no `@openuidev/*` or CopilotKit Open Intelligent UI dependency. The custom renderer is disabled by default and must not be described as the official OpenUI runtime. No external package will be added until the proof-of-concept, compatibility, license, security and build gates are met.

### 7.1 Feature Flag Configuration
When enabled during prototyping, the generative UI renderer will be controlled via environment variables:

```bash
# apps/web/.env
NEXT_PUBLIC_ENABLE_OPENUI_GENERATIVE_UI="false" # Default: disabled
OPENUI_MAX_NESTING_DEPTH="3"
OPENUI_MAX_TABLE_ROWS="20"
```

### 7.2 Proof-of-Concept Acceptance Gates
Before `NEXT_PUBLIC_ENABLE_OPENUI_GENERATIVE_UI` can be enabled in production:
- [ ] Inspect published npm package tarballs for `@openuidev/react-lang` and `@openuidev/lang-core` to verify exact licenses and zero high-severity CVEs.
- [ ] Implement `@debo/ui` component wrapper for the 12 approved allowlist components.
- [ ] Verify clean streaming parse on test fixtures (table, timeline, citation card).
- [ ] Execute automated XSS injection fuzzing against all component props.
- [ ] Verify keyboard accessibility (WCAG 2.1 AA) and dark/light mode token alignment.
- [ ] Verify that `toolProvider` is omitted and all action dispatches pass through `/api/agent/actions`.
- [ ] Verify that unauthenticated requests to `/api/agent/actions` return HTTP 401.

---

## 8. Verification Sources & References

- [OpenUI Official Documentation](https://www.openui.com/docs)
- [OpenUI React Lang API](https://www.openui.com/docs/api-reference/react-lang)
- [OpenUI Lang Renderer](https://www.openui.com/docs/openui-lang/renderer)
- [OpenUI Build Agents UI Generation](https://www.openui.com/docs/build-agents/ui-generation)
- [ADR-0018: Bounded Generative UI and Agent-Harness Patterns](../adr/ADR-0018-openui-and-agent-harness.md)
- [Generative UI Architecture Specification](../architecture/generative-ui.md)
