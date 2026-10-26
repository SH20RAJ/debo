import type { Memory, TenantContext } from '@debo/types';
import type {
  MemoryProvider,
  MemorySearchParams,
  MemorySearchResult,
  RememberParams,
  UserProfileContext,
} from './provider';

export type FetchFunction = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface SupermemoryConfig {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: FetchFunction;
}

type JsonRecord = Record<string, unknown>;
const MEMORY_TYPES = new Set<Memory['type']>(['semantic', 'episodic', 'declarative', 'procedural']);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function requireRecord(value: unknown, label: string): JsonRecord {
  if (!isRecord(value)) throw new Error('Supermemory returned an invalid ' + label + ' response shape.');
  return value;
}
const MAX_PROVIDER_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_SEARCH_QUERY_LENGTH = 2048;
const PROVIDER_REQUEST_TIMEOUT_MS = 15_000;

async function parseJsonBody(response: Response, operation: string): Promise<unknown> {
  const declaredLengthHeader = response.headers.get('content-length');
  if (declaredLengthHeader !== null) {
    const declaredLength = Number(declaredLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PROVIDER_RESPONSE_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('Supermemory ' + operation + ' response exceeded the ' + MAX_PROVIDER_RESPONSE_BYTES + '-byte limit.');
    }
  }

  if (!response.body) throw new Error('Supermemory ' + operation + ' returned invalid JSON.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PROVIDER_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error('Supermemory ' + operation + ' response exceeded the ' + MAX_PROVIDER_RESPONSE_BYTES + '-byte limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Supermemory ' + operation + ' returned invalid UTF-8.');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('Supermemory ' + operation + ' returned invalid JSON.');
  }
}
function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Supermemory response is missing a valid ' + label + '.');
  return value.trim();
}
function optionalProbability(value: unknown, label: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error('Supermemory response contains an invalid ' + label + '.');
  }
  return value;
}
function memoryType(value: unknown, label: string): Memory['type'] {
  if (value === undefined) return 'semantic';
  if (typeof value !== 'string' || !MEMORY_TYPES.has(value as Memory['type'])) {
    throw new Error('Supermemory response contains an invalid ' + label + '.');
  }
  return value as Memory['type'];
}
function providerMetadata(value: unknown, label: string): JsonRecord {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new Error('Supermemory returned invalid metadata for ' + label + '.');
  return value;
}
function optionalNonEmptyString(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Supermemory response contains an invalid ' + label + '.');
  }
  return value.trim();
}

function assertWorkspaceMetadata(record: JsonRecord, expectedWorkspaceId: string, label: string): void {
  for (const key of ['workspaceId', 'workspace_id']) {
    const value = record[key];
    if (value !== undefined && (typeof value !== 'string' || value.trim() !== expectedWorkspaceId)) {
      throw new Error('Supermemory ' + label + ' contains inconsistent workspace metadata.');
    }
  }
}
function providerTimestamp(value: unknown, label: string, observedAt: string): string {
  if (value === undefined) return observedAt;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new Error('Supermemory response contains an invalid ' + label + '.');
  }
  return new Date(value).toISOString();
}

export class SupermemoryAdapter implements MemoryProvider {
  public readonly name = 'supermemory';
  public readonly apiKey: string;
  public readonly baseUrl: string;
  private readonly fetch: FetchFunction;

  constructor(config: SupermemoryConfig) {
    if (typeof config.apiKey !== 'string' || !config.apiKey.trim()) {
      throw new Error('SupermemoryAdapter requires a valid apiKey.');
    }
    this.apiKey = config.apiKey.trim();
    let parsedBaseUrl: URL;
    try { parsedBaseUrl = new URL(config.baseUrl || 'https://api.supermemory.ai'); }
    catch { throw new Error('Supermemory baseUrl must be a valid HTTPS origin.'); }
    if (
      parsedBaseUrl.protocol !== 'https:' || parsedBaseUrl.username || parsedBaseUrl.password ||
      parsedBaseUrl.pathname !== '/' || parsedBaseUrl.search || parsedBaseUrl.hash
    ) {
      throw new Error('Supermemory baseUrl must be an HTTPS origin without credentials, path, query, or fragment.');
    }
    this.baseUrl = parsedBaseUrl.origin;
    this.fetch = config.fetchFn || globalThis.fetch;
  }

  public getContainerId(workspaceId: string): string { return 'debo_' + workspaceId; }

  private getHeaders(): HeadersInit {
    return {
      Authorization: 'Bearer ' + this.apiKey,
      'Content-Type': 'application/json',
      'User-Agent': 'Debo-Memory-OS/1.0',
    };
  }

  async remember(context: TenantContext, params: RememberParams): Promise<Memory> {
    if (typeof params.content !== 'string' || !params.content.trim()) {
      throw new Error('Supermemory remember requires non-empty content.');
    }
    const namespace = this.getContainerId(context.workspaceId);
    const requestedId = 'mem_sm_' + globalThis.crypto.randomUUID().replace(/-/g, '');
    const requestedType = params.type || 'semantic';
    const response = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/document?dreaming=instant',
      {
        method: 'POST',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          content: params.content,
          id: requestedId,
          metadata: {
            ...params.metadata,
            workspaceId: context.workspaceId,
            userId: context.userId,
            sourceId: params.sourceId,
            type: requestedType,
          },
        }),
      },
    );
    if (!response.ok) throw new Error('Supermemory remember failed (' + response.status + ').');

    const data = requireRecord(await parseJsonBody(response, 'remember'), 'remember');
    const memoryId = requireNonEmptyString(data.id, 'remember.id');
    const observedAt = new Date().toISOString();
    const confidence = optionalProbability(data.confidence, 'remember.confidence') ?? 0;
    return {
      id: memoryId,
      workspaceId: context.workspaceId,
      sourceId: params.sourceId,
      type: requestedType,
      content: params.content,
      confidence,
      metadata: {
        ...params.metadata,
        workspaceId: context.workspaceId,
        userId: context.userId,
        sourceId: params.sourceId,
        type: requestedType,
        containerId: namespace,
        provider: 'supermemory',
        externalId: memoryId,
        confidenceUnavailable: data.confidence === undefined,
        providerTimestampFallback: data.createdAt === undefined || data.updatedAt === undefined,
      },
      createdAt: providerTimestamp(data.createdAt, 'remember.createdAt', observedAt),
      updatedAt: providerTimestamp(data.updatedAt, 'remember.updatedAt', observedAt),
    };
  }

  async search(context: TenantContext, params: MemorySearchParams): Promise<MemorySearchResult[]> {
    const namespace = this.getContainerId(context.workspaceId);
    const limit = params.limit === undefined ? 10 : params.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
      throw new Error('Supermemory search limit must be an integer from 1 to 25.');
    }
    if (typeof params.query !== 'string' || !params.query.trim()) {
      throw new Error('Supermemory search requires a non-empty query.');
    }
    if (params.query.length > MAX_SEARCH_QUERY_LENGTH) {
      throw new Error('Supermemory search query must be at most ' + MAX_SEARCH_QUERY_LENGTH + ' characters.');
    }
    const requestedTypes = params.types;
    if (requestedTypes !== undefined && (
      !Array.isArray(requestedTypes) || requestedTypes.some((type) => !MEMORY_TYPES.has(type))
    )) {
      throw new Error('Supermemory search types contain an unsupported memory type.');
    }
    const requestedSourceId = params.sourceId === undefined
      ? undefined
      : requireNonEmptyString(params.sourceId, 'search sourceId');
    const minConfidence = optionalProbability(params.minConfidence, 'search minConfidence');
    if (requestedTypes?.length === 0) return [];
    const response = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) +
        '/search?searchMode=hybrid&limit=' + encodeURIComponent(limit),
      {
        method: 'POST',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({ query: params.query }),
      },
    );
    if (!response.ok) throw new Error('Supermemory search failed (' + response.status + ').');

    const body = await parseJsonBody(response, 'search');
    let items: unknown[];
    if (Array.isArray(body)) items = body;
    else if (isRecord(body) && Array.isArray(body.results)) items = body.results;
    else throw new Error('Supermemory search returned an invalid results collection.');
    if (items.length > limit) {
      throw new Error('Supermemory search returned more results than requested.');
    }

    const observedAt = new Date().toISOString();
    const results = items.map((value, index) => {
      const item = requireRecord(value, 'search result ' + index);
      assertWorkspaceMetadata(item, context.workspaceId, 'search result ' + index);
      const memoryId = requireNonEmptyString(item.id, 'search result id');
      const content = requireNonEmptyString(item.memory ?? item.content ?? item.text, 'search result content');
      const metadata = providerMetadata(item.metadata, 'search result ' + index);
      assertWorkspaceMetadata(metadata, context.workspaceId, 'search result ' + index + ' metadata');
      const metadataSourceId = optionalNonEmptyString(metadata.sourceId, 'search result metadata.sourceId');
      const itemSourceId = optionalNonEmptyString(item.sourceId, 'search result sourceId');
      if (metadataSourceId !== undefined && itemSourceId !== undefined && metadataSourceId !== itemSourceId) {
        throw new Error('Supermemory search result contains inconsistent source metadata.');
      }
      const rawSourceId = metadataSourceId ?? itemSourceId;
      const type = memoryType(metadata.type, 'search result type');
      const similarity = optionalProbability(item.similarity, 'search result similarity');
      const rawScore = optionalProbability(item.score, 'search result score');
      const rawConfidence = optionalProbability(item.confidence, 'search result confidence');
      return {
        memory: {
          id: memoryId,
          workspaceId: context.workspaceId,
          sourceId: typeof rawSourceId === 'string' ? rawSourceId : undefined,
          type,
          content,
          confidence: rawConfidence ?? similarity ?? 0,
          metadata: {
            ...metadata,
            workspaceId: context.workspaceId,
            containerId: namespace,
            provider: 'supermemory',
            providerTimestampFallback: item.createdAt === undefined || item.updatedAt === undefined,
            confidenceUnavailable: rawConfidence === undefined && similarity === undefined,
          },
          createdAt: providerTimestamp(item.createdAt, 'search result createdAt', observedAt),
          updatedAt: providerTimestamp(item.updatedAt, 'search result updatedAt', observedAt),
        },
        score: similarity ?? rawScore ?? 0,
      };
    });
    return results.filter(({ memory }) => {
      if (requestedTypes !== undefined && !requestedTypes.includes(memory.type)) return false;
      if (requestedSourceId !== undefined && memory.sourceId !== requestedSourceId) return false;
      if (minConfidence !== undefined && memory.confidence < minConfidence) return false;
      return true;
    });
  }

  async recall(context: TenantContext, query: string, limit = 5): Promise<Memory[]> {
    const results = await this.search(context, { query, limit });
    return results.map((result) => result.memory);
  }

  async profile(context: TenantContext): Promise<UserProfileContext> {
    const namespace = this.getContainerId(context.workspaceId);
    const response = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/profile',
      {
        method: 'POST',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({}),
      },
    );
    if (!response.ok) throw new Error('Supermemory profile failed (' + response.status + ').');

    const data = requireRecord(await parseJsonBody(response, 'profile'), 'profile');
    const profile = requireRecord(data.profile, 'profile.profile');
    const readItems = (value: unknown, label: string): string[] => {
      if (value === undefined) return [];
      if (!Array.isArray(value)) throw new Error('Supermemory profile contains an invalid ' + label + ' list.');
      return value.map((entry, index) => {
        const record = requireRecord(entry, label + ' entry ' + index);
        return requireNonEmptyString(record.memory, label + ' memory');
      });
    };
    const staticItems = readItems(profile.static, 'static');
    const dynamicItems = readItems(profile.dynamic, 'dynamic');
    const buckets = profile.buckets === undefined ? {} : requireRecord(profile.buckets, 'profile.buckets');
    const people = buckets.people === undefined ? [] : buckets.people;
    if (!Array.isArray(people) || people.some((person) => typeof person !== 'string' || !person.trim())) {
      throw new Error('Supermemory profile contains an invalid people list.');
    }
    return {
      summary: dynamicItems.join(' ') || staticItems.join(' '),
      preferences: staticItems.reduce((acc: Record<string, string>, item, index) => {
        acc['item_' + index] = item;
        return acc;
      }, {}),
      activeProjects: dynamicItems,
      keyPeople: people as string[],
    };
  }

  async forget(context: TenantContext, memoryId: string): Promise<boolean> {
    const namespace = this.getContainerId(context.workspaceId);
    const safeId = requireNonEmptyString(memoryId, 'memoryId');
    const response = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/memories',
      {
        method: 'DELETE',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({ ids: [safeId] }),
      },
    );
    if (response.status === 404) return true;
    if (!response.ok) throw new Error('Supermemory forget failed (' + response.status + ').');
    if (response.status === 204) return true;
    const data = requireRecord(await parseJsonBody(response, 'forget'), 'forget');
    if (data.errors !== undefined && !Array.isArray(data.errors)) {
      throw new Error('Supermemory forget returned an invalid errors collection.');
    }
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      throw new Error('Supermemory forget reported one or more provider-side errors.');
    }
    return true;
  }

  async update(context: TenantContext, memoryId: string, updates: Partial<RememberParams>): Promise<Memory> {
    const namespace = this.getContainerId(context.workspaceId);
    const safeId = requireNonEmptyString(memoryId, 'memoryId');
    if (updates.content !== undefined && (typeof updates.content !== 'string' || !updates.content.trim())) {
      throw new Error('Supermemory update content must be a non-empty string.');
    }
    const response = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/document/' + encodeURIComponent(safeId),
      {
        method: 'PATCH',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({ content: updates.content, metadata: updates.metadata }),
      },
    );
    if (!response.ok) throw new Error('Supermemory update failed (' + response.status + ').');

    const data = requireRecord(await parseJsonBody(response, 'update'), 'update');
    if (data.id !== undefined && data.id !== safeId) {
      throw new Error('Supermemory update returned a mismatched memory ID.');
    }
    const observedAt = new Date().toISOString();
    const confidence = optionalProbability(data.confidence, 'update.confidence') ?? 0;
    return {
      id: safeId,
      workspaceId: context.workspaceId,
      sourceId: updates.sourceId,
      type: updates.type || 'semantic',
      content: updates.content ?? '',
      confidence,
      metadata: {
        ...updates.metadata,
        workspaceId: context.workspaceId,
        userId: context.userId,
        provider: 'supermemory',
        containerId: namespace,
        confidenceUnavailable: data.confidence === undefined,
        providerTimestampFallback: data.createdAt === undefined || data.updatedAt === undefined,
      },
      createdAt: providerTimestamp(data.createdAt, 'update.createdAt', observedAt),
      updatedAt: providerTimestamp(data.updatedAt, 'update.updatedAt', observedAt),
    };
  }
}
