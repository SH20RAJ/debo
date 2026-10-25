import { NextResponse } from 'next/server';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { getMemoryService } from '@/lib/memory';
import { classifyUIAction } from '@/lib/ui-action-policy';
import { UIActionPayloadSchema, UIActionEvent } from '@debo/ui';
import { DeboError } from '@debo/types';

const MAX_UI_ACTION_BODY_BYTES = 64 * 1024;
const MAX_MEMORY_QUERY_LENGTH = 2_048;

type BoundedJsonResult =
  | { ok: true; value: unknown }
  | {
      ok: false;
      status: 400 | 413;
      code: 'INVALID_JSON_BODY' | 'PAYLOAD_TOO_LARGE';
      error: string;
    };

function privateJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function addPrivateResponseHeaders(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}

/**
 * Bounds bytes while reading the stream; Content-Length is only an early-rejection
 * hint and is never trusted as the sole size check.
 */
async function readBoundedJsonBody(request: Request): Promise<BoundedJsonResult> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JSON_BODY',
        error: 'Invalid Content-Length header.',
      };
    }

    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JSON_BODY',
        error: 'Invalid Content-Length header.',
      };
    }

    if (declaredLength > MAX_UI_ACTION_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `Action request body must not exceed ${MAX_UI_ACTION_BODY_BYTES} bytes.`,
      };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'A JSON request body is required.',
    };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;

      if (totalBytes > MAX_UI_ACTION_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // The size violation remains authoritative if stream cancellation fails.
        }
        return {
          ok: false,
          status: 413,
          code: 'PAYLOAD_TOO_LARGE',
          error: `Action request body must not exceed ${MAX_UI_ACTION_BODY_BYTES} bytes.`,
        };
      }

      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'Unable to read the JSON request body.',
    };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'The JSON request body must be valid UTF-8.',
    };
  }

  try {
    return { ok: true, value: JSON.parse(decoded) as unknown };
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'Invalid JSON body.',
    };
  }
}

export async function POST(request: Request) {
  try {
    // 1. Resolve tenant identity from verified server-side session/API-key context.
    const tenantCtx = await resolveTenantContext(request);

    if (!tenantCtx || !tenantCtx.workspaceId || !tenantCtx.userId) {
      throw new DeboError({
        code: 'FORBIDDEN',
        message: 'Forbidden: Unauthorized tenant access',
        statusCode: 403,
      });
    }

    // 2. Read a bounded body before JSON parsing or schema validation.
    const parsedBody = await readBoundedJsonBody(request);
    if (!parsedBody.ok) {
      return privateJson(
        { error: parsedBody.error, code: parsedBody.code },
        parsedBody.status,
      );
    }

    // 3. Parse and validate the action proposal. UI-supplied values are untrusted.
    const validation = UIActionPayloadSchema.safeParse(parsedBody.value);
    if (!validation.success) {
      return privateJson(
        {
          error: 'Validation failed for action payload',
          issues: validation.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
        },
        400,
      );
    }

    const action: UIActionEvent = validation.data;
    const policy = classifyUIAction(action);

    // Only real, registered server handlers may report completion. Approval-shaped
    // strings and generic acknowledgements never authorize or execute an action.
    if (policy.kind === 'unavailable') {
      return privateJson(
        {
          success: false,
          status: 'unavailable',
          code: policy.code,
          actionId: action.actionId,
          actionName: action.name,
          message: policy.message,
        },
        501,
      );
    }

    const rawQuery = action.payload['query'];
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
    if (!query) {
      return privateJson(
        { success: false, code: 'INVALID_QUERY', error: 'A non-empty search query is required.' },
        400,
      );
    }
    if (query.length > MAX_MEMORY_QUERY_LENGTH) {
      return privateJson(
        {
          success: false,
          code: 'QUERY_TOO_LONG',
          error: `Memory search queries must not exceed ${MAX_MEMORY_QUERY_LENGTH} characters.`,
        },
        400,
      );
    }

    const rawLimit = action.payload['limit'];
    const limit =
      typeof rawLimit === 'number' && Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(Math.floor(rawLimit), 20))
        : 10;

    try {
      const memoryService = getMemoryService();
      const results = await memoryService.search(tenantCtx, { query, limit });

      return privateJson({
        success: true,
        status: 'completed',
        actionId: action.actionId,
        actionName: action.name,
        data: {
          query,
          totalFound: results.length,
          items: results.map((result, index) => ({
            id: result.memory.id || `res_${index}`,
            content: result.memory.content,
            confidence: result.score,
            metadata: result.memory.metadata,
          })),
        },
        executedAt: new Date().toISOString(),
      });
    } catch {
      // Do not disguise a memory-provider outage as a successful empty search.
      return privateJson(
        {
          success: false,
          code: 'MEMORY_PROVIDER_UNAVAILABLE',
          error: 'Memory search is temporarily unavailable.',
        },
        503,
      );
    }
  } catch (error) {
    return addPrivateResponseHeaders(apiErrorResponse(error, 'UI Action Handler'));
  }
}
