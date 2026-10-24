import { describe, expect, it } from 'bun:test';
import { requireMcpAuthSecret } from '../src/config';

describe('MCP runtime configuration', () => {
  it('fails closed if no auth secret is configured', () => {
    expect(() => requireMcpAuthSecret({})).toThrow(/authentication is not configured/);
  });

  it('rejects weak secrets', () => {
    expect(() => requireMcpAuthSecret({ DEBO_MCP_AUTH_SECRET: 'too-short' })).toThrow(
      /at least 32 characters/,
    );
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
