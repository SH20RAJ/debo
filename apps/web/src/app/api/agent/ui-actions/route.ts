import { NextResponse } from 'next/server';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import { getMemoryService } from '@/lib/memory';
import { classifyUIAction } from '@/lib/ui-action-policy';
import { UIActionPayloadSchema, UIActionEvent } from '@debo/ui';
import { DeboError } from '@debo/types';
import { readBoundedJsonBody } from '@/lib/bounded-json';

const MAX_UI_ACTION_BODY_BYTES = 64 * 1024;
const MAX_MEMORY_QUERY_LENGTH = 2_048;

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

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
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
    const parsedBody = await readBoundedJsonBody(request, MAX_UI_ACTION_BODY_BYTES, 'Action request');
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
