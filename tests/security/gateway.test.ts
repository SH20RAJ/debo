import { describe, expect, it } from "bun:test";
import gateway from "../../apps/gateway/src/index";

const TEST_SECRET = "gateway-test-secret-with-more-than-32-characters";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

async function signedToken(
  payload: Record<string, unknown>,
  secret = TEST_SECRET,
): Promise<string> {
  const encoded = encodeBase64Url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encoded)),
  );
  const hex = Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
  return `debo_tok_${encoded}.${hex}`;
}

function rpcRequest(token: string, method: string, params?: Record<string, unknown>): Request {
  return new Request("https://mcp.debo.life/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: "test-1", method, params }),
  });
}

function tokenPayload(
  workspaceId: string,
  scopes: string[],
  exp = Date.now() + 60_000,
): Record<string, unknown> {
  return {
    workspaceId,
    userId: `usr_${workspaceId}`,
    role: "member",
    scopes,
    iat: Date.now(),
    exp,
  };
}

async function callTool(
  token: string,
  name: string,
  args: Record<string, unknown>,
  env: Record<string, string | undefined> = { DEBO_INTERNAL_AUTH_SECRET: TEST_SECRET },
): Promise<{ response: Response; body: any; toolOutput?: any }> {
  const response = await gateway.fetch(
    rpcRequest(token, "tools/call", { name, arguments: args }),
    env,
  );
  const body = await response.json() as any;
  let toolOutput: any;
  if (body.result?.content?.[0]?.text) {
    try {
      toolOutput = JSON.parse(body.result.content[0].text);
    } catch {
      toolOutput = body.result.content[0].text;
    }
  }
  return { response, body, toolOutput };
}

describe("gateway security boundary", () => {
  it("rejects long unsigned API-key-looking tokens instead of granting an owner identity", async () => {
    const token = `debo_live_${"A".repeat(90)}`;
    const response = await gateway.fetch(
      rpcRequest(token, "tools/list"),
      { DEBO_INTERNAL_AUTH_SECRET: TEST_SECRET },
    );
    expect(response.status).toBe(401);
  });

  it("rejects signed MCP tokens when the runtime secret is absent", async () => {
    const token = await signedToken(tokenPayload("wsp_missing_secret", ["tools.execute", "memory.read"]));
    const response = await gateway.fetch(rpcRequest(token, "tools/list"), {});
    expect(response.status).toBe(401);
  });

  it("rejects expired signed tokens", async () => {
    const token = await signedToken(
      tokenPayload("wsp_expired", ["tools.execute", "memory.read"], Date.now() - 1_000),
    );
    const response = await gateway.fetch(
      rpcRequest(token, "tools/list"),
      { DEBO_INTERNAL_AUTH_SECRET: TEST_SECRET },
    );
    expect(response.status).toBe(401);
  });

  it("enforces tool-specific scopes, not just a valid signature", async () => {
    const readOnly = await signedToken(tokenPayload("wsp_read_only", ["tools.execute", "memory.read"]));
    const result = await callTool(readOnly, "debo_save_memory", { content: "should not save" });
    expect(result.response.status).toBe(403);
    expect(result.body.error?.code).toBe(-32003);
  });

  it("prevents cross-workspace reads, updates and deletion of memory IDs", async () => {
    const alphaToken = await signedToken(
      tokenPayload("wsp_gateway_alpha", ["tools.execute", "memory.read", "memory.write", "memory.delete"]),
    );
    const betaToken = await signedToken(
      tokenPayload("wsp_gateway_beta", ["tools.execute", "memory.read", "memory.write", "memory.delete"]),
    );

    const saved = await callTool(alphaToken, "debo_save_memory", {
      content: "ALPHA_PRIVATE_FIXTURE_8492",
    });
    expect(saved.response.status).toBe(200);
    const id = saved.toolOutput?.memory?.id as string;
    expect(id).toBeTruthy();

    const readAsBeta = await callTool(betaToken, "debo_get_memory", { memory_id: id });
    expect(readAsBeta.response.status).toBe(200);
    expect(readAsBeta.toolOutput).toEqual({ error: "Memory record not found" });

    const updateAsBeta = await callTool(betaToken, "debo_update_memory", {
      memory_id: id,
      content: "OVERWRITTEN_BY_BETA",
    });
    expect(updateAsBeta.toolOutput).toEqual({
      error: "Memory record not found",
      memory_id: id,
    });

    const deleteAsBeta = await callTool(betaToken, "debo_forget_memory", { memory_id: id });
    expect(deleteAsBeta.toolOutput).toEqual({ memory_id: id, deleted: false });

    const readAsAlpha = await callTool(alphaToken, "debo_get_memory", { memory_id: id });
    expect(readAsAlpha.toolOutput?.memory?.content).toBe("ALPHA_PRIVATE_FIXTURE_8492");
  });

  it("does not serve the legacy seeded workspace when the real app origin is missing", async () => {
    const response = await gateway.fetch(
      new Request("https://web.debo.life/app"),
      {},
    );
    expect(response.status).toBe(503);
    const body = await response.json() as any;
    expect(body.code).toBe("WEB_APP_ORIGIN_NOT_CONFIGURED");
    expect(JSON.stringify(body)).not.toContain("Building Debo: Private Memory OS Architecture");
  });

  it("rejects an app origin pointing back at Debo and avoids a proxy loop", async () => {
    const response = await gateway.fetch(
      new Request("https://web.debo.life/app"),
      { DEBO_WEB_APP_ORIGIN: "https://app.debo.life" },
    );
    expect(response.status).toBe(503);
  });
});
