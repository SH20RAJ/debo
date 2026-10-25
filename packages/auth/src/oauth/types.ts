/**
 * OAuth 2.0 & OpenID Connect Types for Debo Identity Provider
 */

export type OAuthScope =
  | 'openid'
  | 'profile'
  | 'email'
  | 'offline_access'
  | 'memory:read'
  | 'memory:write';

export const SUPPORTED_SCOPES: OAuthScope[] = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'memory:read',
  'memory:write',
];

export type OAuthErrorCode =
  | 'invalid_request'
  | 'unauthorized_client'
  | 'access_denied'
  | 'unsupported_response_type'
  | 'invalid_scope'
  | 'server_error'
  | 'temporarily_unavailable'
  | 'invalid_grant'
  | 'invalid_client';

export interface AuthorizeRequest {
  clientId: string;
  redirectUri: string;
  responseType: string;
  scope: string;
  state?: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  nonce?: string;
}

export interface TokenRequest {
  grantType: string;
  code?: string;
  redirectUri?: string;
  clientId?: string;
  clientSecret?: string;
  codeVerifier?: string;
  refreshToken?: string;
  scope?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token?: string;
  scope: string;
  id_token?: string;
}

export interface IdTokenPayload {
  iss: string;
  sub: string;
  aud: string;
  exp: number;
  iat: number;
  auth_time?: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  workspace_id: string;
}

export interface UserInfoResponse {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  workspace_id: string;
  updated_at?: number;
}

export interface OAuthClientRegistration {
  workspaceId: string;
  ownerUserId: string;
  name: string;
  description?: string;
  logoUrl?: string;
  websiteUrl?: string;
  redirectUris: string[];
  allowedScopes?: string[];
  isPublic?: boolean;
}

export interface OAuthDiscoveryMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  revocation_endpoint: string;
  jwks_uri: string;
  response_types_supported: string[];
  subject_types_supported: string[];
  id_token_signing_alg_values_supported: string[];
  scopes_supported: string[];
  token_endpoint_auth_methods_supported: string[];
  claims_supported: string[];
  code_challenge_methods_supported: string[];
}
