import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { apiKey } from '@better-auth/api-key';
import { generateUlid } from '@debo/types';
import type { DeboDatabase } from '@debo/db';
import * as schema from '@debo/db';
import { workspaceMembers, workspaces } from '@debo/db';
import { isStrongAuthSecret } from './hash';

export interface DeboAuthConfig {
  secret?: string;
  baseURL?: string;
}

export function createDeboAuth(db: DeboDatabase, config: DeboAuthConfig = {}): any {
  const secret = config.secret ?? process.env.BETTER_AUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!isStrongAuthSecret(secret)) {
    throw new Error(
      'BETTER_AUTH_SECRET or AUTH_SECRET must contain at least 32 UTF-8 bytes and no whitespace.',
    );
  }
  const configuredBaseURL = config.baseURL ?? process.env.BETTER_AUTH_URL;
  let baseURL = configuredBaseURL || 'http://localhost:3002';

  if (process.env.NODE_ENV === 'production') {
    if (!configuredBaseURL) {
      throw new Error('BETTER_AUTH_URL must be configured in production.');
    }

    let parsedBaseURL: URL;
    try {
      parsedBaseURL = new URL(configuredBaseURL);
    } catch {
      throw new Error('BETTER_AUTH_URL must be a valid HTTPS URL in production.');
    }

    if (
      parsedBaseURL.protocol !== 'https:' ||
      parsedBaseURL.username ||
      parsedBaseURL.password ||
      parsedBaseURL.search ||
      parsedBaseURL.hash
    ) {
      throw new Error('BETTER_AUTH_URL must be a valid HTTPS URL without credentials, query, or hash in production.');
    }

    baseURL = parsedBaseURL.toString();
  }

  return betterAuth({
    secret,
    baseURL,
    trustedOrigins: [
      'https://web.debo.life',
      'https://auth.debo.life',
      'https://ai.campusloop.space',
      'http://localhost:3002',
      ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS
        ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
        : []),
    ],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.userSessions,
        account: schema.accounts,
        verification: schema.verifications,
        apikey: schema.apiKeys,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // 5 minutes cache
      },
      expiresIn: 30 * 24 * 60 * 60, // 30 days
      updateAge: 24 * 60 * 60, // 24 hours
    },
    plugins: [
      apiKey({
        rateLimit: {
          enabled: true,
          timeWindow: 60,
          maxRequests: 100,
        },
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          after: async user => {
            try {
              // Automatically provision personal workspace for every new user
              const workspaceId = generateUlid('wsp_');
              const memberId = generateUlid('wmb_');
              const now = new Date();

              await db.insert(workspaces).values({
                id: workspaceId,
                name: `${user.name || 'Personal'}'s Workspace`,
                slug: `personal-${user.id.substring(0, 8)}`,
                ownerId: user.id,
                plan: 'free',
                createdAt: now,
                updatedAt: now,
              });

              await db.insert(workspaceMembers).values({
                id: memberId,
                workspaceId,
                userId: user.id,
                role: 'owner',
                createdAt: now,
              });
            } catch (err) {
              console.error('[DeboAuth] Failed to auto-provision personal workspace for user:', err);
            }
          },
        },
      },
    },
  });
}
