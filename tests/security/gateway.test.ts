import { describe, expect, it } from "bun:test";
import gateway from "../../apps/gateway/src/index";

const SERVICE_HOSTS = [
  {
    host: "web.debo.life",
    envKey: "DEBO_WEB_APP_ORIGIN",
    route: "/app",
  },
  {
    host: "app.debo.life",
    envKey: "DEBO_WEB_APP_ORIGIN",
    route: "/api/health",
  },
  {
    host: "mcp.debo.life",
    envKey: "DEBO_MCP_SERVER_ORIGIN",
    route: "/mcp",
  },
  {
    host: "worker.debo.life",
    envKey: "DEBO_WORKER_ORIGIN",
    route: "/events",
  },
  {
    host: "auth.debo.life",
    envKey: "DEBO_AUTH_APP_ORIGIN",
    route: "/api/auth/oauth2/token",
  },
  {
    host: "auth.debo.life",
    envKey: "DEBO_AUTH_APP_ORIGIN",
    route: "/.well-known/openid-configuration",
  },
  {
    host: "auth.debo.life",
    envKey: "DEBO_AUTH_APP_ORIGIN",
    route: "/api/auth/oauth2/jwks",
  },
  {
    host: "docworker.debo.life",
    envKey: "DEBO_DOCUMENT_WORKER_ORIGIN",
    route: "/process-document",
  },
] as const;

describe("gateway upstream routing", () => {
  it("fails closed for every application service when its upstream is not configured", async () => {
    for (const item of SERVICE_HOSTS) {
      const response = await gateway.fetch(
        new Request(`https://${item.host}${item.route}`),
        {},
      );

      expect(response.status).toBe(503);
      const body = await response.json() as {
        code?: string;
        requiredEnvironmentVariable?: string;
      };
      expect(body.code).toBe("UPSTREAM_NOT_CONFIGURED");
      expect(body.requiredEnvironmentVariable).toBe(item.envKey);
    }
  });

  it("rejects HTTP, loopback, and same-gateway upstream origins", async () => {
    const unsafeOrigins = [
      "http://my-service.example.com",
      "https://localhost:3000",
      "https://127.0.0.1:3000",
      "https://web.debo.life",
      "https://origin.debo.life",
      "https://user:password@my-service.example.com",
      "https://my-service.example.com/path",
    ];

    for (const origin of unsafeOrigins) {
      const response = await gateway.fetch(
        new Request("https://web.debo.life/api/health"),
        { DEBO_WEB_APP_ORIGIN: origin },
      );
      expect(response.status).toBe(503);
      const body = await response.json() as { code?: string };
      expect(body.code).toBe("UPSTREAM_NOT_CONFIGURED");
    }
  });

  it("redirects app links from the apex domain without passing credentials to a mock login form", async () => {
    const response = await gateway.fetch(
      new Request("https://debo.life/app?next=%2Fapp%2Fjournal"),
      {},
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://web.debo.life/app?next=%2Fapp%2Fjournal",
    );
  });

  it("serves the public docs without rendering the legacy private workspace", async () => {
    const response = await gateway.fetch(
      new Request("https://docs.debo.life/"),
      {},
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("Debo Documentation");
    expect(html).not.toContain("Cursor MCP Agent");
    expect(html).not.toContain("Building Debo: Private Memory OS Architecture");
  });

  it("does not present static documentation as live health or readiness evidence", async () => {
    const response = await gateway.fetch(new Request("https://docs.debo.life/"), {});
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("Deployment verification");
    expect(html).toContain("does not verify CI status");
    expect(html).not.toContain("200 OK (Workflow Engine)");
    expect(html).not.toContain("Live Service Mesh & Health Status");
  });

  it("does not claim zero hallucinations or unmeasured cross-tenant fuzzing results", async () => {
    const response = await gateway.fetch(new Request("https://debo.life/"), {});
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("not a zero-hallucination guarantee");
    expect(html).toContain("remains a release gate");
    expect(html).not.toContain("Zero Hallucinations Guarantee");
    expect(html).not.toContain("0.00% under fuzzing");
  });

  it("serves the public auth & SSO portal on auth.debo.life", async () => {
    const response = await gateway.fetch(
      new Request("https://auth.debo.life/"),
      {},
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("Login with Debo");
    expect(html).toContain("OAuth 2.0 & OpenID Connect Provider");
    expect(html).toContain("RFC 6749");
    expect(html).toContain("RFC 7636");
  });

  it("proxies OIDC discovery and JWKS from the configured auth service", async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const target = String(input);
      requestedUrls.push(target);
      const pathname = new URL(target).pathname;

      if (pathname === "/.well-known/openid-configuration") {
        return new Response(JSON.stringify({
          issuer: "https://auth.debo.life",
          authorization_endpoint: "https://auth.debo.life/api/auth/oauth2/authorize",
          token_endpoint: "https://auth.debo.life/api/auth/oauth2/token",
          id_token_signing_alg_values_supported: ["RS256"],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (pathname === "/api/auth/oauth2/jwks") {
        return new Response(JSON.stringify({
          keys: [{
            kty: "RSA",
            use: "sig",
            kid: "rsa-test-key",
            alg: "RS256",
            n: "test-public-modulus",
            e: "AQAB",
          }],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    try {
      const env = { DEBO_AUTH_APP_ORIGIN: "https://auth-origin.example.net" };
      const discoveryRes = await gateway.fetch(
        new Request("https://auth.debo.life/.well-known/openid-configuration"),
        env,
      );
      expect(discoveryRes.status).toBe(200);
      expect(discoveryRes.headers.get("cache-control")).toBe("no-store");
      const discovery = await discoveryRes.json() as any;
      expect(discovery.issuer).toBe("https://auth.debo.life");
      expect(discovery.id_token_signing_alg_values_supported).toEqual(["RS256"]);

      const jwksRes = await gateway.fetch(
        new Request("https://auth.debo.life/api/auth/oauth2/jwks"),
        env,
      );
      expect(jwksRes.status).toBe(200);
      const jwks = await jwksRes.json() as any;
      expect(jwks.keys[0]).toMatchObject({ kty: "RSA", alg: "RS256", e: "AQAB" });
      expect(jwks.keys[0]).not.toHaveProperty("d");

      expect(requestedUrls).toEqual([
        "https://auth-origin.example.net/.well-known/openid-configuration",
        "https://auth-origin.example.net/api/auth/oauth2/jwks",
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns 404 for an unknown host", async () => {
    const response = await gateway.fetch(
      new Request("https://unrecognized.example.com/"),
      {},
    );
    expect(response.status).toBe(404);
    const body = await response.json() as { code?: string };
    expect(body.code).toBe("UNKNOWN_HOST");
  });
});
