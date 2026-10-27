import { apiKeyScopeAllows } from '@debo/auth';
import type { McpAuthContext } from '@debo/auth';
import { MemoryService } from '@debo/memory';
import { isSourceStorageKeyFor, R2StorageService } from '@debo/storage';
import { McpToolCallResult, McpToolDefinition } from './protocol';

const SOURCE_DELIMITER_TAG = /<\s*\/?\s*untrusted_source_data\b[^>]*>/gi;

function escapeSourceDelimiterTags(content: string): string {
  return content.replace(SOURCE_DELIMITER_TAG, tag =>
    tag.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  );
}

export function wrapUntrustedSource(content: string): string {
  // Source text is untrusted: it must not be able to inject a second wrapper
  // boundary that makes attacker-controlled instructions look trusted.
  const escapedContent = escapeSourceDelimiterTags(content).trim();
  return `<untrusted_source_data>\n${escapedContent}\n</untrusted_source_data>`;
}
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}
function invalidToolArguments(message: string): McpToolCallResult {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

export interface CanonicalSourcePreviewRecord {
  id: string;
  workspaceId: string;
  rawStorageKey: string | null;
  status: 'pending' | 'processing' | 'ready' | 'failed';
}
export type CanonicalSourceLookup = (
  context: McpAuthContext,
  sourceId: string,
) => Promise<CanonicalSourcePreviewRecord | null>;

export const DEBO_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'debo_search_memory',
    description:
      'Performs hybrid semantic and keyword search across indexed memories in the active Debo workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query or concept to recall (max 2,048 characters).' },
        limit: { type: 'integer', description: 'Max memories to return (default: 10, range: 1–25).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'debo_recall',
    description:
      'Contextual associative recall for active agent reasoning, retrieving relevant facts and summaries.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Active task or conversation context prompt (max 2,048 characters).' },
        limit: { type: 'integer', description: 'Max items (default: 5, range: 1–25).' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'debo_get_source',
    description:
      'Returns a temporary pre-signed preview URL for a canonical source in the active workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        source_id: {
          type: 'string',
          description: 'The unique ULID of the source container (src_...).',
        },
      },
      required: ['source_id'],
    },
  },
];

export type McpToolScope = 'memory.read' | 'memory.write';

/** Closed per-tool capability map. Unclassified tools are unavailable by default. */
export function getRequiredMcpToolScope(toolName: string): McpToolScope | null {
  switch (toolName) {
    case 'debo_search_memory':
    case 'debo_recall':
    case 'debo_get_source':
      return 'memory.read';
    // Write-capable memory mutations remain disabled until server-owned
    // approval issuance, atomic consumption, and a safe executor are verified.
    case 'debo_save_memory':
    case 'debo_update_memory':
    case 'debo_forget_memory':
    default:
      return null;
  }
}

export class ToolDispatcher {
  constructor(
    private readonly memoryService: MemoryService,
    private readonly storageService?: R2StorageService,
    private readonly sourceLookup?: CanonicalSourceLookup,
  ) {}

  async dispatch(
    context: McpAuthContext,
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<McpToolCallResult> {
    const requiredScope = getRequiredMcpToolScope(toolName);
    if (!requiredScope) return invalidToolArguments('This tool is unavailable until its capability and approval policy is implemented.');
    if (!isPlainRecord(args)) return invalidToolArguments('Tool arguments must be a JSON object.');
    if (
      context.apiKeyScopes !== undefined &&
      !apiKeyScopeAllows(context.apiKeyScopes, requiredScope)
    ) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'API key is missing the required tool scope.' }],
      };
    }

    switch (toolName) {
      case 'debo_search_memory': {
        if (!hasOnlyKeys(args, ['query', 'limit'])) return invalidToolArguments('Search accepts only query and limit.');
        if (typeof args.query !== 'string' || !args.query.trim() || args.query.length > 2048) {
          return invalidToolArguments('query must be a non-empty string of at most 2,048 characters.');
        }
        const limit = args.limit === undefined ? 10 : args.limit;
        if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 25) {
          return invalidToolArguments('limit must be an integer between 1 and 25.');
        }
        const results = await this.memoryService.search(context, { query: args.query.trim(), limit });

        const formatted = results.map(r => ({
          id: r.memory.id,
          content: r.memory.content,
          score: r.score,
          sourceId: r.memory.sourceId,
        }));

        return {
          content: [
            {
              type: 'text',
              text: wrapUntrustedSource(JSON.stringify(formatted, null, 2)),
            },
          ],
        };
      }

      case 'debo_recall': {
        if (!hasOnlyKeys(args, ['prompt', 'limit'])) return invalidToolArguments('Recall accepts only prompt and limit.');
        if (typeof args.prompt !== 'string' || !args.prompt.trim() || args.prompt.length > 2048) {
          return invalidToolArguments('prompt must be a non-empty string of at most 2,048 characters.');
        }
        const limit = args.limit === undefined ? 5 : args.limit;
        if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 25) {
          return invalidToolArguments('limit must be an integer between 1 and 25.');
        }
        const memories = await this.memoryService.recall(context, args.prompt.trim(), limit);

        const formatted = memories.map(m => ({
          id: m.id,
          content: m.content,
          sourceId: m.sourceId,
        }));

        return {
          content: [
            {
              type: 'text',
              text: wrapUntrustedSource(JSON.stringify(formatted, null, 2)),
            },
          ],
        };
      }

      case 'debo_save_memory': {
        return {
          isError: true,
          content: [{
            type: 'text',
            text: 'Memory writes are unavailable until the server-owned approval workflow is verified.',
          }],
        };
      }

      case 'debo_update_memory': {
        return {
          isError: true,
          content: [{
            type: 'text',
            text: 'Memory updates are unavailable until the server-owned approval workflow is verified.',
          }],
        };
      }

      case 'debo_forget_memory': {
        return {
          isError: true,
          content: [{
            type: 'text',
            text: 'Memory deletion is unavailable until the server-owned approval workflow is verified.',
          }],
        };
      }

      case 'debo_get_source': {
        if (!hasOnlyKeys(args, ['source_id'])) return invalidToolArguments('Source lookup accepts only source_id.');
        const sourceId = args.source_id;
        if (typeof sourceId !== 'string' || !/^src_[A-Za-z0-9_-]{1,120}$/.test(sourceId)) {
          return invalidToolArguments('source_id must be a bounded source identifier.');
        }
        if (!this.storageService || !this.sourceLookup) {
          return invalidToolArguments('Source previews are unavailable in this runtime.');
        }
        const source = await this.sourceLookup(context, sourceId);
        if (!source || source.id !== sourceId || source.workspaceId !== context.workspaceId ||
            source.status !== 'ready' || typeof source.rawStorageKey !== 'string' ||
            !isSourceStorageKeyFor(context.workspaceId, sourceId, source.rawStorageKey)) {
          return invalidToolArguments('Source not found or unavailable in this workspace.');
        }
        const downloadUrl = await this.storageService.getSignedDownloadUrl(source.rawStorageKey, 900);
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ sourceId, previewUrl: downloadUrl, expiresInSeconds: 900 }),
          }],
        };
      }

      default:
        return {
          isError: true,
          content: [{ type: 'text', text: `Unknown tool: ${toolName}` }],
        };
    }
  }
}
