import { ForbiddenError } from '@debo/types';
import {
  cancelResponseBody,
  CONNECTOR_REQUEST_TIMEOUT_MS,
  isJsonRecord,
  normalizeHttpsBaseUrl,
  readBoundedJsonResponse,
} from './http';
import type {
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
    // Do not advertise actions that executeAction deliberately keeps unavailable
    // until a server-owned approval consumer and idempotent executor are wired.
    return Array.from(this.tools.values()).filter((tool) => tool.riskTier === 0);
  }

  async executeAction(params: ExecuteActionParams): Promise<ExecuteActionResult> {
    const tool = this.tools.get(params.toolName);
    if (!tool) {
      return {
        success: false,
        errorMessage: `Tool '${params.toolName}' is not supported by connector '${this.slug}'`,
      };
    }

    // A caller-supplied ID string is not proof of a persisted, unexpired, one-time
    // approval. The durable ledger is not yet wired to this provider adapter, so
    // every non-read action stays disabled rather than accepting a forgeable marker.
    if (tool.riskTier > 0) {
      if (!params.approvalId) {
        throw new ForbiddenError(
          `Action '${params.toolName}' requires server-owned approval consumption before execution`,
        );
      }
      throw new ForbiddenError(
        `Action '${params.toolName}' is disabled until server-owned approval consumption and an idempotent executor are wired`,
      );
    }

    const configuredApiKey = this.clientConfig.apiKey ?? process.env.COMPOSIO_API_KEY;
    const apiKey = configuredApiKey?.trim();
    if (!apiKey) {
      throw new Error(
        'Composio is not configured; refusing to report a synthetic external-action success.',
      );
    }

    const externalAccountId = params.externalAccountId;
    if (
      typeof externalAccountId !== 'string' ||
      !externalAccountId.trim() ||
      externalAccountId !== externalAccountId.trim()
    ) {
      throw new Error('Canonical externalAccountId is required; refusing to use the internal connectionId as provider identity.');
    }

    const baseUrl = normalizeHttpsBaseUrl(
      this.clientConfig.baseUrl || 'https://backend.composio.dev/api/v1',
      'Composio',
    );
    let requestBody: string;
    try {
      requestBody = JSON.stringify({
        action: params.toolName,
        params: params.parameters,
        connectedAccountId: externalAccountId,
      });
    } catch {
      throw new Error('Composio action parameters are not JSON-serializable.');
    }
    if (new TextEncoder().encode(requestBody).byteLength > 256 * 1024) {
      throw new Error('Composio action parameters exceed the 256 KiB request limit.');
    }

    let res: Response;
    try {
      res = await this.fetch(`${baseUrl}/actions/execute`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
          'User-Agent': 'Debo-Connector-Composio/1.0',
        },
        body: requestBody,
        signal: AbortSignal.timeout(CONNECTOR_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new Error('Composio action request failed before a response was received.');
    }

    if (!res.ok) {
      await cancelResponseBody(res);
      return {
        success: false,
        errorMessage: `Composio action request failed with HTTP ${res.status}.`,
        rawResponseStatus: res.status,
      };
    }

    const responseData = await readBoundedJsonResponse(res, 'Composio', 'action execution');
    if (!isJsonRecord(responseData)) {
      throw new Error('Composio action execution returned an invalid response shape.');
    }
    const hasProviderError = responseData.error !== undefined && responseData.error !== null && responseData.error !== false && responseData.error !== '';
    if (responseData.success === false || responseData.successful === false || hasProviderError) {
      return {
        success: false,
        errorMessage: 'Composio reported that the action did not complete successfully.',
        rawResponseStatus: res.status,
      };
    }
    return {
      success: true,
      data: responseData,
      rawResponseStatus: res.status,
    };
  }
}
