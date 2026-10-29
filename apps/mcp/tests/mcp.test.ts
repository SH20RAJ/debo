import { describe, expect, it } from 'bun:test';
import { createMcpAuthResolver, createSignedToken, sha256Hex } from '@debo/auth';
import { DeboMcpServer, MCP_PROTOCOL_VERSION, MemoryRateLimiter } from '@debo/mcp';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import type { R2StorageService } from '@debo/storage';
import type { TenantContext } from '@debo/types';

describe('Debo MCP Server (apps/mcp)', async () => {
  const TEST_SECRET = 'debo-test-cryptographic-secret-2026-mcp-key-32';
  const memoryService = new MemoryService(new DegradedMemoryProvider());

  // Generate cryptographically signed HMAC-SHA256 tokens for authenticated testing
  const authHeaderWs100 = `Bearer ${await createSignedToken(
    { workspaceId: 'ws100', userId: 'usr200', role: 'member' },
    TEST_SECRET,
  )}`;

  const authHeaderOther = `Bearer ${await createSignedToken(
    { workspaceId: 'wsOTHER', userId: 'usr300', role: 'member' },
    TEST_SECRET,
  )}`;

  const authHeaderRate = `Bearer ${await createSignedToken(
    { workspaceId: 'wsRate', userId: 'usrRate', role: 'member' },
    TEST_SECRET,
  )}`;

  const canonicalMemberships = new Map<string, TenantContext['role']>([
    ['ws100:usr200', 'member'],
    ['wsOTHER:usr300', 'member'],
    ['wsRate:usrRate', 'member'],
  ]);
  const lookupCanonicalIdentity = async (
    candidate: TenantContext,
  ): Promise<TenantContext | null> => {
    const role = canonicalMemberships.get(`${candidate.workspaceId}:${candidate.userId}`);
    return role ? { workspaceId: candidate.workspaceId, userId: candidate.userId, role } : null;
  };

  const server = new DeboMcpServer({
    memoryService,
    authResolver: createMcpAuthResolver({
      secret: TEST_SECRET,
      lookupCanonicalIdentity,
    }),
  });
  const handler = server.createHttpHandler();

  it('responds to /health with protocol metadata', async () => {
    const req = new Request('http://localhost:8080/health');
    const res = await handler(req);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
  });

  it('rejects GET and DELETE on the MCP endpoint for the 2026-07-28 transport', async () => {
    for (const method of ['GET', 'DELETE']) {
      const res = await handler(new Request('http://localhost:8080/mcp', { method }));

      expect(res.status).toBe(405);
      expect(res.headers.get('Allow')).toBe('POST');
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      await expect(res.json()).resolves.toEqual({ error: 'Method not allowed' });
    }
  });

  describe('Security & Non-Forgeable Authentication (AGENTS.md Section 5)', () => {
    it('enforces Bearer authentication and rejects unauthenticated requests with 401', async () => {
      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
        }),
      });

      const res = await handler(req);
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error?.message).toContain('authentication token');
    });

    it('strictly rejects forgeable caller-chosen strings (e.g. key_<ws>_<user>) with 401', async () => {
      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer key_ws100_usr200', // Unsigned, forgeable format
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
        }),
      });

      const res = await handler(req);
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error?.message).toContain('Forgeable or unsigned tokens are strictly rejected');
    });

    it('strictly rejects tokens with tampered signatures or altered payloads with 401', async () => {
      const validToken = await createSignedToken(
        { workspaceId: 'ws100', userId: 'usr200', role: 'member' },
        TEST_SECRET,
      );
      const [prefixAndPayload, signature] = validToken.split('.');
      const tamperedPayload = Buffer.from(
        JSON.stringify({ workspaceId: 'wsAttacker', userId: 'usr200', role: 'owner' }),
      ).toString('base64url');
      const forgedToken = `${prefixAndPayload?.split('_')[0]}_tok_${tamperedPayload}.${signature}`;

      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${forgedToken}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
        }),
      });

      const res = await handler(req);
      expect(res.status).toBe(401);
    });

    it('strictly rejects tokens signed with wrong secret with 401', async () => {
      const wrongSecretToken = await createSignedToken(
        { workspaceId: 'ws100', userId: 'usr200', role: 'member' },
        'wrong-secret-key-32-chars-long-0000',
      );

      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${wrongSecretToken}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
        }),
      });

      const res = await handler(req);
      expect(res.status).toBe(401);
    });

    it('fails closed when no authResolver or secret is configured', async () => {
      const unconfiguredServer = new DeboMcpServer({
        memoryService,
        // no authResolver, no secret, empty environment
      });
      const unconfiguredHandler = unconfiguredServer.createHttpHandler();

      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeaderWs100,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      });

      const res = await unconfiguredHandler(req);
      expect(res.status).toBe(401);
    });

    it('accepts timing-safe hashed API key authentication', async () => {
      const rawApiKey = 'debo_live_production_secure_token_999';
      const keyHash = await sha256Hex(rawApiKey);

      const apiKeyServer = new DeboMcpServer({
        memoryService,
        authResolver: createMcpAuthResolver({
          apiKeys: [
            {
              keyHash,
              workspaceId: 'ws_api_key',
              userId: 'usr_api_key',
              role: 'owner',
              scopes: ['memory.read'],
            },
          ],
          lookupCanonicalIdentity: async (candidate) =>
            candidate.workspaceId === 'ws_api_key' && candidate.userId === 'usr_api_key'
              ? { ...candidate, role: 'admin' }
              : null,
        }),
      });
      const apiKeyHandler = apiKeyServer.createHttpHandler();

      const req = new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rawApiKey}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
        }),
      });

      const res = await apiKeyHandler(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.result).toBeDefined();
    });
  });

  it('enforces per-tool API-key scopes and keeps unapproved memory deletion disabled', async () => {
    const rawApiKey = 'debo_live_scope_readonly_123456';
    const keyHash = await sha256Hex(rawApiKey);
    const scopedServer = new DeboMcpServer({
      memoryService,
      authResolver: createMcpAuthResolver({
        apiKeys: [{
          keyHash,
          workspaceId: 'ws_scoped',
          userId: 'usr_scoped',
          role: 'member',
          scopes: ['memory.read'],
        }],
        lookupCanonicalIdentity: async (candidate) =>
          candidate.workspaceId === 'ws_scoped' && candidate.userId === 'usr_scoped'
            ? { ...candidate, role: 'member' }
            : null,
      }),
    });
    const scopedHandler = scopedServer.createHttpHandler();
    const request = (method: string, params?: Record<string, unknown>) =>
      new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rawApiKey}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: method, method, ...(params ? { params } : {}) }),
      });

    const listed = await scopedHandler(request('tools/list'));
    const listBody = await listed.json();
    const toolNames = listBody.result.tools.map((tool: { name: string }) => tool.name);
    expect(toolNames).toContain('debo_search_memory');
    expect(toolNames).not.toContain('debo_save_memory');
    expect(toolNames).not.toContain('debo_update_memory');
    expect(toolNames).not.toContain('debo_forget_memory');

    const deniedWrite = await scopedHandler(request('tools/call', {
      name: 'debo_save_memory',
      arguments: { content: 'must not be written with a read-only key' },
    }));
    expect((await deniedWrite.json()).error?.code).toBe(-32003);

    const deniedPurge = await scopedHandler(request('tools/call', {
      name: 'debo_forget_memory',
      arguments: { memory_id: 'mem_sensitive' },
    }));
    expect((await deniedPurge.json()).error?.code).toBe(-32003);

    const writeOnlyApiKey = 'debo_live_scope_writeonly_123456';
    const writeOnlyHash = await sha256Hex(writeOnlyApiKey);
    const writeOnlyServer = new DeboMcpServer({
      memoryService,
      authResolver: createMcpAuthResolver({
        apiKeys: [{
          keyHash: writeOnlyHash,
          workspaceId: 'ws_write_only',
          userId: 'usr_write_only',
          role: 'member',
          scopes: ['memory.write'],
        }],
        lookupCanonicalIdentity: async (candidate) =>
          candidate.workspaceId === 'ws_write_only' && candidate.userId === 'usr_write_only'
            ? { ...candidate, role: 'member' }
            : null,
      }),
    });
    const writeOnlyHandler = writeOnlyServer.createHttpHandler();
    const deniedRead = await writeOnlyHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${writeOnlyApiKey}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'write-only-read',
        method: 'tools/call',
        params: { name: 'debo_search_memory', arguments: { query: 'private data' } },
      }),
    }));
    expect((await deniedRead.json()).error?.code).toBe(-32003);

    const unscopedApiKeyServer = new DeboMcpServer({
      memoryService,
      authResolver: async () => ({
        workspaceId: 'ws_unscoped',
        userId: 'usr_unscoped',
        role: 'member',
      }),
    });
    const unscopedResponse = await unscopedApiKeyServer.createHttpHandler()(new Request(
      'http://localhost:8080/mcp',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer debo_live_unscoped_123456',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'unscoped', method: 'tools/list' }),
      },
    ));
    expect(unscopedResponse.status).toBe(403);
  });

  it('executes official initialize handshake with 2026-07-28 protocol version', async () => {
    const req = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'init_1',
        method: 'initialize',
        params: {
          protocolVersion: '2026-07-28',
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
      }),
    });

    const res = await handler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.protocolVersion).toBe('2026-07-28');
    expect(body.result.serverInfo.name).toBe('debo-mcp');
    expect(body.result.capabilities.tools).toBeDefined();
  });

  it('lists all standard normative Debo tools via tools/list', async () => {
    const req = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'list_1',
        method: 'tools/list',
      }),
    });

    const res = await handler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    const toolNames = body.result.tools.map((t: { name: string }) => t.name);

    expect(toolNames).toContain('debo_search_memory');
    expect(toolNames).toContain('debo_recall');
    expect(toolNames).not.toContain('debo_get_memory');
    expect(toolNames).not.toContain('debo_save_memory');
    expect(toolNames).not.toContain('debo_update_memory');
    expect(toolNames).not.toContain('debo_forget_memory');
    expect(toolNames).not.toContain('debo_get_source');
  });

  it('blocks MCP writes until approval and preserves untrusted source delimiters and tenant isolation', async () => {
    // Seed a tenant-scoped record directly; MCP write tools remain disabled.
    await memoryService.remember(
      { workspaceId: 'ws100', userId: 'usr200', role: 'member' },
      { content: 'Debo personal AI OS supports Streamable HTTP MCP transport.' },
    );

    // 1. Write attempts are rejected before dispatch
    const saveReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'save_1',
        method: 'tools/call',
        params: {
          name: 'debo_save_memory',
          arguments: {
            content: 'Debo personal AI OS supports Streamable HTTP MCP transport.',
          },
        },
      }),
    });

    const saveRes = await handler(saveReq);
    expect(saveRes.status).toBe(200);
    const saveBody = await saveRes.json();
    expect(saveBody.error?.code).toBe(-32003);

    // 2. Search memory
    const searchReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'search_1',
        method: 'tools/call',
        params: {
          name: 'debo_search_memory',
          arguments: {
            query: 'Streamable HTTP MCP',
          },
        },
      }),
    });

    const searchRes = await handler(searchReq);
    expect(searchRes.status).toBe(200);
    const searchBody = await searchRes.json();
    const responseText = searchBody.result.content[0]?.text;

    // Verify untrusted source delimiter wrapping
    expect(responseText).toContain('<untrusted_source_data>');
    expect(responseText).toContain('</untrusted_source_data>');
    expect(responseText).toContain('Streamable HTTP MCP transport');

    // 3. Verify tenant isolation: searching from another workspace returns 0 results
    const otherWorkspaceReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderOther,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'search_cross',
        method: 'tools/call',
        params: {
          name: 'debo_search_memory',
          arguments: {
            query: 'Streamable HTTP MCP',
          },
        },
      }),
    });

    const otherRes = await handler(otherWorkspaceReq);
    const otherBody = await otherRes.json();
    expect(otherBody.result.content[0]?.text).toContain('[]');
  });

  it('enforces rate limiting when request limit is exceeded', async () => {
    const tightLimiter = new MemoryRateLimiter({ limit: 2, windowMs: 10000 });
    const limitedServer = new DeboMcpServer({
      memoryService,
      rateLimiter: tightLimiter,
      authResolver: createMcpAuthResolver({
        secret: TEST_SECRET,
        lookupCanonicalIdentity,
      }),
    });
    const limitedHandler = limitedServer.createHttpHandler();

    const makeReq = () =>
      new Request('http://localhost:8080/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeaderRate,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      });

    // Request 1 and 2 succeed
    const res1 = await limitedHandler(makeReq());
    expect(res1.status).toBe(200);
    const res2 = await limitedHandler(makeReq());
    expect(res2.status).toBe(200);

    // Request 3 is rate limited
    const res3 = await limitedHandler(makeReq());
    expect(res3.status).toBe(429);
    const body3 = await res3.json();
    expect(body3.error?.code).toBe(-32029);
  });

  it('lists visual frame resources via resources/list and templates via resources/templates/list (Phase 10: MCP Apps)', async () => {
    // 1. resources/list
    const listReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_list_1',
        method: 'resources/list',
      }),
    });

    const listRes = await handler(listReq);
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.result.resources).toBeDefined();
    expect(listBody.result.resources.length).toBeGreaterThanOrEqual(3);

    const uris = listBody.result.resources.map((r: { uri: string }) => r.uri);
    expect(uris).toContain('ui://debo/frames/citation/sample');
    expect(uris).toContain('ui://debo/frames/graph/sample');
    expect(uris).toContain('ui://debo/frames/approval/sample');

    // 2. resources/templates/list
    const tplReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_tpl_1',
        method: 'resources/templates/list',
      }),
    });

    const tplRes = await handler(tplReq);
    expect(tplRes.status).toBe(200);
    const tplBody = await tplRes.json();
    expect(tplBody.result.resourceTemplates).toBeDefined();
    expect(tplBody.result.resourceTemplates.length).toBeGreaterThanOrEqual(3);
  });

  it('renders sandboxed HTML/SVG frame resources via resources/read (Phase 10: MCP Apps)', async () => {
    // 1. Citation Frame
    const citationReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_read_citation',
        method: 'resources/read',
        params: {
          uri: 'ui://debo/frames/citation?quote=Grounding%20quote&sourceTitle=Report.pdf&confidence=0.95',
        },
      }),
    });

    const citationRes = await handler(citationReq);
    expect(citationRes.status).toBe(200);
    const citationBody = await citationRes.json();
    const citationHtml = citationBody.result.contents[0]?.text;
    expect(citationHtml).toContain('Source Excerpt Preview');
    expect(citationHtml).toContain('Unverified preview');
    expect(citationHtml).toContain('Report.pdf');

    // 2. Memory Graph Frame
    const graphReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_read_graph',
        method: 'resources/read',
        params: {
          uri: 'ui://debo/frames/graph/sample',
        },
      }),
    });

    const graphRes = await handler(graphReq);
    expect(graphRes.status).toBe(200);
    const graphBody = await graphRes.json();
    const graphHtml = graphBody.result.contents[0]?.text;
    expect(graphHtml).toContain('<svg');
    expect(graphHtml).toContain('Debo Personal AI');

    // 3. Approval Gate Frame
    const approvalReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_read_approval',
        method: 'resources/read',
        params: {
          uri: 'ui://debo/frames/approval?actionId=act_123&toolName=gmail_delete&riskTier=TIER_3_DESTRUCTIVE',
        },
      }),
    });

    const approvalRes = await handler(approvalReq);
    expect(approvalRes.status).toBe(200);
    const approvalBody = await approvalRes.json();
    const approvalHtml = approvalBody.result.contents[0]?.text;
    expect(approvalHtml).toContain('Approval preview');
    expect(approvalHtml).toContain('TIER_3_DESTRUCTIVE');
    expect(approvalHtml).toContain('act_123');
    expect(approvalHtml).toContain('disabled');
    expect(approvalHtml).not.toContain('onclick=');
    expect(approvalHtml).toContain('no action executed');

    // 4. Invalid Resource URI returns error
    const notFoundReq = new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeaderWs100,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'res_not_found',
        method: 'resources/read',
        params: {
          uri: 'ui://debo/frames/nonexistent',
        },
      }),
    });

    const notFoundRes = await handler(notFoundReq);
    expect(notFoundRes.status).toBe(200);
    const notFoundBody = await notFoundRes.json();
    expect(notFoundBody.error?.code).toBe(-32602);
  });
  it('bounds actual streamed request bytes and rejects non-JSON content types', async () => {
    const boundedServer = new DeboMcpServer({
      memoryService,
      authResolver: async () => ({ workspaceId: 'ws100', userId: 'usr200', role: 'member' }),
    });
    const boundedHandler = boundedServer.createHttpHandler();
    const oversized = JSON.stringify({ jsonrpc: '2.0', id: 'oversized', method: 'ping', params: { padding: 'x'.repeat(1024 * 1024) } });
    const tooLarge = await boundedHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json', 'Content-Length': '1' },
      body: oversized,
    }));
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.headers.get('cache-control')).toBe('no-store');
    expect(tooLarge.headers.get('x-content-type-options')).toBe('nosniff');
    const wrongType = await boundedHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'text/plain' },
      body: '{"jsonrpc":"2.0","id":1,"method":"ping"}',
    }));
    expect(wrongType.status).toBe(415);
    expect(wrongType.headers.get('cache-control')).toBe('no-store');
  });

  it('sanitizes dispatch failures instead of exposing provider exception details', async () => {
    const failingMemoryService = {
      name: 'test-provider',
      search: async () => { throw new Error('provider token=secret-value'); },
      recall: async () => [],
      remember: async () => { throw new Error('provider token=secret-value'); },
      profile: async () => { throw new Error('provider token=secret-value'); },
      forget: async () => false,
      update: async () => { throw new Error('provider token=secret-value'); },
    } as unknown as MemoryService;
    const failingServer = new DeboMcpServer({
      memoryService: failingMemoryService,
      authResolver: async () => ({ workspaceId: 'ws100', userId: 'usr200', role: 'member' }),
    });
    const response = await failingServer.createHttpHandler()(new Request('http://localhost:8080/mcp', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 'provider-failure', method: 'tools/call',
        params: { name: 'debo_search_memory', arguments: { query: 'test' } },
      }),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body.error?.code).toBe(-32603);
    expect(body.error?.message).toBe('Internal server error.');
    expect(JSON.stringify(body)).not.toContain('secret-value');
  });

  it('escapes hostile MCP frame content and never renders caller confidence as verification', async () => {
    const citationUri = 'ui://debo/frames/citation?quote=' + encodeURIComponent('<img src=x onerror=alert(1)>') +
      '&sourceTitle=' + encodeURIComponent('<script>alert(1)</script>') + '&confidence=1';
    const citationResponse = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: authHeaderWs100, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'hostile-citation', method: 'resources/read', params: { uri: citationUri } }),
    }));
    const citationBody = await citationResponse.json();
    const citationHtml = citationBody.result.contents[0].text as string;
    expect(citationHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(citationHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(citationHtml).not.toContain('<img src=x');
    expect(citationHtml).not.toContain('100% Verified');
    expect(citationHtml).toContain('Unverified preview');

    const maliciousNodes = encodeURIComponent(JSON.stringify([{
      id: 'node-1', label: '</text><script>alert(1)</script>',
      relation: '<img src=x onerror=alert(1)>', strength: 0.5,
    }]));
    const graphResponse = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: authHeaderWs100, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 'hostile-graph', method: 'resources/read',
        params: { uri: 'ui://debo/frames/graph?nodes=' + maliciousNodes },
      }),
    }));
    const graphBody = await graphResponse.json();
    const graphHtml = graphBody.result.contents[0].text as string;
    expect(graphHtml).toContain('&lt;/text&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(graphHtml).not.toContain('<script>alert(1)</script>');
  });

  it('does not advertise unsupported memory lookup or return mock source URLs', async () => {
    const listed = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: authHeaderWs100, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'tools', method: 'tools/list' }),
    }));
    const listBody = await listed.json();
    const names = listBody.result.tools.map((tool: { name: string }) => tool.name);
    expect(names).not.toContain('debo_get_memory');
    expect(names).not.toContain('debo_get_source');
    const unavailable = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: authHeaderWs100, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 'source', method: 'tools/call',
        params: { name: 'debo_get_source', arguments: { source_id: 'src_01ABC' } },
      }),
    }));
    const unavailableBody = await unavailable.json();
    expect(unavailableBody.error?.code).toBe(-32003);
    expect(JSON.stringify(unavailableBody)).not.toContain('mock-storage');
  });

  it('limits signed source previews to 15 minutes and uses the canonical tenant-scoped source key', async () => {
    let requestedTtl = 0;
    let requestedKey = '';
    const fakeStorage = {
      getSignedDownloadUrl: async (key: string, expiresInSeconds: number) => {
        requestedKey = key;
        requestedTtl = expiresInSeconds;
        return 'https://storage.example.invalid/signed-preview';
      },
    } as unknown as R2StorageService;
    const sourceServer = new DeboMcpServer({
      memoryService, storageService: fakeStorage,
      authResolver: async () => ({ workspaceId: 'wsp_test', userId: 'usr_test', role: 'member' }),
      sourceLookup: async (context, sourceId) => ({
        id: sourceId, workspaceId: context.workspaceId, status: 'ready', rawStorageKey: `workspaces/${context.workspaceId}/sources/${sourceId}/report.pdf`,
      }),
    });
    const sourceHandler = sourceServer.createHttpHandler();
    const listed = await sourceHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'tools', method: 'tools/list' }),
    }));
    const listBody = await listed.json();
    expect(listBody.result.tools.map((tool: { name: string }) => tool.name)).toContain('debo_get_source');
    const response = await sourceHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 'source-preview', method: 'tools/call',
        params: { name: 'debo_get_source', arguments: { source_id: 'src_01ABC' } },
      }),
    }));
    const body = await response.json();
    const result = JSON.parse(body.result.content[0].text) as { sourceId: string; expiresInSeconds: number };
    expect(requestedKey).toBe('workspaces/wsp_test/sources/src_01ABC/report.pdf');
    expect(requestedTtl).toBe(900);
    expect(result.sourceId).toBe('src_01ABC');
    expect(result).not.toHaveProperty('title');
    expect(result.expiresInSeconds).toBe(900);

    const callerFilename = await sourceHandler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'source-filename', method: 'tools/call',
        params: { name: 'debo_get_source', arguments: { source_id: 'src_01ABC', filename: 'attacker.pdf' } } }),
    }));
    expect((await callerFilename.json()).result.isError).toBe(true);
    expect(requestedKey).toBe('workspaces/wsp_test/sources/src_01ABC/report.pdf');
  });

  it('does not advertise source previews when storage exists but canonical lookup is missing', async () => {
    let signingAttempts = 0;
    const fakeStorage = { getSignedDownloadUrl: async () => { signingAttempts += 1; return 'https://storage.example.invalid/signed-preview'; } } as unknown as R2StorageService;
    const storageOnlyServer = new DeboMcpServer({
      memoryService, storageService: fakeStorage,
      authResolver: async () => ({ workspaceId: 'wsp_test', userId: 'usr_test', role: 'member' }),
    });
    const handler = storageOnlyServer.createHttpHandler();
    const list = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'source-list', method: 'tools/list' }),
    }));
    expect((await list.json()).result.tools.map((tool: { name: string }) => tool.name)).not.toContain('debo_get_source');
    const call = await handler(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'source-call', method: 'tools/call',
        params: { name: 'debo_get_source', arguments: { source_id: 'src_01ABC' } } }),
    }));
    expect((await call.json()).error?.code).toBe(-32003);
    expect(signingAttempts).toBe(0);
  });

  it('rejects cross-tenant source rows before signing', async () => {
    let signingAttempts = 0;
    const fakeStorage = { getSignedDownloadUrl: async () => { signingAttempts += 1; return 'https://storage.example.invalid/signed-preview'; } } as unknown as R2StorageService;
    const unsafeServer = new DeboMcpServer({
      memoryService, storageService: fakeStorage,
      authResolver: async () => ({ workspaceId: 'wsp_test', userId: 'usr_test', role: 'member' }),
      sourceLookup: async (_context, sourceId) => ({
        id: sourceId, workspaceId: 'wsp_other', status: 'ready', rawStorageKey: `workspaces/wsp_other/sources/${sourceId}/report.pdf`,
      }),
    });
    const response = await unsafeServer.createHttpHandler()(new Request('http://localhost:8080/mcp', {
      method: 'POST', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 'cross-tenant-source', method: 'tools/call',
        params: { name: 'debo_get_source', arguments: { source_id: 'src_01ABC' } } }),
    }));
    const body = await response.json();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toContain('Source not found or unavailable');
    expect(signingAttempts).toBe(0);
  });

});
