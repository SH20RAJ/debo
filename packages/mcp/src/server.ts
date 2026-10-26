import { apiKeyScopeAllows, createMcpAuthResolver, normalizeStoredApiKeyScopes } from '@debo/auth';
import type { McpAuthContext } from '@debo/auth';
import { MemoryService } from '@debo/memory';
import { R2StorageService } from '@debo/storage';
import { JSON_RPC_ERRORS, JsonRpcRequest, JsonRpcResponse, MCP_PROTOCOL_VERSION } from './protocol';
import { MemoryRateLimiter } from './ratelimit';
import { DEBO_MCP_TOOLS, getRequiredMcpToolScope, ToolDispatcher } from './tools';
import type { CanonicalSourceLookup } from './tools';
import { DEBO_MCP_RESOURCES, DEBO_MCP_RESOURCE_TEMPLATES, resolveFrameResource } from './frames';

const MAX_MCP_REQUEST_BYTES = 1024 * 1024;
type ParsedMcpRequest =
  | { ok: true; message: JsonRpcRequest }
  | { ok: false; status: number; code: number; message: string; id?: string | number | null };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function privateJsonResponse(payload: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readBoundedMcpRequest(request: Request): Promise<ParsedMcpRequest> {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return { ok: false, status: 415, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Content-Type must be application/json.', id: null };
  }
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength) || !Number.isSafeInteger(Number(declaredLength))) {
      return { ok: false, status: 400, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Invalid Content-Length.', id: null };
    }
    if (Number(declaredLength) > MAX_MCP_REQUEST_BYTES) {
      return { ok: false, status: 413, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Request body exceeds the 1 MiB limit.', id: null };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.PARSE_ERROR, message: 'Malformed JSON-RPC request.', id: null };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_MCP_REQUEST_BYTES) {
        try { await reader.cancel(); } catch { /* best-effort cancellation */ }
        return { ok: false, status: 413, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Request body exceeds the 1 MiB limit.', id: null };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.PARSE_ERROR, message: 'Malformed JSON-RPC request.', id: null };
  } finally {
    try { reader.releaseLock(); } catch { /* reader may already be released */ }
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let decoded: string;
  try { decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.PARSE_ERROR, message: 'Malformed JSON-RPC request.', id: null };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(decoded) as unknown; } catch {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.PARSE_ERROR, message: 'Malformed JSON-RPC request.', id: null };
  }
  if (!isPlainRecord(parsed)) {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'JSON-RPC request must be an object.', id: null };
  }
  const allowedFields = new Set(['jsonrpc', 'id', 'method', 'params']);
  if (
    Object.keys(parsed).some((key) => !allowedFields.has(key)) ||
    parsed.jsonrpc !== '2.0' ||
    typeof parsed.method !== 'string' ||
    parsed.method.length < 1 ||
    parsed.method.length > 128 ||
    /[\u0000-\u001f\u007f]/.test(parsed.method) ||
    (parsed.params !== undefined && !isPlainRecord(parsed.params))
  ) {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Invalid JSON-RPC request.', id: null };
  }
  const hasId = Object.prototype.hasOwnProperty.call(parsed, 'id');
  if (hasId) {
    const id = parsed.id;
    if (!(
      (typeof id === 'string' && id.length > 0 && id.length <= 128 && !/[\u0000-\u001f\u007f]/.test(id)) ||
      (typeof id === 'number' && Number.isSafeInteger(id))
    )) {
      return { ok: false, status: 400, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Invalid JSON-RPC request ID.', id: null };
    }
  } else if (!parsed.method.startsWith('notifications/')) {
    return { ok: false, status: 400, code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'A JSON-RPC request ID is required.', id: null };
  }
  return { ok: true, message: parsed as unknown as JsonRpcRequest };
}

export interface McpServerOptions {
  memoryService: MemoryService;
  storageService?: R2StorageService;
  sourceLookup?: CanonicalSourceLookup;
  rateLimiter?: MemoryRateLimiter;
  authResolver?: (authHeader: string | null) => Promise<McpAuthContext | null>;
  secret?: string;
}

export class DeboMcpServer {
  public readonly toolDispatcher: ToolDispatcher;
  public readonly rateLimiter: MemoryRateLimiter;
  private readonly authResolver?: (authHeader: string | null) => Promise<McpAuthContext | null>;
  private readonly hasStorageService: boolean;
  private readonly hasSourceLookup: boolean;

  constructor(options: McpServerOptions) {
    this.toolDispatcher = new ToolDispatcher(options.memoryService, options.storageService, options.sourceLookup);
    this.hasStorageService = Boolean(options.storageService);
    this.hasSourceLookup = Boolean(options.sourceLookup);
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
          if (tool.name === 'debo_get_source' && (!this.hasStorageService || !this.hasSourceLookup)) return false;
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
        const toolName = typeof params?.name === 'string' && params.name.length <= 128 ? params.name : '';
        const rawArguments = params?.arguments ?? {};
        if (!toolName || !isPlainRecord(rawArguments)) {
          return { jsonrpc: '2.0', id, error: { code: JSON_RPC_ERRORS.INVALID_PARAMS, message: 'Tool name and arguments must be valid.' } };
        }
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
        if (toolName === 'debo_get_source' && (!this.hasStorageService || !this.hasSourceLookup)) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: JSON_RPC_ERRORS.FORBIDDEN,
              message: 'Source previews are unavailable in this runtime.',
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

        const callResult = await this.toolDispatcher.dispatch(context, toolName, rawArguments);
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
        const uri = typeof params?.uri === 'string' && params.uri.length <= 8192 ? params.uri : '';
        const resolved = uri ? resolveFrameResource(uri) : null;

        if (!resolved) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: JSON_RPC_ERRORS.INVALID_PARAMS,
              message: 'Resource not found or invalid.',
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
        return privateJsonResponse({
          status: 'healthy', service: 'debo-mcp',
          protocolVersion: MCP_PROTOCOL_VERSION, timestamp: new Date().toISOString(),
        });
      }
      if (url.pathname === '/mcp' && req.method === 'GET') {
        return privateJsonResponse({
          protocolVersion: MCP_PROTOCOL_VERSION, server: 'debo-mcp', transport: 'streamable-http',
        });
      }
      if (url.pathname === '/mcp' && req.method !== 'POST') {
        return privateJsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
      }
      if (url.pathname === '/mcp' && req.method === 'POST') {
        const authHeader = req.headers.get('Authorization');
        let context: McpAuthContext | null = null;
        if (this.authResolver) {
          try { context = await this.authResolver(authHeader); } catch {
            return privateJsonResponse({
              jsonrpc: '2.0', id: null,
              error: { code: JSON_RPC_ERRORS.INTERNAL_ERROR, message: 'Authentication service unavailable.' },
            }, 503);
          }
        }
        if (!context) {
          return privateJsonResponse({
            jsonrpc: '2.0', id: null,
            error: { code: JSON_RPC_ERRORS.UNAUTHORIZED, message: 'Missing, invalid, or unverified Bearer authentication token. Forgeable or unsigned tokens are strictly rejected.' },
          }, 401);
        }
        const rawBearer = authHeader?.trim().replace(/^Bearer\s+/i, '');
        if (rawBearer?.startsWith('debo_live_')) {
          const scopes = normalizeStoredApiKeyScopes(context.apiKeyScopes);
          if (scopes === null) {
            return privateJsonResponse({
              jsonrpc: '2.0', id: null,
              error: { code: JSON_RPC_ERRORS.FORBIDDEN, message: 'First-party API keys require a valid scoped MCP auth context.' },
            }, 403);
          }
          context = { ...context, apiKeyScopes: scopes };
        }
        const rateKey = `${context.workspaceId}:${context.userId}`;
        const rateCheck = this.rateLimiter.check(rateKey);
        if (!rateCheck.allowed) {
          return privateJsonResponse({
            jsonrpc: '2.0', id: null,
            error: { code: JSON_RPC_ERRORS.RATE_LIMITED, message: 'Rate limit exceeded. Please back off.' },
          }, 429, { 'Retry-After': Math.ceil(rateCheck.resetMs / 1000).toString() });
        }
        const parsed = await readBoundedMcpRequest(req);
        if (!parsed.ok) {
          return privateJsonResponse({
            jsonrpc: '2.0', id: parsed.id ?? null,
            error: { code: parsed.code, message: parsed.message },
          }, parsed.status);
        }
        try {
          const response = await this.handleMessage(parsed.message, context);
          return privateJsonResponse(response);
        } catch {
          return privateJsonResponse({
            jsonrpc: '2.0', id: parsed.message.id ?? null,
            error: { code: JSON_RPC_ERRORS.INTERNAL_ERROR, message: 'Internal server error.' },
          });
        }
      }
      return privateJsonResponse({ error: 'Not found' }, 404);
    };
  }
}
