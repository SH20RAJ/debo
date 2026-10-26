import { apiKeyScopeAllows } from '@debo/auth';
import type { McpAuthContext } from '@debo/auth';
import { MemoryService } from '@debo/memory';
import { buildSourceStorageKey, R2StorageService } from '@debo/storage';
import { McpToolCallResult, McpToolDefinition } from './protocol';

export function wrapUntrustedSource(content: string): string {
  return `<untrusted_source_data>\n${content.trim()}\n</untrusted_source_data>`;
}

export const DEBO_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'debo_search_memory',
    description:
      'Performs hybrid semantic and keyword search across indexed memories in the active Debo workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query or concept to recall.' },
        limit: { type: 'integer', description: 'Max memories to return (default: 10, max: 25).' },
        timeframe_start: { type: 'string', description: 'ISO 8601 start date.' },
        timeframe_end: { type: 'string', description: 'ISO 8601 end date.' },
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
        prompt: { type: 'string', description: 'Active task or conversation context prompt.' },
        limit: { type: 'integer', description: 'Max items (default: 5).' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'debo_get_memory',
    description: 'Retrieves a single memory record by its unique ID.',
    inputSchema: {
      type: 'object',
      properties: {
        memory_id: { type: 'string', description: 'ULID identifier (mem_...).' },
      },
      required: ['memory_id'],
    },
  },
  {
    name: 'debo_get_source',
    description:
      'Retrieves source container metadata and a temporary pre-signed preview URL for an original document.',
    inputSchema: {
      type: 'object',
      properties: {
        source_id: {
          type: 'string',
          description: 'The unique ULID of the source container (src_...).',
        },
        filename: { type: 'string', description: 'Optional original filename.' },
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
    case 'debo_get_memory':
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
  ) {}

  async dispatch(
    context: McpAuthContext,
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<McpToolCallResult> {
    const requiredScope = getRequiredMcpToolScope(toolName);
    if (!requiredScope) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: 'This tool is unavailable until its capability and approval policy is implemented.',
        }],
      };
    }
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
        const query = String(args.query || '');
        const limit = typeof args.limit === 'number' ? Math.min(args.limit, 25) : 10;
        const results = await this.memoryService.search(context, { query, limit });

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
        const prompt = String(args.prompt || '');
        const limit = typeof args.limit === 'number' ? args.limit : 5;
        const memories = await this.memoryService.recall(context, prompt, limit);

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
        const sourceId = String(args.source_id || '');
        const filename = String(args.filename || 'document.bin');

        let downloadUrl = 'https://mock-storage.debo.internal/preview';
        if (this.storageService) {
          const key = buildSourceStorageKey(context.workspaceId, sourceId, filename);
          downloadUrl = await this.storageService.getSignedDownloadUrl(key, 3600);
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                sourceId,
                workspaceId: context.workspaceId,
                previewUrl: downloadUrl,
                expiresInSeconds: 3600,
              }),
            },
          ],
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
