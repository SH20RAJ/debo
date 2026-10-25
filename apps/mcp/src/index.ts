import { createMcpAuthResolver } from '@debo/auth';
import { createDbClient } from '@debo/db';
import { DeboMcpServer } from '@debo/mcp';
import { createDefaultMemoryService } from '@debo/memory';
import { requireMcpAuthSecret } from './config';

const port = Number(process.env.PORT || process.env.MCP_PORT || 8080);
const memoryService = createDefaultMemoryService();
const authSecret = requireMcpAuthSecret();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('MCP authentication requires DATABASE_URL to verify current workspace membership.');
}
const db = createDbClient(databaseUrl);

const server = new DeboMcpServer({
  memoryService,
  authResolver: createMcpAuthResolver({ secret: authSecret, db }),
});

const httpHandler = server.createHttpHandler();

const app = Bun.serve({
  port,
  fetch: httpHandler,
});

console.log(`[debo-mcp] Official MCP Server listening on http://localhost:${app.port}`);

export default app;
