import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';
import { workspaces } from './workspaces';

/**
 * OAuth Clients table (Registered third-party applications for "Login with Debo")
 */
export const oauthClients = pgTable(
  'oauth_clients',
  {
    id: text('id').primaryKey(), // client_<entropy>
    secretHash: text('secret_hash'), // SHA-256 hash of debo_sec_...
    name: text('name').notNull(),
    description: text('description'),
    logoUrl: text('logo_url'),
    websiteUrl: text('website_url'),
    redirectUris: jsonb('redirect_uris').$type<string[]>().default([]).notNull(),
    allowedScopes: jsonb('allowed_scopes').$type<string[]>().default(['openid', 'profile', 'email']).notNull(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isPublic: boolean('is_public').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('oauth_clients_workspace_idx').on(table.workspaceId),
    index('oauth_clients_owner_idx').on(table.ownerUserId),
  ],
);

/**
 * OAuth Authorization Codes table (RFC 6749 single-use authorization codes with PKCE)
 */
export const oauthAuthorizationCodes = pgTable(
  'oauth_authorization_codes',
  {
    id: text('id').primaryKey(), // code_<entropy>
    code: text('code').notNull().unique(), // debo_oac_<entropy>
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    redirectUri: text('redirect_uri').notNull(),
    scope: text('scope').notNull(),
    codeChallenge: text('code_challenge'),
    codeChallengeMethod: text('code_challenge_method').default('S256'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('oauth_codes_code_idx').on(table.code),
    index('oauth_codes_client_idx').on(table.clientId),
  ],
);

/**
 * OAuth Consents table (User-granted permissions for OAuth apps)
 */
export const oauthConsents = pgTable(
  'oauth_consents',
  {
    id: text('id').primaryKey(), // cst_<entropy>
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    grantedScopes: jsonb('granted_scopes').$type<string[]>().default([]).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('oauth_consents_user_client_idx').on(table.userId, table.clientId),
    index('oauth_consents_workspace_idx').on(table.workspaceId),
  ],
);

/**
 * OAuth Tokens table (Issued bearer access tokens and refresh tokens)
 */
export const oauthTokens = pgTable(
  'oauth_tokens',
  {
    id: text('id').primaryKey(), // tok_<entropy>
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    accessToken: text('access_token').notNull().unique(), // debo_oat_<entropy>
    accessTokenHash: text('access_token_hash').notNull(),
    refreshToken: text('refresh_token').unique(), // debo_ort_<entropy>
    refreshTokenHash: text('refresh_token_hash'),
    scope: text('scope').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('oauth_tokens_access_hash_idx').on(table.accessTokenHash),
    index('oauth_tokens_refresh_hash_idx').on(table.refreshTokenHash),
    index('oauth_tokens_client_user_idx').on(table.clientId, table.userId),
    index('oauth_tokens_workspace_idx').on(table.workspaceId),
  ],
);
