import { createDbClient, createMcpAuthResolver } from '@debo/auth';
import { and, eq, sources } from '@debo/db';
import { DeboMcpServer } from '@debo/mcp';
import { createDefaultMemoryService } from '@debo/memory';
import { R2StorageService } from '@debo/storage';
import { requireMcpAuthSecret } from './config';

const port = Number(process.env.MCP_PORT || process.env.PORT || 8082);
const memoryService = createDefaultMemoryService();
const authSecret = requireMcpAuthSecret();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('MCP authentication requires DATABASE_URL to verify current workspace membership.');
}
const db = createDbClient(databaseUrl);

function createOptionalStorageService(env: Record<string, string | undefined>): R2StorageService | undefined {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId && !accessKeyId && !secretAccessKey) return undefined;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('MCP R2 storage is misconfigured: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY must be set together.');
  }
  return new R2StorageService({
    accountId, accessKeyId, secretAccessKey,
    bucketName: env.R2_BUCKET_NAME?.trim() || 'debo-sources',
  });
}
const storageService = createOptionalStorageService(process.env);

const server = new DeboMcpServer({
  memoryService,
  storageService,
  authResolver: createMcpAuthResolver({ secret: authSecret, db }),
  sourceLookup: async (context, sourceId) => {
    const rows = await db.select({
      id: sources.id,
      workspaceId: sources.workspaceId,
      rawStorageKey: sources.rawStorageKey,
      status: sources.status,
    }).from(sources).where(and(
      eq(sources.id, sourceId),
      eq(sources.workspaceId, context.workspaceId),
      eq(sources.status, 'ready'),
    )).limit(1);
    return rows[0] ?? null;
  },
});

const httpHandler = server.createHttpHandler();

const app = Bun.serve({
  port,
  fetch: httpHandler,
});

console.log(`[debo-mcp] Custom MCP JSON-RPC adapter listening on http://localhost:${app.port} (official MCP SDK v2 integration pending)`);

export default app;
