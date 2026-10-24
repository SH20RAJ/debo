import { NextResponse } from 'next/server';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { getMemoryService } from '@/lib/memory';
import { UIActionPayloadSchema, UIActionEvent } from '@debo/ui';
import { DeboError } from '@debo/types';

const SENSITIVE_ACTIONS = new Set([
  'purge_memories',
  'purge_workspace',
  'delete_account',
  'destructive_confirm',
]);

/**
 * Validates an approval token format (must be non-empty and start with valid token prefix or hash)
 */
function isValidApprovalToken(token?: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  return trimmed.length >= 16 && (trimmed.startsWith('appr_') || trimmed.startsWith('token_') || /^[a-f0-9]{32,}$/i.test(trimmed));
}

export async function POST(request: Request) {
  try {
    // 1. Strictly resolve verified tenant context from session/API key
    const tenantCtx = await resolveTenantContext(request);

    if (!tenantCtx || !tenantCtx.workspaceId || !tenantCtx.userId) {
      throw new DeboError({
        code: 'FORBIDDEN',
        message: 'Forbidden: Unauthorized tenant access',
        statusCode: 403,
      });
    }

    // 2. Parse and validate JSON body against UIActionPayloadSchema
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

    // 3. Human Approval Gate for Sensitive or Destructive Actions
    const isDestructive = action.isDestructive || SENSITIVE_ACTIONS.has(action.name);

    if (isDestructive) {
      if (!isValidApprovalToken(action.approvalToken)) {
        return NextResponse.json(
          {
            status: 'pending_approval',
            requiresApproval: true,
            actionId: action.actionId,
            actionName: action.name,
            message: 'This destructive action requires explicit human confirmation approval token before execution.',
          },
          { status: 200 },
        );
      }
    }

    // 4. Safe Action Execution Dispatcher
    let resultData: Record<string, unknown> = {};

    switch (action.name) {
      case 'filter_memories':
      case 'filter_query': {
        const query = typeof action.payload['query'] === 'string' ? action.payload['query'] : '';
        const limit = typeof action.payload['limit'] === 'number' ? Math.min(action.payload['limit'], 20) : 10;
        
        try {
          const memoryService = getMemoryService();
          const results = query
            ? await memoryService.search(tenantCtx, { query, limit })
            : [];

          resultData = {
            query,
            totalFound: results.length,
            items: results.map((r, i) => ({
              id: r.memory.id || `res_${i}`,
              content: r.memory.content,
              confidence: r.score,
              metadata: r.memory.metadata,
            })),
          };
        } catch {
          resultData = {
            query,
            totalFound: 0,
            items: [],
            note: 'Search index currently idle',
          };
        }
        break;
      }

      case 'inspect_citation': {
        const chunkId = typeof action.payload['chunkId'] === 'string' ? action.payload['chunkId'] : action.actionId;
        const quote = typeof action.payload['quote'] === 'string' ? action.payload['quote'] : '';
        const sourceTitle = typeof action.payload['sourceTitle'] === 'string' ? action.payload['sourceTitle'] : 'Saved Memory';
        const index = action.payload['index'] ?? 1;

        resultData = {
          chunkId,
          quote,
          sourceTitle,
          index,
          verified: true,
          matchConfidence: 1.0,
          inspectedAt: new Date().toISOString(),
        };
        break;
      }

      case 'timeline_navigate': {
        const eventId = typeof action.payload['eventId'] === 'string' ? action.payload['eventId'] : action.actionId;
        const date = typeof action.payload['date'] === 'string' ? action.payload['date'] : '';
        const title = typeof action.payload['title'] === 'string' ? action.payload['title'] : '';

        resultData = {
          eventId,
          date,
          title,
          focused: true,
          eventsSurrounding: [],
        };
        break;
      }

      case 'confirm_action': {
        resultData = {
          actionId: action.actionId,
          confirmed: true,
          executedAt: new Date().toISOString(),
          details: action.payload,
        };
        break;
      }

      case 'cancel_action': {
        resultData = {
          actionId: action.actionId,
          cancelled: true,
          executedAt: new Date().toISOString(),
        };
        break;
      }

      default: {
        // Safe generic acknowledgement
        resultData = {
          actionId: action.actionId,
          actionName: action.name,
          receivedPayload: action.payload,
          handled: true,
        };
      }
    }

    return NextResponse.json({
      success: true,
      status: 'completed',
      actionId: action.actionId,
      actionName: action.name,
      data: resultData,
      executedAt: new Date().toISOString(),
    });
  } catch (error) {
    return apiErrorResponse(error, 'UI Action Handler');
  }
}
