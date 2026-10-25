import type { OAuthDiscoveryMetadata } from './types';
import { SUPPORTED_SCOPES } from './types';

/**
 * Generates RFC 8414 OAuth 2.0 Authorization Server and OpenID Connect Discovery Metadata
 */
export function getOAuthDiscoveryMetadata(origin: string): OAuthDiscoveryMetadata {
  const normalizedOrigin = origin.replace(/\/+$/, '');

  return {
    issuer: normalizedOrigin,
    authorization_endpoint: `${normalizedOrigin}/api/auth/oauth2/authorize`,
    token_endpoint: `${normalizedOrigin}/api/auth/oauth2/token`,
    userinfo_endpoint: `${normalizedOrigin}/api/auth/oauth2/userinfo`,
    revocation_endpoint: `${normalizedOrigin}/api/auth/oauth2/revoke`,
    jwks_uri: `${normalizedOrigin}/api/auth/oauth2/jwks`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['HS256'],
    scopes_supported: SUPPORTED_SCOPES,
    token_endpoint_auth_methods_supported: [
      'client_secret_post',
      'client_secret_basic',
      'none',
    ],
    claims_supported: [
      'sub',
      'iss',
      'aud',
      'exp',
      'iat',
      'auth_time',
      'email',
      'email_verified',
      'name',
      'picture',
      'workspace_id',
    ],
    code_challenge_methods_supported: ['S256'],
  };
}

/**
 * Standard JWKS response metadata
 */
export function getJwksMetadata(keyId = 'debo-auth-key-1'): {
  keys: Array<{
    kty: string;
    use: string;
    kid: string;
    alg: string;
  }>;
} {
  return {
    keys: [
      {
        kty: 'oct',
        use: 'sig',
        kid: keyId,
        alg: 'HS256',
      },
    ],
  };
}
