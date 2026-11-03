import { describe, expect, it } from 'bun:test';
import { createSignedToken, verifySignedToken } from '../src/tokens';
import { hmacSha256Hex } from '../src/hash';

const TEST_SECRET = 'test-token-expiry-secret-with-more-than-32-characters';

async function signPayload(payload: Record<string, unknown>, secret = TEST_SECRET): Promise<string> {
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = await hmacSha256Hex(secret, encodedPayload);
  return `debo_tok_${encodedPayload}.${signature}`;
}

describe('signed token expiration and claim validation', () => {
  it('adds a finite 15-minute expiry to newly issued tokens by default', async () => {
    const token = await createSignedToken(
      { workspaceId: 'wsp_expiry', userId: 'usr_expiry', role: 'member' },
      TEST_SECRET,
    );
    const verified = await verifySignedToken(token, TEST_SECRET);
    expect(verified?.workspaceId).toBe('wsp_expiry');
  });

  it('rejects expired signed envelopes', async () => {
    const now = Date.now();
    const token = await signPayload({
      workspaceId: 'wsp_expired',
      userId: 'usr_expired',
      role: 'member',
      iat: now - 60_000,
      exp: now - 1,
    });
    expect(await verifySignedToken(token, TEST_SECRET)).toBeNull();
  });

  it('rejects envelopes with an issue time beyond allowed clock skew', async () => {
    const now = Date.now();
    const token = await signPayload({
      workspaceId: 'wsp_future',
      userId: 'usr_future',
      role: 'member',
      iat: now + 120_000,
      exp: now + 180_000,
    });
    expect(await verifySignedToken(token, TEST_SECRET)).toBeNull();
  });

  it('rejects envelopes whose signed lifetime exceeds 15 minutes', async () => {
    const now = Date.now();
    const token = await signPayload({
      workspaceId: 'wsp_long',
      userId: 'usr_long',
      role: 'member',
      iat: now,
      exp: now + 16 * 60 * 1000,
    });
    expect(await verifySignedToken(token, TEST_SECRET)).toBeNull();
  });

  it('rejects malformed roles and extra claims', async () => {
    const now = Date.now();
    const invalidRole = await signPayload({
      workspaceId: 'wsp_role',
      userId: 'usr_role',
      role: 'superadmin',
      iat: now,
      exp: now + 60_000,
    });
    const extraClaim = await signPayload({
      workspaceId: 'wsp_extra',
      userId: 'usr_extra',
      role: 'member',
      iat: now,
      exp: now + 60_000,
      isAdmin: true,
    });
    expect(await verifySignedToken(invalidRole, TEST_SECRET)).toBeNull();
    expect(await verifySignedToken(extraClaim, TEST_SECRET)).toBeNull();
  });

  it('rejects whitespace-only HMAC secrets for issuance and verification', async () => {
    const whitespaceSecret = ' '.repeat(32);
    await expect(
      createSignedToken(
        { workspaceId: 'wsp_whitespace', userId: 'usr_whitespace', role: 'member' },
        whitespaceSecret,
      ),
    ).rejects.toThrow(/no whitespace/);

    const now = Date.now();
    const token = await signPayload(
      {
        workspaceId: 'wsp_whitespace',
        userId: 'usr_whitespace',
        role: 'member',
        iat: now,
        exp: now + 60_000,
      },
      whitespaceSecret,
    );
    expect(await verifySignedToken(token, whitespaceSecret)).toBeNull();
  });

  it('rejects weak signing secrets and invalid lifetimes at issuance', async () => {
    await expect(
      createSignedToken({ workspaceId: 'wsp_weak', userId: 'usr_weak', role: 'member' }, 'short'),
    ).rejects.toThrow(/32 UTF-8 bytes/);

    const now = Date.now();
    await expect(
      createSignedToken({
        workspaceId: 'wsp_long',
        userId: 'usr_long',
        role: 'member',
        iat: now,
        exp: now + 16 * 60 * 1000,
      }, TEST_SECRET),
    ).rejects.toThrow(/no longer than 15 minutes/);
  });
});
