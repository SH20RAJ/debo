import { isStrongAuthSecret } from '@debo/auth';

/**
 * Runtime configuration checks for the MCP server.
 * Authentication must fail closed rather than ship with a source-controlled key.
 */
export function requireMcpAuthSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  const secret = env.DEBO_MCP_AUTH_SECRET || env.DEBO_INTERNAL_AUTH_SECRET;
  if (!isStrongAuthSecret(secret)) {
    throw new Error(
      'MCP authentication is not configured: set DEBO_MCP_AUTH_SECRET or DEBO_INTERNAL_AUTH_SECRET to at least 32 UTF-8 bytes with no whitespace.',
    );
  }
  return secret;
}
