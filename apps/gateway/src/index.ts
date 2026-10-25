/**
 * Debo Cloudflare edge router.
 *
 * The Worker only serves public landing/docs pages and routes application/API
 * traffic to explicitly configured upstream deployments. It must not provide
 * fake auth, process-local persistence, seeded account data, or placeholder
 * workflow/document results.
 */

function corsHeaders(): HeadersInit {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(),
    },
  });
}


// --- Documentation Renderer ---
function renderDocsHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Debo Documentation — Personal AI Memory OS</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #FBF9F5;
      --card-bg: #FFFFFF;
      --text-main: #1C1917;
      --text-muted: #78716C;
      --accent: #B45309;
      --border: #E7E5E4;
      --font-serif: "Newsreader", Georgia, serif;
      --font-sans: "Plus Jakarta Sans", -apple-system, sans-serif;
      --font-mono: "JetBrains Mono", monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: var(--font-sans);
      line-height: 1.6;
      padding: 0 1.5rem;
    }
    header {
      max-width: 960px;
      margin: 0 auto;
      padding: 2.5rem 0 1.5rem;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .logo {
      font-family: var(--font-serif);
      font-size: 1.75rem;
      font-weight: 700;
      color: var(--text-main);
      text-decoration: none;
    }
    .tagline {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
    nav a {
      margin-left: 1.5rem;
      color: var(--text-muted);
      text-decoration: none;
      font-size: 0.9rem;
    }
    nav a:hover { color: var(--accent); }
    main {
      max-width: 960px;
      margin: 2rem auto;
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 2.5rem;
      margin-bottom: 1rem;
      font-weight: 600;
    }
    p.lead {
      font-size: 1.15rem;
      color: var(--text-muted);
      margin-bottom: 2rem;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.5rem;
      margin-bottom: 3rem;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1.5rem;
      box-shadow: 0 1px 3px rgba(0,0,0,0.02);
    }
    .card h3 {
      font-family: var(--font-serif);
      font-size: 1.25rem;
      margin-bottom: 0.5rem;
      color: var(--accent);
    }
    .card p {
      font-size: 0.9rem;
      color: var(--text-muted);
      margin-bottom: 1rem;
    }
    .card code {
      background: #F5F5F4;
      padding: 0.2rem 0.4rem;
      border-radius: 4px;
      font-family: var(--font-mono);
      font-size: 0.8rem;
    }
    .badge {
      display: inline-block;
      padding: 0.2rem 0.6rem;
      background: #FEF3C7;
      color: #92400E;
      border-radius: 12px;
      font-size: 0.75rem;
      font-weight: 600;
      margin-bottom: 0.75rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.5rem 0;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    th, td {
      padding: 0.75rem 1rem;
      text-align: left;
      border-bottom: 1px solid var(--border);
      font-size: 0.875rem;
    }
    th { background: #F5F5F4; font-weight: 600; }
    .status-ok {
      display: inline-block;
      width: 8px;
      height: 8px;
      background: #10B981;
      border-radius: 50%;
      margin-right: 6px;
    }
    footer {
      max-width: 960px;
      margin: 4rem auto 2rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border);
      color: var(--text-muted);
      font-size: 0.875rem;
      text-align: center;
    }
  </style>
</head>
<body>
  <header>
    <div>
      <a href="/" class="logo">Debo</a>
      <span class="tagline"> — Architecture & API Docs</span>
    </div>
    <nav>
      <a href="https://app.debo.life">Web App</a>
      <a href="https://mcp.debo.life">MCP Gateway</a>
      <a href="https://worker.debo.life">Worker</a>
      <a href="https://github.com/SH20RAJ/debo">GitHub</a>
    </nav>
  </header>

  <main>
    <h1>Platform Specifications & Guides</h1>
    <p class="lead">A private, source-grounded personal AI memory and context operating system.</p>

    <div class="grid">
      <div class="card">
        <span class="badge">Architecture</span>
        <h3>Memory Operating System</h3>
        <p>Provider-agnostic retrieval engine backing vector search, exact keyword matching, and source-grounding controls subject to evaluation.</p>
        <code>@debo/memory</code> &bull; <code>@debo/citations</code>
      </div>

      <div class="card">
        <span class="badge">Agent Runtime</span>
        <h3>LangGraph JS Engine</h3>
        <p>Deterministic cyclic StateGraph: plan &rarr; retrieve &rarr; reason &rarr; validate &rarr; respond with human-in-the-loop approval gates.</p>
        <code>@debo/agent</code>
      </div>

      <div class="card">
        <span class="badge">Integration</span>
        <h3>Official MCP 2026-07-28</h3>
        <p>Streamable HTTP Model Context Protocol server exposing memory search, source retrieval, and prompt injection defenses.</p>
        <code>mcp.debo.life</code>
      </div>

      <div class="card">
        <span class="badge">Durable Execution</span>
        <h3>Workflow Worker Service</h3>
        <p>Asynchronous step memoization, exponential backoff retries, and compensation rollback pipelines.</p>
        <code>worker.debo.life</code>
      </div>
    </div>

    <section aria-labelledby="deployment-verification">
      <h2 id="deployment-verification" style="font-family: var(--font-serif); margin-bottom: 0.75rem;">Deployment verification</h2>
      <p>These are service destinations, not a live health monitor. This static page does not verify CI status, service availability, tenant isolation, or production readiness. Check the repository's current status and deployment monitoring before relying on operational claims.</p>
      <ul style="margin: 1rem 0 1.5rem 1.25rem;">
        <li><a href="https://web.debo.life/">Web application destination</a></li>
        <li><a href="https://mcp.debo.life/">MCP service destination</a></li>
        <li><a href="https://worker.debo.life/">Workflow service destination</a></li>
        <li><a href="https://docworker.debo.life/">Document worker destination</a></li>
        <li><a href="https://github.com/SH20RAJ/debo/blob/main/PROJECT_STATUS.md">Repository implementation and verification status</a></li>
      </ul>
    </section>
  </main>

  <footer>
    Debo Platform &bull; Built clean-room from first principles &bull; Hosted on Cloudflare Edge & Tunnels
  </footer>
</body>
</html>`;
}

// --- Auth & SSO Portal Renderer for auth.debo.life ---
function renderAuthPortalHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Debo Identity & Auth Gateway — Sovereign SSO & OAuth 2.0</title>
  <meta name="description" content="Debo Identity Provider — Login with Debo via OAuth 2.0 and OpenID Connect. Source-grounded memory context authorization with deterministic tenant isolation.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #FBF9F5;
      --card-bg: #FFFFFF;
      --text-main: #1C1917;
      --text-muted: #78716C;
      --accent: #2B5C56;
      --accent-hover: #1E443F;
      --border: #E7E5E4;
      --code-bg: #F5F5F4;
      --font-serif: "Newsreader", Georgia, serif;
      --font-sans: "Plus Jakarta Sans", -apple-system, sans-serif;
      --font-mono: "JetBrains Mono", monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: var(--font-sans);
      line-height: 1.6;
      padding: 0 1.5rem;
    }
    header {
      max-width: 960px;
      margin: 0 auto;
      padding: 2.5rem 0 1.5rem;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .logo {
      font-family: var(--font-serif);
      font-size: 1.75rem;
      font-weight: 700;
      color: var(--text-main);
      text-decoration: none;
    }
    .tagline {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
    nav {
      display: flex;
      gap: 1.5rem;
    }
    nav a {
      color: var(--text-muted);
      text-decoration: none;
      font-size: 0.9rem;
      transition: color 0.2s;
    }
    nav a:hover { color: var(--accent); }
    main {
      max-width: 960px;
      margin: 2.5rem auto 4rem;
    }
    .badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      background: #E6F4F1;
      color: var(--accent);
      margin-bottom: 1rem;
    }
    h1 {
      font-family: var(--font-serif);
      font-size: 2.75rem;
      margin-bottom: 0.75rem;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    p.lead {
      font-size: 1.2rem;
      color: var(--text-muted);
      margin-bottom: 2.5rem;
      max-width: 720px;
    }
    .actions {
      display: flex;
      gap: 1rem;
      margin-bottom: 3rem;
      flex-wrap: wrap;
    }
    .btn-primary {
      background: var(--accent);
      color: #fff;
      padding: 0.75rem 1.5rem;
      border-radius: 8px;
      font-weight: 500;
      text-decoration: none;
      transition: background 0.2s;
    }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-secondary {
      background: #FFFFFF;
      color: var(--text-main);
      border: 1px solid var(--border);
      padding: 0.75rem 1.5rem;
      border-radius: 8px;
      font-weight: 500;
      text-decoration: none;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.5rem;
      margin-bottom: 3rem;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.75rem;
    }
    .card h3 {
      font-size: 1.15rem;
      margin-bottom: 0.5rem;
      color: var(--text-main);
    }
    .card p {
      color: var(--text-muted);
      font-size: 0.9rem;
      margin-bottom: 1rem;
    }
    .endpoints-table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.5rem 0 3rem;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    th, td {
      padding: 0.75rem 1rem;
      text-align: left;
      border-bottom: 1px solid var(--border);
      font-size: 0.875rem;
    }
    th { background: #F5F5F4; font-weight: 600; }
    code {
      font-family: var(--font-mono);
      font-size: 0.85em;
      background: var(--code-bg);
      padding: 0.15rem 0.4rem;
      border-radius: 4px;
    }
    pre {
      background: #1C1917;
      color: #FBF9F5;
      padding: 1.25rem;
      border-radius: 8px;
      overflow-x: auto;
      font-family: var(--font-mono);
      font-size: 0.85rem;
      margin: 1rem 0;
    }
    footer {
      max-width: 960px;
      margin: 4rem auto 2rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border);
      color: var(--text-muted);
      font-size: 0.875rem;
      text-align: center;
    }
  </style>
</head>
<body>
  <header>
    <div>
      <a href="/" class="logo">Debo</a>
      <span class="tagline"> — Identity & Single Sign-On</span>
    </div>
    <nav>
      <a href="https://web.debo.life/login">Sign In</a>
      <a href="https://web.debo.life/app/settings/developer">Developer Portal</a>
      <a href="https://docs.debo.life">Documentation</a>
      <a href="https://github.com/SH20RAJ/debo">GitHub</a>
    </nav>
  </header>

  <main>
    <span class="badge">OAuth 2.0 & OpenID Connect Provider</span>
    <h1>Login with Debo</h1>
    <p class="lead">
      Sovereign, source-grounded identity and memory context authorization for websites, applications, and external AI agents.
    </p>

    <div class="actions">
      <a href="https://web.debo.life/app/settings/developer" class="btn-primary">Register OAuth Application</a>
      <a href="https://auth.debo.life/.well-known/openid-configuration" class="btn-secondary" target="_blank">View OIDC Discovery JSON</a>
    </div>

    <div class="grid">
      <div class="card">
        <h3>RFC 6749 Authorization Code</h3>
        <p>Standards-compliant code exchange grant with single-use codes, 10-minute expiry, and strict redirect URI matching.</p>
        <code>grant_type=authorization_code</code>
      </div>
      <div class="card">
        <h3>RFC 7636 PKCE S256</h3>
        <p>Proof Key for Code Exchange with mandatory SHA-256 challenges for public clients (SPAs, mobile, desktop apps).</p>
        <code>code_challenge_method=S256</code>
      </div>
      <div class="card">
        <h3>OpenID Connect Core 1.0</h3>
        <p>Signed JWT ID tokens and verified UserInfo claims (sub, email, name, workspace_id) with granular consent.</p>
        <code>openid profile email</code>
      </div>
      <div class="card">
        <h3>Neon PostgreSQL Sovereignty</h3>
        <p>Zero vendor lock-in; tokens and consents are multi-tenant isolated by workspaceId in Debo's canonical database.</p>
        <code>@debo/db &bull; @debo/auth</code>
      </div>
    </div>

    <h2 style="font-family: var(--font-serif); margin-bottom: 0.5rem;">Provider Endpoints</h2>
    <table class="endpoints-table">
      <thead>
        <tr>
          <th>Endpoint</th>
          <th>Protocol Method</th>
          <th>URL</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>OIDC Discovery</strong></td>
          <td><code>GET</code></td>
          <td><code>https://auth.debo.life/.well-known/openid-configuration</code></td>
        </tr>
        <tr>
          <td><strong>OAuth Metadata</strong></td>
          <td><code>GET</code></td>
          <td><code>https://auth.debo.life/.well-known/oauth-authorization-server</code></td>
        </tr>
        <tr>
          <td><strong>Authorization</strong></td>
          <td><code>GET / POST</code></td>
          <td><code>https://auth.debo.life/api/auth/oauth2/authorize</code></td>
        </tr>
        <tr>
          <td><strong>Token Exchange</strong></td>
          <td><code>POST</code></td>
          <td><code>https://auth.debo.life/api/auth/oauth2/token</code></td>
        </tr>
        <tr>
          <td><strong>UserInfo</strong></td>
          <td><code>GET / POST</code></td>
          <td><code>https://auth.debo.life/api/auth/oauth2/userinfo</code></td>
        </tr>
        <tr>
          <td><strong>Token Revocation</strong></td>
          <td><code>POST</code></td>
          <td><code>https://auth.debo.life/api/auth/oauth2/revoke</code></td>
        </tr>
        <tr>
          <td><strong>JWKS Key Set</strong></td>
          <td><code>GET</code></td>
          <td><code>https://auth.debo.life/api/auth/oauth2/jwks</code></td>
        </tr>
      </tbody>
    </table>

    <h2 style="font-family: var(--font-serif); margin-bottom: 0.5rem;">Quickstart Integration</h2>
    <p style="color: var(--text-muted); font-size: 0.95rem;">
      Use standard OAuth 2.0 / OIDC client libraries (NextAuth.js, Passport.js, Authlib, Lucia) by configuring the discovery document or endpoints above:
    </p>

    <pre><code>// Example NextAuth / Auth.js Provider Configuration
import type { OAuthConfig } from "next-auth/providers";

export const DeboProvider: OAuthConfig&lt;any&gt; = {
  id: "debo",
  name: "Debo",
  type: "oauth",
  wellKnown: "https://auth.debo.life/.well-known/openid-configuration",
  authorization: { params: { scope: "openid profile email memory:read" } },
  clientId: process.env.DEBO_CLIENT_ID,
  clientSecret: process.env.DEBO_CLIENT_SECRET,
  checks: ["pkce", "state"],
  profile(profile) {
    return {
      id: profile.sub,
      name: profile.name,
      email: profile.email,
      workspaceId: profile.workspace_id,
    };
  },
};</code></pre>
  </main>

  <footer>
    Debo Platform &bull; Sovereign Identity Provider &bull; Hosted on Cloudflare Edge & Tunnels
  </footer>
</body>
</html>`;
}

function getOAuthDiscoveryJson(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/api/auth/oauth2/authorize`,
    token_endpoint: `${origin}/api/auth/oauth2/token`,
    userinfo_endpoint: `${origin}/api/auth/oauth2/userinfo`,
    revocation_endpoint: `${origin}/api/auth/oauth2/revoke`,
    jwks_uri: `${origin}/api/auth/oauth2/jwks`,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["HS256"],
    scopes_supported: ["openid", "profile", "email", "offline_access", "memory:read", "memory:write"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
    claims_supported: ["sub", "iss", "aud", "exp", "iat", "email", "email_verified", "name", "picture", "workspace_id"],
    code_challenge_methods_supported: ["S256"],
  };
}

// --- Landing Page Renderer for www.debo.life & debo.life ---
function renderLandingPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Debo — Your Thoughtful, Private Memory & Context Companion</title>
  <meta name="description" content="Debo is a cute, quiet, source-grounded personal AI memory operating system. Write in your daily journal, store notes and papers, and recall everything with exact, verified citations.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #FAF8F5;
      --card-bg: #FFFFFF;
      --text-main: #1E1B18;
      --text-muted: #6B665F;
      --accent: #2B5C56;
      --accent-hover: #1E443F;
      --accent-soft: #E8F2EE;
      --warm-peach: #FFF2ED;
      --warm-peach-text: #B45309;
      --border: #EDEAE4;
      --border-subtle: #F5F3EF;
      --font-serif: "Newsreader", Georgia, serif;
      --font-sans: "Plus Jakarta Sans", -apple-system, sans-serif;
      --font-mono: "JetBrains Mono", monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: var(--font-sans);
      line-height: 1.6;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }

    /* Top Banner Announcement */
    .top-announcement {
      background: #F3EFE6;
      text-align: center;
      padding: 0.5rem 1rem;
      font-size: 0.78rem;
      color: #5C5850;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .top-announcement strong { color: var(--text-main); }
    .top-announcement .sparkle { color: #D97706; }

    /* Header */
    header {
      position: sticky;
      top: 0;
      background: rgba(250, 248, 245, 0.94);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      z-index: 50;
      padding: 0.85rem 1.5rem;
    }
    .header-inner {
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .logo-container {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo-icon {
      width: 32px;
      height: 32px;
      background: var(--accent);
      color: #FFFFFF;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-serif);
      font-weight: 700;
      font-size: 1.15rem;
      box-shadow: 0 2px 6px rgba(43, 92, 86, 0.25);
    }
    .logo-text {
      font-family: var(--font-serif);
      font-size: 1.65rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--text-main);
    }
    .cute-pill {
      font-size: 0.7rem;
      font-weight: 600;
      padding: 2px 8px;
      background: var(--accent-soft);
      color: var(--accent);
      border-radius: 9999px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    nav {
      display: flex;
      align-items: center;
      gap: 1.25rem;
    }
    nav a.nav-link {
      font-size: 0.875rem;
      color: var(--text-muted);
      font-weight: 500;
      transition: color 0.15s;
    }
    nav a.nav-link:hover { color: var(--accent); }
    .btn-cute-nav {
      background: var(--accent);
      color: #FFFFFF !important;
      font-size: 0.85rem;
      font-weight: 600;
      padding: 0.5rem 1.25rem;
      border-radius: 9999px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      box-shadow: 0 2px 8px rgba(43, 92, 86, 0.2);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-cute-nav:hover {
      background: var(--accent-hover);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(43, 92, 86, 0.3);
    }

    /* Hero Section */
    .hero {
      max-width: 860px;
      margin: 4.5rem auto 3rem;
      text-align: center;
      padding: 0 1.5rem;
    }
    .badge-hero {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--accent);
      background: #FFFFFF;
      border: 1px solid #E2DFD8;
      padding: 5px 14px;
      border-radius: 9999px;
      margin-bottom: 1.75rem;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
    }
    .badge-hero .dot {
      width: 7px;
      height: 7px;
      background: #10B981;
      border-radius: 50%;
      display: inline-block;
    }
    h1.hero-title {
      font-family: var(--font-serif);
      font-size: 3.6rem;
      line-height: 1.12;
      font-weight: 700;
      letter-spacing: -0.03em;
      margin-bottom: 1.25rem;
      color: var(--text-main);
    }
    h1.hero-title em {
      font-style: italic;
      color: var(--accent);
      font-weight: 600;
    }
    p.hero-subtitle {
      font-size: 1.15rem;
      color: var(--text-muted);
      max-width: 660px;
      margin: 0 auto 2.5rem;
      line-height: 1.65;
    }
    .hero-actions {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 2.5rem;
    }
    .btn-hero-primary {
      background: var(--accent);
      color: #FFFFFF !important;
      font-size: 0.95rem;
      font-weight: 600;
      padding: 0.85rem 2rem;
      border-radius: 9999px;
      transition: all 0.2s ease;
      box-shadow: 0 4px 14px rgba(43, 92, 86, 0.25);
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .btn-hero-primary:hover {
      background: var(--accent-hover);
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(43, 92, 86, 0.35);
    }
    .btn-hero-secondary {
      background: #FFFFFF;
      color: var(--text-main) !important;
      border: 1px solid var(--border);
      font-size: 0.95rem;
      font-weight: 500;
      padding: 0.85rem 1.75rem;
      border-radius: 9999px;
      transition: all 0.15s ease;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.02);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-hero-secondary:hover {
      background: #F5F2EB;
      border-color: #DBD7CF;
    }

    /* Cute Interactive Product Mockup Preview */
    .preview-container {
      max-width: 1040px;
      margin: 1rem auto 5rem;
      padding: 0 1.5rem;
    }
    .preview-window {
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 20px;
      box-shadow: 0 20px 45px -15px rgba(30, 27, 24, 0.07);
      overflow: hidden;
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    .preview-window-left {
      padding: 2.25rem;
      border-right: 1px solid var(--border-subtle);
      background: #FAF8F5;
    }
    .preview-window-right {
      padding: 2.25rem;
      background: #FFFFFF;
    }
    .preview-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.25rem;
    }
    .preview-title {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-main);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .preview-dots {
      display: flex;
      gap: 6px;
    }
    .preview-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }
    .dot-red { background: #FCA5A5; }
    .dot-yellow { background: #FDE68A; }
    .dot-green { background: #86EFAC; }

    .journal-entry-preview {
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.25rem;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
    }
    .entry-date {
      font-size: 0.75rem;
      color: var(--text-muted);
      font-family: var(--font-mono);
      margin-bottom: 0.5rem;
    }
    .entry-headline {
      font-family: var(--font-serif);
      font-size: 1.15rem;
      font-weight: 600;
      margin-bottom: 0.5rem;
      color: var(--text-main);
    }
    .entry-body {
      font-size: 0.85rem;
      color: #555048;
      line-height: 1.55;
      margin-bottom: 0.85rem;
    }
    .entry-tag-list {
      display: flex;
      gap: 6px;
    }
    .tag-badge {
      font-size: 0.7rem;
      padding: 2px 8px;
      border-radius: 6px;
      background: #F3EFE6;
      color: #78716C;
      font-family: var(--font-mono);
    }

    .chat-bubble-user {
      background: #F5F2EB;
      padding: 0.85rem 1rem;
      border-radius: 14px 14px 4px 14px;
      font-size: 0.85rem;
      color: var(--text-main);
      margin-bottom: 1rem;
      max-width: 85%;
      margin-left: auto;
    }
    .chat-bubble-assistant {
      background: #FFFFFF;
      border: 1px solid var(--border);
      padding: 1rem 1.15rem;
      border-radius: 14px 14px 14px 4px;
      font-size: 0.85rem;
      line-height: 1.6;
      color: var(--text-main);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
    }
    .citation-tag {
      background: #D1FAE5;
      color: #065F46;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 0.72rem;
      display: inline-block;
      margin-left: 2px;
    }
    .citation-footer {
      margin-top: 0.75rem;
      padding-top: 0.65rem;
      border-top: 1px dashed var(--border);
      font-size: 0.72rem;
      color: var(--text-muted);
      font-family: var(--font-mono);
      display: flex;
      align-items: center;
      gap: 6px;
    }

    /* Feature Grid */
    .features-section {
      max-width: 1040px;
      margin: 0 auto 5rem;
      padding: 0 1.5rem;
    }
    .section-title-cute {
      text-align: center;
      margin-bottom: 2.5rem;
    }
    .section-title-cute h2 {
      font-family: var(--font-serif);
      font-size: 2.25rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin-bottom: 0.5rem;
    }
    .section-title-cute p {
      color: var(--text-muted);
      font-size: 1rem;
    }
    .features-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1.25rem;
    }
    .cute-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 1.75rem 1.5rem;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
    }
    .cute-card:hover {
      border-color: var(--accent);
      transform: translateY(-3px);
      box-shadow: 0 12px 24px -6px rgba(43, 92, 86, 0.08);
    }
    .card-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.25rem;
      margin-bottom: 1.25rem;
    }
    .icon-green { background: #E6F4EA; color: #1E443F; }
    .icon-peach { background: #FFF2ED; color: #B45309; }
    .icon-blue { background: #EDF4FF; color: #2563EB; }
    .icon-purple { background: #F3E8FF; color: #7C3AED; }

    .cute-card h3 {
      font-size: 1.1rem;
      font-weight: 600;
      margin-bottom: 0.5rem;
      color: var(--text-main);
    }
    .cute-card p {
      font-size: 0.875rem;
      color: var(--text-muted);
      line-height: 1.55;
      margin-bottom: 1.25rem;
    }
    .card-link {
      margin-top: auto;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--accent);
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    /* Cute Steps Section */
    .steps-section {
      max-width: 1040px;
      margin: 0 auto 5rem;
      padding: 0 1.5rem;
    }
    .steps-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1.5rem;
      margin-top: 2rem;
    }
    .step-card {
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 1.75rem;
      position: relative;
    }
    .step-number {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--accent);
      color: #FFFFFF;
      font-size: 0.8rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 1rem;
    }
    .step-card h4 {
      font-size: 1.05rem;
      font-weight: 600;
      margin-bottom: 0.5rem;
    }
    .step-card p {
      font-size: 0.85rem;
      color: var(--text-muted);
      line-height: 1.5;
    }

    /* Invariants & Security Guardrails */
    .invariants-cute {
      max-width: 1040px;
      margin: 0 auto 5rem;
      padding: 0 1.5rem;
    }
    .invariants-box {
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 2.25rem;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.02);
    }
    .invariants-header {
      margin-bottom: 1.5rem;
    }
    .invariants-header h3 {
      font-family: var(--font-serif);
      font-size: 1.5rem;
      font-weight: 700;
      margin-bottom: 0.35rem;
    }
    .invariants-header p {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
    .invariants-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1.25rem;
    }
    .invariant-item {
      padding: 1.25rem;
      background: #FAF8F5;
      border-radius: 12px;
      border: 1px solid #EFECE6;
    }
    .invariant-item h5 {
      font-size: 0.95rem;
      font-weight: 600;
      margin-bottom: 0.4rem;
      color: var(--text-main);
    }
    .invariant-item p {
      font-size: 0.825rem;
      color: var(--text-muted);
      line-height: 1.5;
    }

    /* Cute CTA Card */
    .cute-cta-banner {
      max-width: 1040px;
      margin: 0 auto 5rem;
      padding: 3.5rem 2rem;
      background: linear-gradient(135deg, #1E443F 0%, #2B5C56 100%);
      color: #FFFFFF;
      border-radius: 24px;
      text-align: center;
      position: relative;
      overflow: hidden;
      box-shadow: 0 16px 36px -10px rgba(43, 92, 86, 0.35);
    }
    .cute-cta-banner h2 {
      font-family: var(--font-serif);
      font-size: 2.5rem;
      font-weight: 700;
      margin-bottom: 0.75rem;
      letter-spacing: -0.02em;
    }
    .cute-cta-banner p {
      font-size: 1.05rem;
      color: #E2E8F0;
      max-width: 580px;
      margin: 0 auto 2rem;
      line-height: 1.6;
    }
    .btn-cta-white {
      background: #FFFFFF;
      color: var(--accent) !important;
      font-size: 0.95rem;
      font-weight: 600;
      padding: 0.85rem 2.25rem;
      border-radius: 9999px;
      transition: all 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.15);
    }
    .btn-cta-white:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
      background: #FAF8F5;
    }

    /* Footer */
    footer {
      border-top: 1px solid var(--border);
      padding: 3.5rem 1.5rem 2.5rem;
      background: #FFFFFF;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .footer-inner {
      max-width: 1040px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 2.5rem;
    }
    .footer-brand h4 {
      font-family: var(--font-serif);
      font-size: 1.4rem;
      font-weight: 700;
      color: var(--text-main);
      margin-bottom: 0.5rem;
    }
    .footer-brand p {
      font-size: 0.825rem;
      color: var(--text-muted);
      max-width: 280px;
      line-height: 1.5;
    }
    .footer-links-group {
      display: flex;
      gap: 3rem;
      flex-wrap: wrap;
    }
    .footer-col h5 {
      color: var(--text-main);
      font-size: 0.85rem;
      font-weight: 600;
      margin-bottom: 0.75rem;
    }
    .footer-col a {
      display: block;
      margin-bottom: 0.45rem;
      color: var(--text-muted);
      font-size: 0.825rem;
      transition: color 0.15s;
    }
    .footer-col a:hover { color: var(--accent); }
    .footer-bottom {
      max-width: 1040px;
      margin: 2.5rem auto 0;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.78rem;
      color: #8C867E;
      flex-wrap: wrap;
      gap: 1rem;
    }

    @media (max-width: 820px) {
      h1.hero-title { font-size: 2.6rem; }
      .preview-window { grid-template-columns: 1fr; }
      .steps-grid { grid-template-columns: 1fr; }
      nav { display: none; }
    }
  </style>
</head>
<body>
  <!-- Friendly Top Announcement -->
  <div class="top-announcement">
    <span class="sparkle">✦</span>
    <span>Introducing <strong>Login with Debo</strong>: Sovereign OAuth 2.0 & OpenID Connect Single Sign-On.</span>
    <a href="https://auth.debo.life" style="text-decoration:underline;margin-left:4px;color:var(--accent);font-weight:600;">Learn more &rarr;</a>
  </div>

  <!-- Header -->
  <header>
    <div class="header-inner">
      <div class="logo-container">
        <div class="logo-icon">D</div>
        <a href="/" class="logo-text">Debo</a>
        <span class="cute-pill">Personal Memory OS ✨</span>
      </div>
      <nav>
        <a href="https://web.debo.life/app" class="nav-link">Web App</a>
        <a href="https://auth.debo.life" class="nav-link">Login with Debo</a>
        <a href="https://docs.debo.life" class="nav-link">Documentation</a>
        <a href="https://mcp.debo.life" class="nav-link">MCP Gateway</a>
        <a href="https://web.debo.life/app" class="btn-cute-nav">
          <span>Open Debo</span>
          <span>&rarr;</span>
        </a>
      </nav>
    </div>
  </header>

  <!-- Hero Section -->
  <section class="hero">
    <div class="badge-hero">
      <span class="dot"></span>
      <span>A calm, private companion for your thoughts & context</span>
    </div>

    <h1 class="hero-title">
      Never lose an idea, insight, or memory again.
    </h1>

    <p class="hero-subtitle">
      Debo connects your journals, imported PDFs, and daily reflections into a source-grounded personal memory engine. Completely private, mathematically verifiable, and always citations-first.
    </p>

    <div class="hero-actions">
      <a href="https://web.debo.life/app" class="btn-hero-primary">
        <span>Launch Web App</span>
        <span>&rarr;</span>
      </a>
      <a href="https://auth.debo.life" class="btn-hero-secondary">
        <span>🔑 Login with Debo</span>
      </a>
      <a href="https://docs.debo.life" class="btn-hero-secondary">
        <span>📖 Read Specs</span>
      </a>
    </div>
  </section>

  <!-- Interactive Product Preview (Clean & Cute) -->
  <section class="preview-container">
    <div class="preview-window">
      <!-- Left: Journaling Experience -->
      <div class="preview-window-left">
        <div class="preview-header">
          <div class="preview-title">
            <span>📓</span>
            <span>Daily Journal &bull; BlockNote Editor</span>
          </div>
          <span class="cute-pill" style="background:#E6F4EA;color:#065F46;">✓ Autosaved</span>
        </div>

        <div class="journal-entry-preview">
          <div class="entry-date">OCTOBER 25 &bull; 3:45 PM</div>
          <div class="entry-headline">Architecture decisions for sovereign memory</div>
          <div class="entry-body">
            "We migrated from vendor-locked auth to sovereign Better Auth on Neon PostgreSQL. Every user owns their workspace deterministically. No third-party SaaS can revoke or lock our memories."
          </div>
          <div class="entry-tag-list">
            <span class="tag-badge">#architecture</span>
            <span class="tag-badge">#sovereignty</span>
            <span class="tag-badge">#journal</span>
          </div>
        </div>
      </div>

      <!-- Right: Grounded Q&A Assistant -->
      <div class="preview-window-right">
        <div class="preview-header">
          <div class="preview-title">
            <span>🧠</span>
            <span>Ask Debo &bull; LangGraph JS Engine</span>
          </div>
          <div class="preview-dots">
            <div class="preview-dot dot-red"></div>
            <div class="preview-dot dot-yellow"></div>
            <div class="preview-dot dot-green"></div>
          </div>
        </div>

        <div class="chat-bubble-user">
          "Where do we store user sessions and API keys?"
        </div>

        <div class="chat-bubble-assistant">
          Debo stores all sessions, API keys, and workspace memberships in <strong>Neon PostgreSQL via Drizzle ORM</strong> <span class="citation-tag">[^1]</span>. Client secrets are hashed with SHA-256 and never stored in plaintext.

          <div class="citation-footer">
            <span>📄</span>
            <span>Grounded Source: ADR-0016-better-auth-migration.md (Line 9)</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Clean 4-Card Feature Grid -->
  <section class="features-section" id="features">
    <div class="section-title-cute">
      <h2>Crafted with Care & Rigor</h2>
      <p>Everything you need for a private, lifelong memory assistant.</p>
    </div>

    <div class="features-grid">
      <div class="cute-card">
        <div class="card-icon-box icon-green">📓</div>
        <h3>Rich Daily Journal</h3>
        <p>Distraction-free BlockNote editor with instant autosave, tags, and background semantic embeddings.</p>
        <a href="https://web.debo.life/app/journal" class="card-link">Open Journal &rarr;</a>
      </div>

      <div class="cute-card">
        <div class="card-icon-box icon-peach">🧠</div>
        <h3>Source-Grounded Memory</h3>
        <p>Ask questions about anything you've ever saved. Every single claim links back to exact page or note excerpts.</p>
        <a href="https://web.debo.life/app/ask" class="card-link">Ask Intelligence &rarr;</a>
      </div>

      <div class="cute-card">
        <div class="card-icon-box icon-blue">🔑</div>
        <h3>Login with Debo</h3>
        <p>Full OAuth 2.0 (RFC 6749) and OpenID Connect provider with PKCE. Authorize external tools with granular consent.</p>
        <a href="https://auth.debo.life" class="card-link">Identity Provider &rarr;</a>
      </div>

      <div class="cute-card">
        <div class="card-icon-box icon-purple">⚡</div>
        <h3>Official MCP 2026</h3>
        <p>Streamable HTTP Model Context Protocol gateway. Connect Claude Desktop, Cursor IDE, and custom agents.</p>
        <a href="https://mcp.debo.life" class="card-link">MCP Gateway &rarr;</a>
      </div>
    </div>
  </section>

  <!-- 3 Cute Steps Section -->
  <section class="steps-section">
    <div class="section-title-cute">
      <h2>How Debo Works</h2>
      <p>Simple, quiet, and dependable in 3 steps.</p>
    </div>

    <div class="steps-grid">
      <div class="step-card">
        <div class="step-number">1</div>
        <h4>Capture Effortlessly</h4>
        <p>Jot quick thoughts in your journal, upload PDFs and research papers, or connect external feeds.</p>
      </div>

      <div class="step-card">
        <div class="step-number">2</div>
        <h4>Index & Ground</h4>
        <p>Debo extracts structured layouts with IBM Docling, indexes chunks into your private workspace, and computes vectors.</p>
      </div>

      <div class="step-card">
        <div class="step-number">3</div>
        <h4>Recall with Confidence</h4>
        <p>Interrogate your knowledge base via chat or external tools. Every citation points to immutable proof.</p>
      </div>
    </div>
  </section>

  <!-- Architectural Guardrails & Invariants -->
  <section class="invariants-cute">
    <div class="invariants-box">
      <div class="invariants-header">
        <h3>Architectural Guardrails & Privacy Invariants</h3>
        <p>Non-negotiable engineering principles governing every service in Debo.</p>
      </div>

      <div class="invariants-list">
        <div class="invariant-item">
          <h5>1. Non-LLM Authority</h5>
          <p>The Large Language Model is an untrusted reasoning engine, never an authority for security decisions or permissions.</p>
        </div>

        <div class="invariant-item">
          <h5>2. Source-Grounded Citations</h5>
          <p>Debo links factual assertions directly to source records. Citation coverage and unsupported-claim rates require continuous evaluation; this is not a zero-hallucination guarantee.</p>
        </div>

        <div class="invariant-item">
          <h5>3. Strict Tenant Isolation</h5>
          <p>Workspace scoping is enforced deterministically. Cross-tenant isolation remains a release gate requiring end-to-end security test verification.</p>
        </div>

        <div class="invariant-item">
          <h5>4. Cryptographic Security</h5>
          <p>Gateway requests reject forgeable caller-chosen strings. Authentication relies on HMAC-SHA256 signed bearer tokens and verified keys.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Cute Warm CTA Banner -->
  <div class="cute-cta-banner">
    <h2>Own Your Context. Cherish Your Memories.</h2>
    <p>Debo gives you an enduring second brain built on sovereign open technology. Start journaling and collecting your context today.</p>
    <a href="https://web.debo.life/app" class="btn-cta-white">
      <span>Get Started with Debo</span>
      <span>&rarr;</span>
    </a>
  </div>

  <!-- Minimalist Footer -->
  <footer>
    <div class="footer-inner">
      <div class="footer-brand">
        <h4>Debo</h4>
        <p>A private, source-grounded personal AI memory & context operating system.</p>
      </div>

      <div class="footer-links-group">
        <div class="footer-col">
          <h5>Applications</h5>
          <a href="https://web.debo.life/app">Web Dashboard</a>
          <a href="https://web.debo.life/app/journal">Daily Journal</a>
          <a href="https://web.debo.life/app/ask">Ask Companion</a>
          <a href="https://web.debo.life/app/library">Source Library</a>
        </div>

        <div class="footer-col">
          <h5>Developer & Identity</h5>
          <a href="https://auth.debo.life">Login with Debo</a>
          <a href="https://auth.debo.life/.well-known/openid-configuration">OIDC Discovery</a>
          <a href="https://web.debo.life/app/settings/developer">OAuth App Registry</a>
          <a href="https://mcp.debo.life">MCP Gateway</a>
        </div>

        <div class="footer-col">
          <h5>Documentation & Open Source</h5>
          <a href="https://docs.debo.life">Architecture Documentation</a>
          <a href="https://docs.debo.life">ADR Records</a>
          <a href="https://github.com/SH20RAJ/debo">GitHub Repository</a>
          <a href="https://github.com/SH20RAJ/debo/blob/main/PROJECT_STATUS.md">Verification Status</a>
        </div>
      </div>
    </div>

    <div class="footer-bottom">
      <div>&copy; 2026 Debo. Built with care on Cloudflare Edge, Neon PostgreSQL & Next.js.</div>
      <div>Measured citation quality &bull; Deterministic Multi-Tenancy</div>
    </div>
  </footer>
</body>
</html>`;
}



interface GatewayEnv {
  /** Origin of the real Next.js/Vercel deployment. */
  DEBO_WEB_APP_ORIGIN?: string;
  /** Origin of the OAuth 2.0 / Auth deployment. Falls back to DEBO_WEB_APP_ORIGIN. */
  DEBO_AUTH_APP_ORIGIN?: string;
  /** Origin of the Bun MCP server deployment. */
  DEBO_MCP_SERVER_ORIGIN?: string;
  /** Origin of the TypeScript workflow worker deployment. */
  DEBO_WORKER_ORIGIN?: string;
  /** Origin of the Python document-worker deployment. */
  DEBO_DOCUMENT_WORKER_ORIGIN?: string;
}

type UpstreamKey =
  | "DEBO_WEB_APP_ORIGIN"
  | "DEBO_AUTH_APP_ORIGIN"
  | "DEBO_MCP_SERVER_ORIGIN"
  | "DEBO_WORKER_ORIGIN"
  | "DEBO_DOCUMENT_WORKER_ORIGIN";

function resolveTrustedOrigin(value: string | undefined): URL | null {
  if (!value?.trim()) return null;

  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
  const isIpv6 = hostname.startsWith("[") && hostname.endsWith("]");
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash ||
    isIpv4 ||
    isIpv6 ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "debo.life" ||
    hostname.endsWith(".debo.life")
  ) {
    return null;
  }

  return parsed;
}

async function proxyToConfiguredService(
  request: Request,
  env: GatewayEnv,
  envKey: UpstreamKey,
  serviceName: string,
): Promise<Response> {
  const origin = resolveTrustedOrigin(env[envKey]);
  if (!origin) {
    return jsonResponse(
      {
        error: `${serviceName} upstream is not configured or is not a trusted HTTPS origin.`,
        code: "UPSTREAM_NOT_CONFIGURED",
        service: serviceName,
        requiredEnvironmentVariable: envKey,
      },
      503,
    );
  }

  const incoming = new URL(request.url);
  const targetUrl = new URL(`${incoming.pathname}${incoming.search}`, origin);
  const headers = new Headers(request.headers);
  for (const header of [
    "host",
    "connection",
    "content-length",
    "transfer-encoding",
    "upgrade",
  ]) {
    headers.delete(header);
  }
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", incoming.protocol.slice(0, -1));

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
    signal: request.signal,
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("cache-control", "no-store");
    responseHeaders.set("x-content-type-options", "nosniff");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch {
    return jsonResponse(
      {
        error: `${serviceName} upstream is temporarily unavailable.`,
        code: "UPSTREAM_UNAVAILABLE",
        service: serviceName,
      },
      502,
    );
  }
}

// --- Main Worker Fetch Dispatcher ---
export default {
  async fetch(request: Request, env: GatewayEnv = {}): Promise<Response> {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (
      host === "www.debo.life" ||
      host === "debo.life" ||
      host === "localhost" ||
      host === "127.0.0.1"
    ) {
      if (
        url.pathname.startsWith("/app") ||
        url.pathname === "/login" ||
        url.pathname.startsWith("/login/") ||
        url.pathname === "/signup" ||
        url.pathname.startsWith("/signup/")
      ) {
        return Response.redirect(
          `https://web.debo.life${url.pathname}${url.search}`,
          302,
        );
      }

      return new Response(renderLandingPageHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (host === "docs.debo.life") {
      return new Response(renderDocsHtml(), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (host === "auth.debo.life") {
      if (
        url.pathname === "/.well-known/openid-configuration" ||
        url.pathname === "/.well-known/oauth-authorization-server"
      ) {
        return jsonResponse(getOAuthDiscoveryJson("https://auth.debo.life"), 200);
      }

      if (url.pathname === "/api/auth/oauth2/jwks") {
        return jsonResponse(
          {
            keys: [
              {
                kty: "oct",
                use: "sig",
                kid: "debo-auth-key-1",
                alg: "HS256",
              },
            ],
          },
          200,
        );
      }

      if (
        url.pathname === "/" ||
        url.pathname === "/portal" ||
        url.pathname === "/guide"
      ) {
        return new Response(renderAuthPortalHtml(), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=300",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }

      const upstreamKey: UpstreamKey =
        env.DEBO_AUTH_APP_ORIGIN || !env.DEBO_WEB_APP_ORIGIN
          ? "DEBO_AUTH_APP_ORIGIN"
          : "DEBO_WEB_APP_ORIGIN";
      return proxyToConfiguredService(request, env, upstreamKey, "auth");
    }

    if (host === "web.debo.life" || host === "app.debo.life") {
      return proxyToConfiguredService(request, env, "DEBO_WEB_APP_ORIGIN", "web");
    }

    if (host === "mcp.debo.life") {
      return proxyToConfiguredService(request, env, "DEBO_MCP_SERVER_ORIGIN", "mcp");
    }

    if (host === "worker.debo.life") {
      return proxyToConfiguredService(request, env, "DEBO_WORKER_ORIGIN", "worker");
    }

    if (host === "docworker.debo.life") {
      return proxyToConfiguredService(
        request,
        env,
        "DEBO_DOCUMENT_WORKER_ORIGIN",
        "document-worker",
      );
    }

    return jsonResponse(
      {
        message: "Debo Edge Gateway",
        code: "UNKNOWN_HOST",
        host,
        endpoints: [
          "https://docs.debo.life",
          "https://auth.debo.life",
          "https://web.debo.life",
          "https://mcp.debo.life",
          "https://worker.debo.life",
          "https://docworker.debo.life",
        ],
      },
      404,
    );
  },
};
