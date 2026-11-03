import { describe, expect, it } from 'bun:test';
import { requireMcpAuthSecret } from '../src/config';

describe('MCP runtime configuration', () => {
  it('fails closed if no auth secret is configured', () => {
    expect(() => requireMcpAuthSecret({})).toThrow(/authentication is not configured/);
  });

  it('rejects weak secrets', () => {
    expect(() => requireMcpAuthSecret({ DEBO_MCP_AUTH_SECRET: 'too-short' })).toThrow(
      /at least 32 UTF-8 bytes with no whitespace/,
    );
  });

  it('rejects whitespace-only and embedded-whitespace secrets without falling back', () => {
    const sharedSecret = 'shared-internal-secret-that-is-at-least-32-chars';
    expect(() =>
      requireMcpAuthSecret({ DEBO_MCP_AUTH_SECRET: ' '.repeat(32) }),
    ).toThrow(/no whitespace/);
    expect(() =>
      requireMcpAuthSecret({
        DEBO_MCP_AUTH_SECRET: 'x'.repeat(16) + ' ' + 'y'.repeat(16),
      }),
    ).toThrow(/no whitespace/);
    expect(() => requireMcpAuthSecret({
      DEBO_MCP_AUTH_SECRET: ' '.repeat(32),
      DEBO_INTERNAL_AUTH_SECRET: sharedSecret,
    })).toThrow(/no whitespace/);
    expect(() => requireMcpAuthSecret({
      DEBO_MCP_AUTH_SECRET: '',
      DEBO_INTERNAL_AUTH_SECRET: sharedSecret,
    })).toThrow(/32 UTF-8 bytes/);
  });

  it('prefers the dedicated MCP secret', () => {
    expect(
      requireMcpAuthSecret({
        DEBO_MCP_AUTH_SECRET: 'dedicated-mcp-secret-that-is-at-least-32-characters',
        DEBO_INTERNAL_AUTH_SECRET: 'shared-internal-secret-that-is-at-least-32-chars',
      }),
    ).toBe('dedicated-mcp-secret-that-is-at-least-32-characters');
  });

  it('supports the shared internal secret when explicitly configured', () => {
    expect(
      requireMcpAuthSecret({
        DEBO_INTERNAL_AUTH_SECRET: 'shared-internal-secret-that-is-at-least-32-chars',
      }),
    ).toBe('shared-internal-secret-that-is-at-least-32-chars');
  });
});
