import { apiKeyScopeAllows, createMcpAuthResolver, normalizeStoredApiKeyScopes } from '@debo/auth';
import type { McpAuthContext } from '@debo/auth';
import { MemoryService } from '@debo/memory';
import { R2StorageService } from '@debo/storage';
import { JSON_RPC_ERRORS, JsonRpcRequest, JsonRpcResponse, MCP_PROTOCOL_VERSION } from './protocol';
import { MemoryRateLimiter } from './ratelimit';
import { DEBO_MCP_TOOLS, getRequiredMcpToolScope, ToolDispatcher } from './tools';
import { DEBO_MCP_RESOURCES, DEBO_MCP_RESOURCE_TEMPLATES, resolveFrameResource } from './frames';

export interface McpServerOptions {
  memoryService: MemoryService;
  storageService?: R2StorageService;
  rateLimiter?: MemoryRateLimiter;
  authResolver?: (authHeader: string | null) => Promise<McpAuthContext | null>;
  secret?: string;
}

export class DeboMcpServer {
  public readonly toolDispatcher: ToolDispatcher;
  public readonly rateLimiter: MemoryRateLimiter;
  private readonly authResolver?: (authHeader: string | null) => Promise<McpAuthContext | null>;

  constructor(options: McpServerOptions) {
    this.toolDispatcher = new ToolDispatcher(options.memoryService, options.storageService);
    this.rateLimiter = options.rateLimiter ?? new MemoryRateLimiter();

    if (options.authResolver) {
      this.authResolver = options.authResolver;
    } else {
      const secret =
        options.secret ||
        process.env.DEBO_MCP_AUTH_SECRET ||
        process.env.DEBO_INTERNAL_AUTH_SECRET;
      if (secret) {
        this.authResolver = createMcpAuthResolver({ secret });
      }
    }
  }

  async handleMessage(message: JsonRpcRequest, context: McpAuthContext): Promise<JsonRpcResponse> {
    const { id, method, params } = message;

    switch (method) {
      case 'initialize': {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            serverInfo: {
              name: 'debo-mcp',
              version: '0.1.0',
            },
            capabilities: {
              tools: {},
              resources: {},
              prompts: {},
            },
          },
        };
      }

      case 'notifications/initialized': {
        // Notification returns no response
        return { jsonrpc: '2.0', id, result: {} };
      }

      case 'ping': {
        return { jsonrpc: '2.0', id, result: {} };
      }

      case 'tools/list': {
        const tools = DEBO_MCP_TOOLS.filter((tool) => {
          const requiredScope = getRequiredMcpToolScope(tool.name);
          if (!requiredScope) return false;
          return (
            context.apiKeyScopes === undefined ||
            apiKeyScopeAllows(context.apiKeyScopes, requiredScope)
          );
        });
        return {
          jsonrpc: '2.0',
          id,
          result: { tools },
        };
      }

      case 'tools/call': {
        const toolName = String(params?.name || '');
        const requiredScope = getRequiredMcpToolScope(toolName);
        if (!requiredScope) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: JSON_RPC_ERRORS.FORBIDDEN,
              message: 'This tool is unavailable until its capability and approval policy is implemented.',
            },
          };
        }
        if (
          context.apiKeyScopes !== undefined &&
          !apiKeyScopeAllows(context.apiKeyScopes, requiredScope)
        ) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: JSON_RPC_ERRORS.FORBIDDEN,
              message: 'API key is missing the required tool scope.',
            },
          };
        }

        const args = (params?.arguments as Record<string, unknown>) || {};
        const callResult = await this.toolDispatcher.dispatch(context, toolName, args);
        return {
          jsonrpc: '2.0',
          id,
          result: callResult,
        };
      }

      case 'resources/list': {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            resources: DEBO_MCP_RESOURCES,
          },
        };
      }

      case 'resources/templates/list': {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            resourceTemplates: DEBO_MCP_RESOURCE_TEMPLATES,
          },
        };
      }

      case 'resources/read': {
        const uri = String(params?.uri || '');
        const resolved = resolveFrameResource(uri);

        if (!resolved) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: JSON_RPC_ERRORS.INVALID_PARAMS,
              message: `Resource not found: ${uri}`,
            },
          };
        }

        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri: resolved.uri,
                mimeType: resolved.mimeType,
                text: resolved.text,
              },
            ],
          },
        };
      }

      default: {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: JSON_RPC_ERRORS.METHOD_NOT_FOUND,
            message: `Method not found: ${method}`,
          },
        };
      }
    }
  }

  createHttpHandler(): (req: Request) => Promise<Response> {
    return async (req: Request): Promise<Response> => {
      const url = new URL(req.url);

      if (req.method === 'GET' && url.pathname === '/health') {
        return new Response(
          JSON.stringify({
            status: 'healthy',
            service: 'debo-mcp',
            protocolVersion: MCP_PROTOCOL_VERSION,
            timestamp: new Date().toISOString(),
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      if (url.pathname === '/mcp') {
        if (req.method === 'GET') {
          return new Response(
            JSON.stringify({
              protocolVersion: MCP_PROTOCOL_VERSION,
              server: 'debo-mcp',
              transport: 'streamable-http',
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }

        if (req.method === 'POST') {
          // Authentication resolution
          const authHeader = req.headers.get('Authorization');
          let context: McpAuthContext | null = null;

          if (this.authResolver) {
            context = await this.authResolver(authHeader);
          }

          // STRICT SECURITY INVARIANT (AGENTS.md Section 5 & 8):
          // Never accept an unsigned or structurally forgeable bearer token as proof of identity.
          // Caller-chosen identity fields (e.g. key_<workspaceId>_<userId>) without cryptographic verification are strictly rejected.
          if (!context) {
            return new Response(
              JSON.stringify({
                jsonrpc: '2.0',
                id: null,
                error: {
                  code: JSON_RPC_ERRORS.UNAUTHORIZED,
                  message: 'Missing, invalid, or unverified Bearer authentication token. Forgeable or unsigned tokens are strictly rejected.',
                },
              }),
              {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
              },
            );
          }

          // A custom auth resolver must not silently turn a first-party API key
          // into an unscoped MCP identity.
          const rawBearer = authHeader?.trim().replace(/^Bearer\s+/i, '');
          if (rawBearer?.startsWith('debo_live_')) {
            const scopes = normalizeStoredApiKeyScopes(context.apiKeyScopes);
            if (scopes === null) {
              return new Response(
                JSON.stringify({
                  jsonrpc: '2.0',
                  id: null,
                  error: {
                    code: JSON_RPC_ERRORS.FORBIDDEN,
                    message: 'First-party API keys require a valid scoped MCP auth context.',
                  },
                }),
                {
                  status: 403,
                  headers: {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store',
                    'X-Content-Type-Options': 'nosniff',
                  },
                },
              );
            }
            context = { ...context, apiKeyScopes: scopes };
          }

          // Rate limiting check
          const rateKey = `${context.workspaceId}:${context.userId}`;
          const rateCheck = this.rateLimiter.check(rateKey);
          if (!rateCheck.allowed) {
            return new Response(
              JSON.stringify({
                jsonrpc: '2.0',
                id: null,
                error: {
                  code: JSON_RPC_ERRORS.RATE_LIMITED,
                  message: 'Rate limit exceeded (60 requests/minute). Please back off.',
                },
              }),
              {
                status: 429,
                headers: {
                  'Content-Type': 'application/json',
                  'Retry-After': Math.ceil(rateCheck.resetMs / 1000).toString(),
                },
              },
            );
          }

          try {
            const body = (await req.json()) as JsonRpcRequest;
            const response = await this.handleMessage(body, context);
            return new Response(JSON.stringify(response), {
              status: 200,
              headers: {
                'Content-Type': 'application/json',
                'X-Debo-Workspace': context.workspaceId,
              },
            });
          } catch (err: unknown) {
            return new Response(
              JSON.stringify({
                jsonrpc: '2.0',
                id: null,
                error: {
                  code: JSON_RPC_ERRORS.PARSE_ERROR,
                  message: err instanceof Error ? err.message : 'Malformed JSON-RPC payload',
                },
              }),
              {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
              },
            );
          }
        }
      }

      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    };
  }
}
