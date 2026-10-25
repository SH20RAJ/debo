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

  it("does not make unverified production, confidence, hallucination, or tenant-safety claims", async () => {
    const response = await gateway.fetch(new Request("https://debo.life/"), {});
    expect(response.status).toBe(200);
    const html = await response.text();

    expect(html).toContain("PRODUCTION VERIFICATION PENDING");
    expect(html).toContain("ILLUSTRATIVE EXAMPLE");
    for (const unsupportedClaim of [
      "PRODUCTION BUILD ACTIVE",
      "0.00% CROSS-TENANT LEAKAGE",
      "mathematical certainty",
      "zero hallucinations",
      "98% CONFIDENCE",
      "0.00% under fuzzing",
      "Zero Hallucinations Guarantee",
      "ADR-0007-mcp.md (Offset: 412",
    ]) {
      expect(html.toLowerCase()).not.toContain(unsupportedClaim.toLowerCase());
    }
  });

  it("does not present static documentation as live health-check evidence", async () => {
    const response = await gateway.fetch(new Request("https://docs.debo.life/"), {});
    expect(response.status).toBe(200);
    const html = await response.text();

    expect(html).toContain("Live Health Not Verified Here");
    expect(html).toContain("Not verified by this static document");
    expect(html).not.toContain("200 OK (Workflow Engine)");
    expect(html).not.toContain("200 OK (Streamable MCP)");
    expect(html).not.toContain("200 OK (Next.js Application)");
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
