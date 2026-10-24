# OpenUI Lang — Generative UI Evaluation

**Status:** Evaluated; bounded proof of concept recommended. Not installed or production-enabled by this documentation change.  
**Evidence checked:** 2026-10-25  
**Primary product:** [OpenUI](https://www.openui.com/) · [Documentation](https://www.openui.com/docs) · [Getting started](https://www.openui.com/docs/getting-started) · [Agent UI generation](https://www.openui.com/docs/build-agents/ui-generation) · [Renderer API](https://www.openui.com/docs/openui-lang/renderer) · [React Lang API](https://www.openui.com/docs/api-reference/react-lang)

## Problem and fit

OpenUI Lang is a structured language for composing interactive React interfaces from a developer-defined component library. Its renderer can consume a response as it streams. The official integration model is: define the available components, generate model instructions from that library, have an agent emit OpenUI Lang, and render the result using `Renderer`.

This could improve Debo's source-grounded memory experience with custom evidence tables, citation cards, timelines, filters, charts, and consent/approval views. It is a presentation layer—not an agent runtime, authentication mechanism, authorization policy, data store, or substitute for AG-UI.

## Package/API candidates to verify at implementation time

Official docs currently show these packages:

- `@openuidev/react-lang`: component definitions, library construction, parser and React `Renderer`.
- `@openuidev/lang-core`: server-side system-prompt generation for the selected component library.
- `@openuidev/react-ui`: optional built-in component library; omit it if Debo only uses its own components.

The docs describe APIs including `defineComponent`, `defineFunction`, `defineAction`, `createLibrary` and `Renderer`. The renderer accepts a response and streaming state and can emit structured action events via `onAction`. It also exposes a `toolProvider` option that can handle OpenUI `Query()` and `Mutation()` calls. **Treat `toolProvider` as an execution bridge, not a safe renderer setting:** do not pass an unrestricted MCP client or production tool registry into the browser, and do not let the model choose arbitrary backend function names. Route any permitted requests through a small server-side dispatcher with authentication, schema validation, tenant scoping, authorization, rate limits and approval for risky mutations. Start the proof of concept without a `toolProvider` unless it is specifically required. APIs are version-sensitive: verify the package's current version, exports, dependencies, peer dependencies, license file and Next.js compatibility at installation time. Do not copy a package version from an old tutorial.

## Recommended integration boundary

1. Create a small Debo-owned component registry. Initially allow only presentational components such as `Stack`, `Text`, `Metric`, `Badge`, `Citation`, `EvidenceList`, `Table`, `Timeline`, `Chart`, `FilterForm`, `Progress` and `EmptyState`, subject to existing UI primitives and accessibility.
2. Validate every prop using explicit schemas (Zod where already used). Apply per-field limits to text, arrays, nesting, table dimensions, chart points and payload length.
3. Render only registered React components. Do not allow arbitrary HTML, JSX, JavaScript, CSS, dynamic imports, iframes, URLs to be fetched, SQL or arbitrary component names.
4. Treat model output and retrieved source content as untrusted. If parsing fails, stop rendering the generated composition and display a safe text/Markdown fallback.
5. The renderer may emit a typed UI action, and its `toolProvider` may dispatch `Query()` / `Mutation()` requests. Treat all of these as untrusted client input. Do not directly expose an MCP client, connector registry, credentials or privileged tool functions to the renderer. Only dispatch known names through a server-owned allowlist; re-authenticate, derive user/workspace identity from the verified session, validate schema and permission, apply limits, and require explicit approval for sensitive operations. Appearance of a button or presence of a valid OpenUI expression is not authorization.
6. Keep generated UI behind a feature flag until accessibility, cross-tenant, XSS, streaming, failure and action-authorization tests pass.
7. Keep a normal text/Markdown path for unsupported clients and model/provider failures. Generated interfaces must not be necessary to sign in, manage security settings, or exercise core privacy controls.

## Security and privacy

- Do not serialize session cookies, secrets, hidden prompts, internal authorization context, or unrestricted database records into the model response.
- Model-visible props should be the minimum authorized data needed to render the interface.
- Citation IDs must resolve through Debo's authorization-aware provenance API; never trust a model-generated title or URL as proof of source existence.
- Interactive actions must be allowlisted and idempotent where appropriate. Destructive actions require a server-side approval record bound to the authenticated user, workspace, normalized action input and expiry.
- Escape text and sanitize any supported rich-text format. A parser is not by itself a security boundary.
- Enforce output, token, depth, time and action budgets; do not block the whole conversation if a visualization is malformed.

## License, maintenance and deployment

Official docs are the primary source for integration behavior, but they do not replace inspection of package metadata. Before adding packages, inspect current npm metadata, repository license, release notes, transitive dependencies, security advisories and peer requirements. Record the exact evaluated version and SHA/lockfile after the proof of concept. Treat licensing as pending until verified against the actual distributed packages.

The renderer is client-side React code; model calls, prompt construction, authorization and action execution belong on the trusted server side. Confirm that the selected versions work with this monorepo's actual React/Next.js versions and production hosting target before installing. Do not route large model/agent packages into a Cloudflare Worker simply because a UI library is edge-compatible.

## Proof-of-concept acceptance gates

- [ ] Verify official package API, latest stable compatible versions, repository/license and dependency graph.
- [ ] Render a fixed test response containing an evidence table, citation card and chart.
- [ ] Stream partial and malformed responses; verify bounded parsing and safe fallback.
- [ ] Test hostile text, HTML-like payloads, long arrays, deep nesting and oversized outputs.
- [ ] Verify keyboard navigation, accessible names, color contrast and reduced-motion behavior.
- [ ] Verify every action returns a typed event and server-side authorization still applies.
- [ ] Attempt cross-tenant citation lookup/action, stale approval and unauthenticated action.
- [ ] Check bundle impact and successful frozen install, typecheck, lint, unit tests, production build and Playwright tests.
- [ ] Record actual results; do not mark this accepted or production-ready until the gates pass.

## Sources

- https://www.openui.com/
- https://www.openui.com/docs
- https://www.openui.com/docs/getting-started
- https://www.openui.com/docs/build-agents/ui-generation
- https://www.openui.com/docs/openui-lang/renderer
- https://www.openui.com/docs/api-reference/react-lang
- https://github.com/thesysdev/openui/blob/main/docs/content/docs/openui-lang/renderer.mdx
