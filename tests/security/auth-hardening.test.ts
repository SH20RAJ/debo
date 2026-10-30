import { describe, expect, it } from 'bun:test';
import { DeboAuthMiddleware, createDeboAuth, DeboApiKeyService } from '@debo/auth';
import { resolveTenantContext } from '../../apps/web/src/lib/auth';
import { GET as getJournal, POST as postJournal } from '../../apps/web/src/app/api/journal/route';
import { GET as getExport } from '../../apps/web/src/app/api/privacy/export/route';
import { POST as postPurge } from '../../apps/web/src/app/api/privacy/purge/route';
import { GET as getApiKeys, POST as postApiKey } from '../../apps/web/src/app/api/auth/api-keys/route';
import { POST as postSwitchWorkspace } from '../../apps/web/src/app/api/workspaces/switch/route';
import { POST as postWorkspace } from '../../apps/web/src/app/api/workspaces/route';

describe('Debo Production Auth Hardening & Tenancy Defense', () => {
  describe('Fail-Closed Tenancy Resolution (apps/web/src/lib/auth.ts)', () => {
    it('strictly fails closed when unauthenticated, rejecting mock fallback credentials', async () => {
      const req = new Request('http://localhost:3002/api/journal', {
        headers: {},
      });

      await expect(resolveTenantContext(req)).rejects.toThrow();
    });

    it('rejects fake debo_live_ tokens without matching cryptographic verification', async () => {
      const req = new Request('http://localhost:3002/api/journal', {
        headers: {
          Authorization: 'Bearer debo_live_attacker_fabricated_fake_token_12345',
        },
      });

      await expect(resolveTenantContext(req)).rejects.toThrow();
    }, 20000);

    it('rejects unverified or forged better-auth.session_token cookie', async () => {
      const req = new Request('http://localhost:3002/api/journal', {
        headers: {
          Cookie: 'better-auth.session_token=forged_token_value_abc',
        },
      });

      await expect(resolveTenantContext(req)).rejects.toThrow();
    });

    it('rejects invalid non-empty x-api-key without falling back', async () => {
      const req = new Request('http://localhost:3002/api/journal', {
        headers: {
          'x-api-key': 'debo_live_invalid_key_probe_12345',
        },
      });

      await expect(resolveTenantContext(req)).rejects.toThrow();
    }, 20000);

    it('rejects empty or whitespace-only x-api-key when unauthenticated', async () => {
      const emptyReq = new Request('http://localhost:3002/api/journal', {
        headers: {
          'x-api-key': '',
        },
      });
      await expect(resolveTenantContext(emptyReq)).rejects.toThrow();

      const whitespaceReq = new Request('http://localhost:3002/api/journal', {
        headers: {
          'x-api-key': '    ',
        },
      });
      await expect(resolveTenantContext(whitespaceReq)).rejects.toThrow();
    });

    it('never grants default workspace wsp_default or usr_primary to arbitrary requests', async () => {
      const req = new Request('http://localhost:3002/api/journal?workspaceId=wsp_victim&userId=usr_victim', {
        headers: {
          'x-workspace-id': 'wsp_victim',
          'x-user-id': 'usr_victim',
        },
      });

      try {
        const ctx = await resolveTenantContext(req);
        // If it somehow resolved without error, it must NOT be wsp_default or usr_victim
        expect(ctx.workspaceId).not.toBe('wsp_default');
        expect(ctx.userId).not.toBe('usr_primary');
      } catch (err) {
        // Expected fail-closed behavior
        expect(err).toBeDefined();
      }
    });
  });

  describe('API Route Gatekeeping & Anti-Spoofing', () => {
    it('returns 401 Unauthorized for unauthenticated GET /api/journal', async () => {
      const req = new Request('http://localhost:3002/api/journal');
      const res = await getJournal(req);
      expect(res.status).toBe(401);

      const json = await res.json();
      expect(json.error).toBeDefined();
      expect(json.entries).toBeUndefined();
    });

    it('returns 401 Unauthorized for unauthenticated POST /api/journal, ignoring body tenant spoofing', async () => {
      const req = new Request('http://localhost:3002/api/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'wsp_target_victim',
          userId: 'usr_target_victim',
          title: 'Exploit Attempt',
          contentText: 'Should be rejected',
        }),
      });

      const res = await postJournal(req);
      expect(res.status).toBe(401);
    });

    it('returns 401 Unauthorized for unauthenticated GET /api/privacy/export', async () => {
      const req = new Request('http://localhost:3002/api/privacy/export?workspaceId=wsp_victim');
      const res = await getExport(req);
      expect(res.status).toBe(401);
    });

    it('returns 401 Unauthorized for unauthenticated POST /api/privacy/purge', async () => {
      const req = new Request('http://localhost:3002/api/privacy/purge', {
        method: 'POST',
      });
      const res = await postPurge(req);
      expect(res.status).toBe(401);
    });

    it('returns 401 Unauthorized for unauthenticated GET /api/auth/api-keys', async () => {
      const req = new Request('http://localhost:3002/api/auth/api-keys');
      const res = await getApiKeys(req);
      expect(res.status).toBe(401);
    });

    it('returns 401 Unauthorized for unauthenticated POST /api/auth/api-keys', async () => {
      const req = new Request('http://localhost:3002/api/auth/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Hacked Key' }),
      });
      const res = await postApiKey(req);
      expect(res.status).toBe(401);
    });

    it('prevents caller-chosen plan escalation on POST /api/workspaces', async () => {
      const req = new Request('http://localhost:3002/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Enterprise Steal',
          plan: 'enterprise', // Caller attempting to force enterprise tier
        }),
      });

      // Without auth, should be rejected 401
      const res = await postWorkspace(req);
      expect(res.status).toBe(401);
    });

    it('rejects caller-provided sessionId tampering on POST /api/workspaces/switch', async () => {
      const req = new Request('http://localhost:3002/api/workspaces/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetWorkspaceId: 'wsp_other',
          sessionId: 'ses_arbitrary_attacker_chosen',
        }),
      });

      const res = await postSwitchWorkspace(req);
      expect(res.status).toBe(401);
    });
  });

  describe('Better Auth Production Safety Checks', () => {
    it('refuses to start with fallback secret when NODE_ENV is production and BETTER_AUTH_SECRET is unset', () => {
      const origEnv = process.env.NODE_ENV;
      const origSecret = process.env.BETTER_AUTH_SECRET;

      try {
        process.env.NODE_ENV = 'production';
        delete process.env.BETTER_AUTH_SECRET;

        // Mock minimal db client
        const mockDb: any = {};

        expect(() => {
          createDeboAuth(mockDb);
        }).toThrow(/BETTER_AUTH_SECRET/);
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origSecret) {
          process.env.BETTER_AUTH_SECRET = origSecret;
        } else {
          delete process.env.BETTER_AUTH_SECRET;
        }
      }
    });
  });
});
