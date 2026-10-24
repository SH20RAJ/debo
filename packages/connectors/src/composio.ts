import { ForbiddenError } from '@debo/types';
import {
  ActionConnector,
  ConnectorCategory,
  ConnectorToolDefinition,
  ExecuteActionParams,
  ExecuteActionResult,
  FetchFunction,
} from './types';

export interface ComposioClientConfig {
  apiKey?: string;
  baseUrl?: string;
  fetchFn?: FetchFunction;
}

export class ComposioConnector implements ActionConnector {
  public readonly slug: string;
  public readonly displayName: string;
  public readonly category: ConnectorCategory;
  public readonly clientConfig: ComposioClientConfig;
  private tools: Map<string, ConnectorToolDefinition> = new Map();
  private readonly fetch: FetchFunction;

  public get config(): ComposioClientConfig {
    return this.clientConfig;
  }

  constructor(
    slug: string,
    displayName: string,
    category: ConnectorCategory,
    clientConfig: ComposioClientConfig = {},
    customTools?: ConnectorToolDefinition[],
  ) {
    this.slug = slug;
    this.displayName = displayName;
    this.category = category;
    this.clientConfig = clientConfig;
    this.fetch = clientConfig.fetchFn || globalThis.fetch;

    if (customTools) {
      for (const t of customTools) {
        this.tools.set(t.name, t);
      }
    } else {
      // Default toolset based on slug
      this.populateDefaultTools(slug);
    }
  }

  private populateDefaultTools(slug: string): void {
    if (slug === 'github') {
      this.tools.set('get_issue', {
        name: 'get_issue',
        description: 'Fetch a GitHub issue by number',
        riskTier: 0,
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
            repo: { type: 'string' },
            issue_number: { type: 'number' },
          },
        },
      });
      this.tools.set('create_issue', {
        name: 'create_issue',
        description: 'Create a new issue on a GitHub repository',
        riskTier: 2,
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
            repo: { type: 'string' },
            title: { type: 'string' },
            body: { type: 'string' },
          },
        },
      });
      this.tools.set('delete_repo', {
        name: 'delete_repo',
        description: 'Delete an entire repository',
        riskTier: 3,
        inputSchema: {
          type: 'object',
          properties: { owner: { type: 'string' }, repo: { type: 'string' } },
        },
      });
    } else if (slug === 'google-calendar') {
      this.tools.set('list_events', {
        name: 'list_events',
        description: 'List upcoming calendar events',
        riskTier: 0,
        inputSchema: { type: 'object', properties: { maxResults: { type: 'number' } } },
      });
      this.tools.set('create_event', {
        name: 'create_event',
        description: 'Schedule a new calendar meeting or event',
        riskTier: 2,
        inputSchema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            startTime: { type: 'string' },
            endTime: { type: 'string' },
          },
        },
      });
    } else {
      // Generic read tool
      this.tools.set('query', {
        name: 'query',
        description: `Query data from ${this.displayName}`,
        riskTier: 0,
        inputSchema: { type: 'object' },
      });
    }
  }

  async listTools(_connectionId: string): Promise<ConnectorToolDefinition[]> {
    return Array.from(this.tools.values());
  }

  async executeAction(params: ExecuteActionParams): Promise<ExecuteActionResult> {
    const tool = this.tools.get(params.toolName);
    if (!tool) {
      return {
        success: false,
        errorMessage: `Tool '${params.toolName}' is not supported by connector '${this.slug}'`,
      };
    }

    // Enforce Non-LLM Authority on Tier 2 / Tier 3 actions
    if (tool.riskTier >= 2 && !params.approvalId) {
      throw new ForbiddenError(
        `Action '${params.toolName}' has risk tier ${tool.riskTier} and requires human approvalId before execution`,
      );
    }

    // Dispatch to real Composio API when apiKey is provided, otherwise run local dry-run
    const apiKey = this.clientConfig.apiKey || process.env.COMPOSIO_API_KEY;
    if (apiKey) {
      const baseUrl = (this.clientConfig.baseUrl || 'https://backend.composio.dev/api/v1').replace(/\/+$/, '');
      const res = await this.fetch(`${baseUrl}/actions/execute`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
          'User-Agent': 'Debo-Connector-Composio/1.0',
        },
        body: JSON.stringify({
          action: params.toolName,
          params: params.parameters,
          connectedAccountId: params.connectionId,
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => 'Composio dispatch failed');
        return {
          success: false,
          errorMessage: `Composio API error (${res.status}): ${errText}`,
          rawResponseStatus: res.status,
        };
      }

      const resData = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return {
        success: true,
        data: resData,
        rawResponseStatus: res.status,
      };
    }

    return {
      success: true,
      data: {
        executed: true,
        dryRun: true,
        connector: this.slug,
        tool: params.toolName,
        connectionId: params.connectionId,
        workspaceId: params.context.workspaceId,
        approvalId: params.approvalId,
        output: params.parameters,
      },
      rawResponseStatus: 200,
    };
  }
}
