import { NextResponse } from 'next/server';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { getMemoryService } from '@/lib/memory';
import { UIActionPayloadSchema, UIActionEvent } from '@debo/ui';
import { DeboError } from '@debo/types';
import { verifyApprovalToken } from '@debo/agent';

const SENSITIVE_ACTIONS = new Set([
  'purge_memories',
  'purge_workspace',
  'delete_account',
  'destructive_confirm',
]);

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

    // 3. Human Approval Gate for Sensitive or Destructive Actions.
    // A token prefix is not proof of approval: verify HMAC, expiry, tenant, user,
    // action, risk tier, and exact parameters before considering the request approved.
    const isDestructive = action.isDestructive || SENSITIVE_ACTIONS.has(action.name);

    if (isDestructive) {
      if (!action.approvalToken) {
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

      const approvalSecret = process.env.DEBO_APPROVAL_SECRET;
      if (!approvalSecret || approvalSecret.length < 32) {
        return NextResponse.json(
          {
            error: 'Destructive action execution is disabled because DEBO_APPROVAL_SECRET is not configured.',
            code: 'APPROVAL_NOT_CONFIGURED',
          },
          { status: 503 },
        );
      }

      const verification = verifyApprovalToken(action.approvalToken, approvalSecret, {
        workspaceId: tenantCtx.workspaceId,
        userId: tenantCtx.userId,
        toolName: action.name,
        riskTier: 'destructive',
        parameters: action.payload,
      });

      if (
        !verification.valid ||
        !verification.payload ||
        verification.payload.approvalId !== action.actionId
      ) {
        return NextResponse.json(
          { error: 'Approval token is invalid, expired, or does not match this action.', code: 'INVALID_APPROVAL_TOKEN' },
          { status: 403 },
        );
      }

      // Sensitive action handlers are not implemented yet. Never report a
      // generic acknowledgement as successful destructive execution.
      return NextResponse.json(
        {
          success: false,
          status: 'not_implemented',
          actionId: action.actionId,
          actionName: action.name,
          error: 'Approval verified, but no server-side executor is registered. No action was executed.',
          code: 'ACTION_NOT_IMPLEMENTED',
        },
        { status: 501 },
      );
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
          // Provider failure is not an empty search result. Fail closed so callers
          // cannot mistake an outage for an authoritative statement that no memories exist.
          return NextResponse.json(
            {
              success: false,
              status: 'unavailable',
              actionId: action.actionId,
              actionName: action.name,
              error: 'Memory search is temporarily unavailable; no result set was returned.',
              code: 'MEMORY_PROVIDER_UNAVAILABLE',
            },
            { status: 503 },
          );
        }
        break;
      }

      case 'inspect_citation': {
        // No canonical source resolver is wired into this route yet. Never manufacture
        // verified=true or a perfect confidence score from caller-supplied quote text.
        return NextResponse.json(
          {
            success: false,
            status: 'not_implemented',
            actionId: action.actionId,
            actionName: action.name,
            error: 'Citation verification is unavailable until a canonical source resolver is configured.',
            code: 'CITATION_VERIFICATION_NOT_IMPLEMENTED',
          },
          { status: 501 },
        );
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
