import { NextResponse } from 'next/server';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { getMemoryService } from '@/lib/memory';
import { classifyUIAction } from '@/lib/ui-action-policy';
import { UIActionPayloadSchema, UIActionEvent } from '@debo/ui';
import { DeboError } from '@debo/types';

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

    // 2. Parse and validate the action proposal. UI-supplied values are untrusted.
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const validation = UIActionPayloadSchema.safeParse(rawBody);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed for action payload',
          issues: validation.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
        },
        { status: 400 },
      );
    }

    const action: UIActionEvent = validation.data;
    const policy = classifyUIAction(action);

    // Only real, registered server handlers may report completion. Approval-shaped
    // strings and generic acknowledgements never authorize or execute an action.
    if (policy.kind === 'unavailable') {
      return NextResponse.json(
        {
          success: false,
          status: 'unavailable',
          code: policy.code,
          actionId: action.actionId,
          actionName: action.name,
          message: policy.message,
        },
        { status: 501 },
      );
    }

    const rawQuery = action.payload['query'];
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
    if (!query) {
      return NextResponse.json(
        { success: false, code: 'INVALID_QUERY', error: 'A non-empty search query is required.' },
        { status: 400 },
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

      return NextResponse.json({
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
      return NextResponse.json(
        {
          success: false,
          code: 'MEMORY_PROVIDER_UNAVAILABLE',
          error: 'Memory search is temporarily unavailable.',
        },
        { status: 503 },
      );
    }
  } catch (error) {
    return apiErrorResponse(error, 'UI Action Handler');
  }
}
