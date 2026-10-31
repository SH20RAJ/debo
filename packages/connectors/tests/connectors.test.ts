import { describe, expect, it } from 'bun:test';
import { ForbiddenError, isValidPrefixedUlid, TenantMismatchError, UnauthorizedError } from '@debo/types';
import type { TenantContext } from '@debo/types';
import { ComposioConnector } from '../src/composio';
import { decryptCredential, encryptCredential } from '../src/crypto';
import { NangoConnector } from '../src/nango';
import { MAX_CONNECTOR_RESPONSE_BYTES } from '../src/http';
import type { ConnectorCategory } from '../src/types';
import { ConnectorRegistry } from '../src/registry';

function createTestComposioConnector(
  slug: string,
  displayName: string,
  category: ConnectorCategory,
): ComposioConnector {
  return new ComposioConnector(slug, displayName, category, {
    apiKey: 'test-composio-key',
    fetchFn: async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(JSON.stringify({
        executed: true,
        tool: body.action,
        connectionId: body.connectedAccountId,
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
}

describe('@debo/connectors subsystem', () => {
  const secretKey = 'a-very-secret-encryption-key-32b!'; // 32 bytes

  describe('AES-256-GCM Credential Vault', () => {
    it('encrypts and decrypts OAuth credentials and tokens correctly', () => {
      const token = 'gho_16C7e42F292c6912E7710c838347Ae178B4a';
      const encrypted = encryptCredential(token, secretKey);

      expect(encrypted.iv).toBeDefined();
      expect(encrypted.tag).toBeDefined();
      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.ciphertext).not.toBe(token);

      const decrypted = decryptCredential(encrypted, secretKey);
      expect(decrypted).toBe(token);
    });

    it('fails decryption if tag or ciphertext is tampered', () => {
      const token = 'ya29.a0AfH6SMD...google_token';
      const encrypted = encryptCredential(token, secretKey);

      // Tamper ciphertext
      const tampered = {
        ...encrypted,
        ciphertext: encrypted.ciphertext.slice(0, -2) + '00',
      };

      expect(() => decryptCredential(tampered, secretKey)).toThrow();
    });
  });

  describe('Composio Action Connectors & Risk Tier Enforcement', () => {
    const context: TenantContext = {
      workspaceId: 'ws_alpha',
      userId: 'usr_alice',
      role: 'member',
    };

    it('dispatches low-risk actions through the configured provider adapter', async () => {
      const github = createTestComposioConnector('github', 'GitHub', 'developer');
      const registry = new ConnectorRegistry();
      registry.registerActionConnector(github);

      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_123',
      });

      const result = await registry.executeAction({
        context,
        connectionId: conn.id,
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 1 },
      });

      expect(result.success).toBe(true);
      expect(result.data?.executed).toBe(true);
      expect(result.data?.tool).toBe('get_issue');
    });

    it('does not advertise non-read tools while approval consumption is unavailable', async () => {
      const github = new ComposioConnector('github', 'GitHub', 'developer');
      const tools = await github.listTools('con_test');

      expect(tools.map((tool) => tool.name)).toContain('get_issue');
      expect(tools.map((tool) => tool.name)).not.toContain('create_issue');
      expect(tools.map((tool) => tool.name)).not.toContain('delete_repo');
    });

    it('blocks and hides risk-tier-1 actions until approval consumption is wired', async () => {
      let dispatchCalls = 0;
      const connector = new ComposioConnector(
        'custom',
        'Custom',
        'developer',
        {
          apiKey: 'test-composio-key',
          fetchFn: async () => {
            dispatchCalls += 1;
            return new Response(JSON.stringify({ success: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          },
        },
        [{
          name: 'low_risk_write',
          description: 'A low-risk external mutation',
          riskTier: 1,
          inputSchema: { type: 'object' },
        }],
      );

      const tools = await connector.listTools('con_test');
      expect(tools.map((tool) => tool.name)).not.toContain('low_risk_write');
      await expect(connector.executeAction({
        context,
        connectionId: 'con_test',
        toolName: 'low_risk_write',
        parameters: {},
      })).rejects.toThrow(/server-owned approval consumption/);
      expect(dispatchCalls).toBe(0);
    });

    it('fails closed without Composio credentials instead of returning synthetic success', async () => {
      let fetchCalls = 0;
      const github = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: '',
        fetchFn: async () => {
          fetchCalls += 1;
          throw new Error('Fetch must not run without credentials');
        },
      });

      await expect(github.executeAction({
        context,
        connectionId: 'con_test',
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 1 },
      })).rejects.toThrow(/not configured/);
      expect(fetchCalls).toBe(0);
    });

    it('never treats an approvalId string as proof of approval or dispatches high-risk actions', async () => {
      let dispatchCalls = 0;
      const github = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'test-composio-key',
        fetchFn: async () => {
          dispatchCalls += 1;
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      });
      const registry = new ConnectorRegistry();
      registry.registerActionConnector(github);

      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_123',
      });

      await expect(registry.executeAction({
        context,
        connectionId: conn.id,
        toolName: 'create_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', title: 'Bug' },
      })).rejects.toThrow(/server-owned approval consumption/);

      await expect(registry.executeAction({
        context,
        connectionId: conn.id,
        toolName: 'create_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', title: 'Bug' },
        approvalId: 'app_forged_marker',
      })).rejects.toThrow(/idempotent executor are wired/);

      expect(dispatchCalls).toBe(0);
    });

    it('strictly isolates connections between workspaces', async () => {
      const github = new ComposioConnector('github', 'GitHub', 'developer');
      const registry = new ConnectorRegistry();
      registry.registerActionConnector(github);

      // Create connection in workspace ws_alpha
      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_123',
      });

      const adversaryContext: TenantContext = {
        workspaceId: 'ws_bravo_attacker',
        userId: 'usr_attacker',
        role: 'owner',
      };

      // Attacker trying to execute action with alpha's connection must be rejected
      await expect(
        registry.executeAction({
          context: adversaryContext,
          connectionId: conn.id,
          toolName: 'get_issue',
          parameters: { owner: 'org', repo: 'private', issue_number: 1 },
        }),
      ).rejects.toThrow(TenantMismatchError);
    });

    it('does not expose mutable canonical connection ownership or provider identity', () => {
      const registry = new ConnectorRegistry();
      const created = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_immutable',
        scopesGranted: ['repo:read'],
      });

      created.userId = 'usr_bob';
      created.workspaceId = 'ws_bravo';
      created.externalAccountId = 'acc_ext_attacker';
      created.scopesGranted.push('admin');

      const bobContext: TenantContext = { workspaceId: 'ws_alpha', userId: 'usr_bob', role: 'member' };
      expect(() => registry.getConnection(bobContext, created.id)).toThrow(UnauthorizedError);

      const snapshot = registry.getConnection(context, created.id);
      expect(snapshot.userId).toBe('usr_alice');
      expect(snapshot.workspaceId).toBe('ws_alpha');
      expect(snapshot.externalAccountId).toBe('acc_ext_github_immutable');
      expect(snapshot.scopesGranted).toEqual(['repo:read']);

      snapshot.userId = 'usr_bob';
      snapshot.externalAccountId = 'acc_ext_second_attacker';
      snapshot.scopesGranted.push('admin');
      const secondRead = registry.getConnection(context, created.id);
      expect(secondRead.userId).toBe('usr_alice');
      expect(secondRead.externalAccountId).toBe('acc_ext_github_immutable');
      expect(secondRead.scopesGranted).toEqual(['repo:read']);
    });

    it('requires a non-empty provider account identifier when creating a connection', () => {
      const registry = new ConnectorRegistry();
      expect(() => registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: '   ',
      })).toThrow(/externalAccountId/);
    });

    it('returns a detached snapshot when disconnecting a connection', () => {
      const registry = new ConnectorRegistry();
      const created = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_disconnect',
      });
      const disconnected = registry.disconnect(context, created.id);
      disconnected.status = 'CONNECTED';
      expect(registry.getConnection(context, created.id).status).toBe('REVOKED');
    });

    it('generates Crockford ULID con_ identifier for connections', () => {
      const registry = new ConnectorRegistry();
      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_123',
      });
      expect(conn.id.startsWith('con_')).toBe(true);
      expect(isValidPrefixedUlid(conn.id, 'con_')).toBe(true);
    });

    it('rejects connection creation without workspaceId or userId', () => {
      const registry = new ConnectorRegistry();
      expect(() => registry.createConnection({ workspaceId: '', userId: 'usr_1', role: 'member' }, {
        connectorSlug: 'github',
        externalAccountId: 'acc_1',
      })).toThrow(UnauthorizedError);

      expect(() => registry.createConnection({ workspaceId: 'ws_1', userId: '', role: 'member' }, {
        connectorSlug: 'github',
        externalAccountId: 'acc_1',
      })).toThrow(UnauthorizedError);
    });

    it('strictly isolates connections between users within the same workspace', async () => {
      const github = createTestComposioConnector('github', 'GitHub', 'developer');
      const registry = new ConnectorRegistry();
      registry.registerActionConnector(github);

      // Connection created by Alice in ws_alpha
      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'acc_ext_github_alice',
      });

      // Bob is in the same workspace ws_alpha
      const bobContext: TenantContext = {
        workspaceId: 'ws_alpha',
        userId: 'usr_bob',
        role: 'member',
      };

      // Bob cannot retrieve Alice's connection
      expect(() => registry.getConnection(bobContext, conn.id)).toThrow(UnauthorizedError);

      // Bob cannot execute an action on Alice's connection
      await expect(
        registry.executeAction({
          context: bobContext,
          connectionId: conn.id,
          toolName: 'get_issue',
          parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 1 },
        }),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('forwards externalAccountId to Composio rather than internal connectionId', async () => {
      let capturedBody: any = null;
      const mockFetch = async (_url: any, init?: any): Promise<Response> => {
        capturedBody = JSON.parse(init?.body as string);
        return new Response(
          JSON.stringify({
            data: { issue_id: 101, title: 'Bug report', state: 'open' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const connector = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'comp_test_key_123',
        fetchFn: mockFetch,
      });

      const registry = new ConnectorRegistry();
      registry.registerActionConnector(connector);

      const conn = registry.createConnection(context, {
        connectorSlug: 'github',
        externalAccountId: 'ext_acc_provider_999',
      });

      const res = await registry.executeAction({
        context,
        connectionId: conn.id,
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 101 },
      });

      expect(res.success).toBe(true);
      expect(capturedBody.action).toBe('get_issue');
      expect(capturedBody.connectedAccountId).toBe('ext_acc_provider_999');
    });

    it('fails closed when Composio has no canonical external account ID', async () => {
      let fetchCalls = 0;
      const connector = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'test-composio-key',
        fetchFn: async () => {
          fetchCalls += 1;
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      });

      await expect(connector.executeAction({
        context,
        connectionId: 'con_internal_only',
        toolName: 'get_issue',
        parameters: {},
      })).rejects.toThrow(/externalAccountId/);
      expect(fetchCalls).toBe(0);
    });

    it('dispatches real HTTP requests to Composio API when apiKey is provided', async () => {
      let capturedUrl = '';
      let capturedHeaders: any = {};
      let capturedBody: any = null;

      const mockFetch = async (url: any, init?: any): Promise<Response> => {
        capturedUrl = url.toString();
        capturedHeaders = init?.headers;
        capturedBody = JSON.parse(init?.body as string);

        return new Response(
          JSON.stringify({
            data: { issue_id: 101, title: 'Bug report', state: 'open' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const connector = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'comp_test_key_123',
        fetchFn: mockFetch,
      });

      const res = await connector.executeAction({
        context,
        connectionId: 'con_internal_gh_real',
        externalAccountId: 'ext_acc_provider_real',
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 101 },
      });

      expect(res.success).toBe(true);
      expect(capturedUrl).toContain('/actions/execute');
      expect(capturedHeaders['x-api-key']).toBe('comp_test_key_123');
      expect(capturedBody.action).toBe('get_issue');
      expect(capturedBody.connectedAccountId).toBe('ext_acc_provider_real');
      expect(res.data?.data?.issue_id).toBe(101);
    });

    it('rejects malformed Composio success bodies instead of returning success', async () => {
      const connector = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'test-composio-key',
        fetchFn: async () => new Response('{', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });

      await expect(connector.executeAction({
        context,
        connectionId: 'con_test',
        externalAccountId: 'ext_acc_provider_test',
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 1 },
      })).rejects.toThrow(/invalid JSON/);
    });

    it('does not convert a provider-level unsuccessful response into success', async () => {
      const connector = new ComposioConnector('github', 'GitHub', 'developer', {
        apiKey: 'test-composio-key',
        fetchFn: async () => new Response(JSON.stringify({
          successful: false,
          error: 'provider-private-detail',
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });

      const result = await connector.executeAction({
        context,
        connectionId: 'con_test',
        externalAccountId: 'ext_acc_provider_test',
        toolName: 'get_issue',
        parameters: { owner: 'SH20RAJ', repo: 'debo', issue_number: 1 },
      });

      expect(result.success).toBe(false);
      expect(result.errorMessage).not.toContain('provider-private-detail');
    });

    it('rejects execution on disconnected/revoked connections', async () => {
      const cal = new ComposioConnector('google-calendar', 'Google Calendar', 'productivity');
      const registry = new ConnectorRegistry();
      registry.registerActionConnector(cal);

      const conn = registry.createConnection(context, {
        connectorSlug: 'google-calendar',
        externalAccountId: 'acc_gcal_01',
      });

      // Disconnect
      registry.disconnect(context, conn.id);

      const res = await registry.executeAction({
        context,
        connectionId: conn.id,
        toolName: 'list_events',
        parameters: {},
      });

      expect(res.success).toBe(false);
      expect(res.errorMessage).toContain('REVOKED');
    });
  });

  describe('Nango Sync Connectors', () => {
    it('fails closed without Nango credentials instead of fabricating records', async () => {
      let fetchCalls = 0;
      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: '',
        fetchFn: async () => {
          fetchCalls += 1;
          throw new Error('Fetch must not run without credentials');
        },
      });
      const context: TenantContext = {
        workspaceId: 'ws_alpha',
        userId: 'usr_alice',
        role: 'member',
      };

      await expect(nango.sync(context, 'con_slack_123', 'messages'))
        .rejects.toThrow(/NANGO_SECRET_KEY/);
      expect(fetchCalls).toBe(0);
    });

    it('dispatches real HTTP requests to Nango API when secretKey is provided', async () => {
      let capturedUrl = '';
      let capturedHeaders: any = {};

      const mockFetch = async (url: any, init?: any): Promise<Response> => {
        capturedUrl = url.toString();
        capturedHeaders = init?.headers;

        return new Response(
          JSON.stringify({
            records: [
              { id: 'msg_1', text: 'Hello team', channel: 'general' },
              { id: 'msg_2', text: 'Sprint kickoff', channel: 'general' },
            ],
            next_cursor: 'cur_next_page',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: 'nango_sk_test_7788',
        fetchFn: mockFetch,
      });

      const context: TenantContext = {
        workspaceId: 'ws_prod',
        userId: 'usr_charlie',
        role: 'member',
      };

      const res = await nango.sync(context, 'con_slack_live', 'messages', 'cur_prev_page');

      expect(capturedUrl).toContain('/sync/records?model=messages&cursor=cur_prev_page');
      expect(capturedHeaders['Authorization']).toBe('Bearer nango_sk_test_7788');
      expect(capturedHeaders['Connection-Id']).toBe('con_slack_live');
      expect(capturedHeaders['Provider-Config-Key']).toBe('slack');
      expect(res.recordsFetched).toBe(2);
      expect(res.hasMore).toBe(true);
      expect(res.nextCursor).toBe('cur_next_page');
      expect(res.data[0]?.workspaceId).toBe('ws_prod');
    });


    it('rejects malformed Nango JSON rather than reporting an empty successful sync', async () => {
      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: 'test-nango-key',
        fetchFn: async () => new Response('{', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });
      const context: TenantContext = { workspaceId: 'ws_alpha', userId: 'usr_alice', role: 'member' };

      await expect(nango.sync(context, 'con_slack_123', 'messages'))
        .rejects.toThrow(/invalid JSON/);
    });

    it('rejects Nango records carrying a foreign workspace marker', async () => {
      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: 'test-nango-key',
        fetchFn: async () => new Response(JSON.stringify({
          records: [{ id: 'msg_foreign', workspaceId: 'ws_bravo' }],
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });
      const context: TenantContext = { workspaceId: 'ws_alpha', userId: 'usr_alice', role: 'member' };

      await expect(nango.sync(context, 'con_slack_123', 'messages'))
        .rejects.toThrow(/inconsistent workspace metadata/);
    });

    it('enforces the Nango response limit from declared and streamed bytes', async () => {
      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: 'test-nango-key',
        fetchFn: async () => new Response(new Uint8Array(MAX_CONNECTOR_RESPONSE_BYTES + 1), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': String(MAX_CONNECTOR_RESPONSE_BYTES + 1),
          },
        }),
      });
      const context: TenantContext = { workspaceId: 'ws_alpha', userId: 'usr_alice', role: 'member' };

      await expect(nango.sync(context, 'con_slack_123', 'messages'))
        .rejects.toThrow(/exceeded the 2 MiB limit/);
    });

    it('enforces the Nango streamed-byte limit when Content-Length is absent', async () => {
      const nango = new NangoConnector('slack', 'Slack', {
        secretKey: 'test-nango-key',
        fetchFn: async () => new Response(new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array(MAX_CONNECTOR_RESPONSE_BYTES + 1));
            controller.close();
          },
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });
      const context: TenantContext = { workspaceId: 'ws_alpha', userId: 'usr_alice', role: 'member' };

      await expect(nango.sync(context, 'con_slack_123', 'messages'))
        .rejects.toThrow(/exceeded the 2 MiB limit/);
    });

  });

  describe('Stagehand Browser Automation Fallback (Phase 13)', () => {
    const { StagehandBrowserManager, StagehandBrowserSession, validateSafeUrl } = require('../src/stagehand');

    const contextA: TenantContext = {
      workspaceId: 'ws_browser_a',
      userId: 'usr_alice',
      role: 'member',
    };

    it('blocks SSRF attempts to localhost, private IPs, and cloud metadata', () => {
      const maliciousUrls = [
        'http://localhost:8080/admin',
        'http://127.0.0.1/etc/passwd',
        'http://169.254.169.254/latest/meta-data/',
        'http://10.0.0.1/internal-dashboard',
        'http://192.168.1.1/router-settings',
        'file:///etc/hosts',
        'ftp://internal.backup/data',
      ];
      for (const url of maliciousUrls) expect(() => validateSafeUrl(url)).toThrow();
    });

    it('fails closed instead of fabricating navigation or extraction results', async () => {
      const manager = new StagehandBrowserManager();
      await expect(manager.createSession(contextA)).rejects.toMatchObject({
        code: 'DEGRADED_MODE', statusCode: 503,
      });
      const session = new StagehandBrowserSession(contextA);
      await expect(session.navigate('https://docs.debo.life/specs')).rejects.toMatchObject({
        code: 'DEGRADED_MODE', statusCode: 503,
      });
      expect(session.getCurrentUrl()).toBeNull();
      await expect(session.extract('Summarize platform architecture')).rejects.toMatchObject({
        code: 'DEGRADED_MODE', statusCode: 503,
      });
      await session.close();
      expect(session.isClosed).toBe(true);
    });

    it('never treats an approvalId string as authorization or reports a fake action success', async () => {
      const session = new StagehandBrowserSession(contextA);
      await expect(session.act('Click Submit Order', {
        approvalId: 'appr_browser_001',
      })).rejects.toMatchObject({ code: 'DEGRADED_MODE', statusCode: 503 });
      await session.close();
    });

    it('does not allocate or expose fake in-memory browser sessions', async () => {
      const manager = new StagehandBrowserManager({ maxConcurrentPerWorkspace: 2 });
      await expect(manager.createSession(contextA)).rejects.toMatchObject({
        code: 'DEGRADED_MODE', statusCode: 503,
      });
      expect(manager.getSession(contextA, 'brw_forged')).toBeNull();
      expect(await manager.closeSession(contextA, 'brw_forged')).toBe(false);
    });
  });
});
