import { describe, expect, it } from 'bun:test';
import { resolveVerifiedBrowserSessionIdentity } from '../src/lib/auth';

function browserRequest(headers: Record<string, string> = {}) {
  return new Request('https://web.debo.life/api/workspaces', {
    headers: {
      cookie: 'better-auth.session_token=session-value',
      ...headers,
    },
  });
}

describe('verified workspace-discovery browser identity', () => {
  it('uses Better Auth getSession with cookie-cache bypass and returns only its joined identity', async () => {
    let received: { headers: Headers; query: { disableCookieCache: boolean } } | undefined;
    const auth = {
      api: {
        getSession: async (input: { headers: Headers; query: { disableCookieCache: boolean } }) => {
          received = input;
          return {
            session: { id: 'ses_verified', userId: 'usr_verified' },
            user: { id: 'usr_verified' },
          };
        },
      },
    };

    await expect(
      resolveVerifiedBrowserSessionIdentity(browserRequest(), auth as never),
    ).resolves.toEqual({ sessionId: 'ses_verified', userId: 'usr_verified' });

    expect(received?.headers.get('cookie')).toBe('better-auth.session_token=session-value');
    expect(received?.query.disableCookieCache).toBe(true);
  });

  it('rejects absent cookies and API-key/OAuth credentials even when a cookie is also present', async () => {
    let calls = 0;
    const auth = {
      api: {
        getSession: async () => {
          calls += 1;
          return {
            session: { id: 'ses_verified', userId: 'usr_verified' },
            user: { id: 'usr_verified' },
          };
        },
      },
    };

    await expect(
      resolveVerifiedBrowserSessionIdentity(
        new Request('https://web.debo.life/api/workspaces'),
        auth as never,
      ),
    ).rejects.toMatchObject({ statusCode: 401 });

    for (const headers of [
      { 'x-api-key': 'debo_live_machine' },
      { authorization: 'Bearer debo_live_machine' },
      { authorization: 'bearer debo_live_machine' },
      { authorization: 'Bearer debo_oat_machine' },
      { authorization: 'bearer debo_oat_machine' },
    ]) {
      await expect(
        resolveVerifiedBrowserSessionIdentity(browserRequest(headers), auth as never),
      ).rejects.toMatchObject({ statusCode: 401 });
    }
    expect(calls).toBe(0);
  });

  it('rejects invalid, expired, or mismatched Better Auth session results', async () => {
    const invalidAuth = { api: { getSession: async () => null } };
    await expect(
      resolveVerifiedBrowserSessionIdentity(browserRequest(), invalidAuth as never),
    ).rejects.toMatchObject({ statusCode: 401 });

    const mismatchedAuth = {
      api: {
        getSession: async () => ({
          session: { id: 'ses_other', userId: 'usr_other' },
          user: { id: 'usr_verified' },
        }),
      },
    };
    await expect(
      resolveVerifiedBrowserSessionIdentity(browserRequest(), mismatchedAuth as never),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('fails closed when Better Auth is unavailable', async () => {
    await expect(
      resolveVerifiedBrowserSessionIdentity(browserRequest(), null),
    ).rejects.toMatchObject({ statusCode: 503 });
  });
});
