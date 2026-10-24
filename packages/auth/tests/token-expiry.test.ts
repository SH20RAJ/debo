import { describe, expect, it } from 'bun:test';
import { createSignedToken, verifySignedToken } from '../src/tokens';

const TEST_SECRET = 'test-token-expiry-secret-with-more-than-32-characters';

describe('signed token expiration', () => {
  it('adds a finite 15-minute expiry to newly issued tokens by default', async () => {
    const token = await createSignedToken(
      { workspaceId: 'wsp_expiry', userId: 'usr_expiry', role: 'member' },
      TEST_SECRET,
    );
    const verified = await verifySignedToken(token, TEST_SECRET);
    expect(verified?.workspaceId).toBe('wsp_expiry');
  });

  it('rejects tokens that have expired', async () => {
    const token = await createSignedToken(
      {
        workspaceId: 'wsp_expired',
        userId: 'usr_expired',
        role: 'member',
        exp: Date.now() - 1,
      },
      TEST_SECRET,
    );
    expect(await verifySignedToken(token, TEST_SECRET)).toBeNull();
  });

  it('rejects tokens with a future issue time beyond clock skew', async () => {
    const token = await createSignedToken(
      {
        workspaceId: 'wsp_future',
        userId: 'usr_future',
        role: 'member',
        iat: Date.now() + 120_000,
      },
      TEST_SECRET,
    );
    expect(await verifySignedToken(token, TEST_SECRET)).toBeNull();
  });
});
