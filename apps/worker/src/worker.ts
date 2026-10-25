import { timingSafeEqual } from 'node:crypto';
import { createDefaultMemoryService, MemoryService } from '@debo/memory';
import { DeboEvent, DeboEventSchema, SourceCreatedPayload, TaskExecutor } from '@debo/workflows';
import { createConnectorSyncTask } from './tasks/connector-sync';
import { createDocumentProcessTask, DocumentProcessInput } from './tasks/document-process';
import { createIngestSourceTask, IngestSourceInput } from './tasks/ingest-source';
import { createMemoryConsolidationTask } from './tasks/memory-consolidation';

const MIN_INTERNAL_AUTH_SECRET_BYTES = 32;
export const MAX_WORKER_EVENT_BODY_BYTES = 64 * 1024;

export interface DeboWorkerOptions {
  /** Explicitly set to development/test to enable the process-local executor. */
  runtimeEnvironment?: string;
  /** Test-only injection is supported; production configuration comes from the environment. */
  internalAuthSecret?: string | null;
}

class WorkerHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(code);
    this.name = 'WorkerHttpError';
  }
}

function configuredSecret(value: string | null | undefined): string | null {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim() !== value ||
    /\s/.test(value) ||
    value.length < MIN_INTERNAL_AUTH_SECRET_BYTES
  ) {
    return null;
  }
  return value;
}

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readBoundedBody(request: Request): Promise<string> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) {
      throw new WorkerHttpError(400, 'INVALID_CONTENT_LENGTH');
    }
    const parsedLength = Number(declaredLength);
    if (!Number.isSafeInteger(parsedLength) || parsedLength > MAX_WORKER_EVENT_BODY_BYTES) {
      throw new WorkerHttpError(413, 'PAYLOAD_TOO_LARGE');
    }
  }

  const reader = request.body?.getReader();
  if (!reader) throw new WorkerHttpError(400, 'EMPTY_BODY');

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_WORKER_EVENT_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new WorkerHttpError(413, 'PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof WorkerHttpError) throw error;
    throw new WorkerHttpError(400, 'INVALID_BODY_STREAM');
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) throw new WorkerHttpError(400, 'EMPTY_BODY');
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new WorkerHttpError(400, 'INVALID_UTF8');
  }
}

export class DeboWorker {
  /**
   * The in-memory executor is deliberately unavailable outside explicit development/test
   * environments. Production needs a real durable Trigger.dev adapter before readiness.
   */
  public readonly executor: TaskExecutor | null;
  public readonly memoryService: MemoryService;
  private readonly runtimeEnvironment: string;
  private readonly internalAuthSecret: string | null;

  constructor(memoryService?: MemoryService, options: DeboWorkerOptions = {}) {
    this.runtimeEnvironment = options.runtimeEnvironment ?? process.env.NODE_ENV ?? 'production';
    const secret =
      options.internalAuthSecret !== undefined
        ? options.internalAuthSecret
        : process.env.DEBO_INTERNAL_AUTH_SECRET;
    this.internalAuthSecret = configuredSecret(secret);
    this.memoryService = memoryService ?? createDefaultMemoryService();

    const allowEphemeralExecutor =
      this.runtimeEnvironment === 'development' || this.runtimeEnvironment === 'test';
    this.executor = allowEphemeralExecutor ? new TaskExecutor(this.runtimeEnvironment) : null;

    if (this.executor) {
      this.executor.registerTask(createIngestSourceTask(this.memoryService));
      this.executor.registerTask(createDocumentProcessTask(this.memoryService));
      this.executor.registerTask(createMemoryConsolidationTask(this.memoryService));
      this.executor.registerTask(createConnectorSyncTask());
    }
  }

  private requireInternalAuth(request: Request): void {
    if (!this.internalAuthSecret) {
      throw new WorkerHttpError(503, 'INTERNAL_AUTH_NOT_CONFIGURED');
    }

    const authorization = request.headers.get('authorization')?.trim();
    if (!authorization) throw new WorkerHttpError(401, 'UNAUTHORIZED');

    const match = /^Bearer ([^\s]+)$/i.exec(authorization);
    if (!match) throw new WorkerHttpError(401, 'UNAUTHORIZED');

    const supplied = Buffer.from(match[1]!, 'utf8');
    const expected = Buffer.from(this.internalAuthSecret, 'utf8');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      throw new WorkerHttpError(401, 'UNAUTHORIZED');
    }
  }

  async handleEvent(event: DeboEvent): Promise<unknown> {
    const parsed = DeboEventSchema.safeParse(event);
    if (!parsed.success) throw new WorkerHttpError(400, 'INVALID_EVENT');
    const validatedEvent = parsed.data;
    const executor = this.executor;
    if (!executor) throw new WorkerHttpError(503, 'DURABLE_EXECUTOR_NOT_CONFIGURED');

    switch (validatedEvent.name) {
      case 'source.created': {
        const payload = validatedEvent.payload as unknown as SourceCreatedPayload & {
          initialContent?: string;
        };
        return await executor.execute<IngestSourceInput, unknown>({
          taskId: 'ingest.source',
          workspaceId: validatedEvent.workspaceId,
          userId: validatedEvent.userId,
          idempotencyKey: validatedEvent.idempotencyKey,
          input: {
            sourceId: payload.sourceId,
            storageKey: payload.storageKey,
            mimeType: payload.mimeType,
            byteSize: payload.byteSize,
            initialContent: payload.initialContent,
          },
        });
      }

      case 'document.processed': {
        const payload = validatedEvent.payload as unknown as DocumentProcessInput;
        return await executor.execute<DocumentProcessInput, unknown>({
          taskId: 'document.process',
          workspaceId: validatedEvent.workspaceId,
          userId: validatedEvent.userId,
          idempotencyKey: validatedEvent.idempotencyKey,
          input: payload,
        });
      }

      case 'connector.sync.requested': {
        const payload = validatedEvent.payload as unknown as { connectionId: string; provider: string };
        return await executor.execute({
          taskId: 'connector.sync',
          workspaceId: validatedEvent.workspaceId,
          userId: validatedEvent.userId,
          idempotencyKey: validatedEvent.idempotencyKey,
          input: payload,
        });
      }

      default:
        throw new WorkerHttpError(400, 'UNSUPPORTED_EVENT');
    }
  }

  fetchHandler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/health') {
      return jsonResponse(200, {
        status: 'alive',
        service: 'debo-worker',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && url.pathname === '/ready') {
      if (!this.internalAuthSecret) {
        return jsonResponse(503, { status: 'not_ready', error: 'INTERNAL_AUTH_NOT_CONFIGURED' });
      }
      if (!this.executor) {
        return jsonResponse(503, { status: 'not_ready', error: 'DURABLE_EXECUTOR_NOT_CONFIGURED' });
      }
      return jsonResponse(200, {
        status: 'ready',
        service: 'debo-worker',
        executionMode: 'ephemeral-development-only',
      });
    }

    if (req.method === 'POST' && url.pathname === '/events') {
      try {
        this.requireInternalAuth(req);
        if (!this.executor) throw new WorkerHttpError(503, 'DURABLE_EXECUTOR_NOT_CONFIGURED');

        const mediaType = req.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
        if (mediaType !== 'application/json') {
          throw new WorkerHttpError(415, 'UNSUPPORTED_MEDIA_TYPE');
        }

        const rawBody = await readBoundedBody(req);
        let body: unknown;
        try {
          body = JSON.parse(rawBody);
        } catch {
          throw new WorkerHttpError(400, 'INVALID_JSON');
        }

        const result = await this.handleEvent(body as DeboEvent);
        return jsonResponse(200, { status: 'ok', result });
      } catch (error) {
        if (error instanceof WorkerHttpError) {
          return jsonResponse(error.statusCode, { error: error.code });
        }
        return jsonResponse(500, { error: 'WORKFLOW_EXECUTION_FAILED' });
      }
    }

    if (req.method === 'GET' && url.pathname.startsWith('/runs/')) {
      try {
        this.requireInternalAuth(req);
        if (!this.executor) throw new WorkerHttpError(503, 'DURABLE_EXECUTOR_NOT_CONFIGURED');

        const encodedKey = url.pathname.slice('/runs/'.length);
        if (!encodedKey || encodedKey.includes('/')) {
          throw new WorkerHttpError(400, 'INVALID_RUN_KEY');
        }

        let idempotencyKey: string;
        try {
          idempotencyKey = decodeURIComponent(encodedKey);
        } catch {
          throw new WorkerHttpError(400, 'INVALID_RUN_KEY');
        }
        if (!idempotencyKey || idempotencyKey.length > 256 || idempotencyKey.includes('/')) {
          throw new WorkerHttpError(400, 'INVALID_RUN_KEY');
        }

        const record = this.executor.getRunRecord(idempotencyKey);
        if (!record) return jsonResponse(404, { error: 'RUN_NOT_FOUND' });
        return jsonResponse(200, record);
      } catch (error) {
        if (error instanceof WorkerHttpError) {
          return jsonResponse(error.statusCode, { error: error.code });
        }
        return jsonResponse(500, { error: 'RUN_LOOKUP_FAILED' });
      }
    }

    return jsonResponse(404, { error: 'NOT_FOUND' });
  };
}
