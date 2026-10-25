import type { OAuthDiscoveryMetadata } from './types';
import { SUPPORTED_SCOPES } from './types';
import type { OAuthPublicSigningJwk } from './crypto';

export const DEFAULT_OAUTH_ISSUER = 'https://auth.debo.life';

export function getOAuthIssuer(configuredIssuer = process.env.OAUTH_ISSUER_URL): string | null {
  const candidate = configuredIssuer || DEFAULT_OAUTH_ISSUER;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseOAuthPublicJwk(raw = process.env.OAUTH_SIGNING_PUBLIC_JWK): OAuthPublicSigningJwk | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth', 'k'].some(field => field in value)) return null;
    if (
      value.kty !== 'RSA' ||
      typeof value.kid !== 'string' ||
      !/^[A-Za-z0-9._-]{1,64}$/.test(value.kid) ||
      typeof value.n !== 'string' ||
      value.n.length < 300 ||
      !/^[A-Za-z0-9_-]+$/.test(value.n) ||
      typeof value.e !== 'string' ||
      !/^[A-Za-z0-9_-]+$/.test(value.e) ||
      (value.alg !== undefined && value.alg !== 'RS256') ||
      (value.use !== undefined && value.use !== 'sig')
    ) return null;
    return { kty: 'RSA', use: 'sig', kid: value.kid, alg: 'RS256', n: value.n, e: value.e };
  } catch {
    return null;
  }
}

/** Generates RFC 8414 OAuth 2.0 Authorization Server and OpenID Connect Discovery Metadata. */
export function getOAuthDiscoveryMetadata(origin: string): OAuthDiscoveryMetadata {
  const parsed = new URL(origin);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('OAuth issuer must be a canonical HTTPS origin');
  }
  const normalizedOrigin = parsed.origin;
  return {
    issuer: normalizedOrigin,
    authorization_endpoint: normalizedOrigin + '/api/auth/oauth2/authorize',
    token_endpoint: normalizedOrigin + '/api/auth/oauth2/token',
    userinfo_endpoint: normalizedOrigin + '/api/auth/oauth2/userinfo',
    revocation_endpoint: normalizedOrigin + '/api/auth/oauth2/revoke',
    jwks_uri: normalizedOrigin + '/api/auth/oauth2/jwks',
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: SUPPORTED_SCOPES,
    token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic', 'none'],
    claims_supported: ['sub', 'iss', 'aud', 'exp', 'iat', 'auth_time', 'email', 'email_verified', 'name', 'picture', 'workspace_id', 'nonce'],
    code_challenge_methods_supported: ['S256'],
  };
}

/** Publishes only the configured public RSA verification key; private material is never returned. */
export function getJwksMetadata(publicJwk: OAuthPublicSigningJwk | null = parseOAuthPublicJwk()): { keys: OAuthPublicSigningJwk[] } {
  return { keys: publicJwk ? [{ ...publicJwk }] : [] };
}
