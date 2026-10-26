import { describe, expect, it } from 'bun:test';
import { hasBrowserSessionCredential } from '../src/lib/auth';

describe('interactive browser session credential boundary', () => {
  it('accepts an interactive session cookie', () => {
    expect(hasBrowserSessionCredential(new Request('https://web.debo.life/oauth/authorize', {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }))).toBe(true);
  });

  it('accepts the secure-prefixed session cookie variant', () => {
    expect(hasBrowserSessionCredential(new Request('https://web.debo.life/oauth/authorize', {
      headers: { cookie: '__Secure-better-auth.session_token=session-value' },
    }))).toBe(true);
  });

  it('rejects missing sessions and machine credentials', () => {
    expect(hasBrowserSessionCredential(new Request('https://web.debo.life/oauth/authorize'))).toBe(false);
    expect(hasBrowserSessionCredential(new Request('https://web.debo.life/oauth/authorize', {
      headers: { Authorization: 'Bearer debo_live_example' },
    }))).toBe(false);
    expect(hasBrowserSessionCredential(new Request('https://web.debo.life/oauth/authorize', {
      headers: {
        cookie: 'better-auth.session_token=session-value',
        Authorization: 'Bearer debo_live_example',
      },
    }))).toBe(false);
  });
});
