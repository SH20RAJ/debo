import {
  createApprovalPayload,
  verifyApprovalToken,
  type RiskTier,
} from '../safety/approval';
import type { PendingApproval } from '../state';
import type {
  ActionExecutionResult,
  HandoffRequest,
  HandoffResult,
} from './types';

type ToolHandler = (
  params: Record<string, unknown>,
  context: { workspaceId: string; userId: string },
) => Promise<unknown>;

export interface ActionExecutorOptions {
  secretKey: string;
  /** Only server-registered handlers can execute. Missing handlers fail closed. */
  toolHandlers?: Record<string, ToolHandler>;
  /** Trusted server-side classifications; request.input.riskTier is never authoritative. */
  toolRiskTiers?: Record<string, RiskTier>;
}

const RISK_ORDER: Record<RiskTier, number> = {
  read: 0,
  low: 1,
  high: 2,
  destructive: 3,
};

export class ActionExecutor {
  private readonly secretKey: string;
  private readonly toolHandlers: Record<string, ToolHandler>;
  private readonly toolRiskTiers: Record<string, RiskTier>;

  constructor(options: ActionExecutorOptions) {
    if (!options.secretKey || options.secretKey.length < 16) {
      throw new Error(
        'ActionExecutor requires a secretKey of at least 16 characters.',
      );
    }
    this.secretKey = options.secretKey;
    this.toolHandlers = options.toolHandlers ?? {};
    this.toolRiskTiers = options.toolRiskTiers ?? {};
  }

  /**
   * Executes only a server-registered handler. Risk is resolved from trusted
   * server configuration and conservative tool-name rules, never from the
   * model/caller-supplied riskTier or isDestructive fields.
   */
  async execute(request: HandoffRequest): Promise<HandoffResult> {
    const rawToolName = request.input['toolName'];
    const toolName = typeof rawToolName === 'string' ? rawToolName.trim() : '';
    if (!toolName) {
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        error: 'Missing or invalid tool name. No action was performed.',
      };
    }

    const rawParameters = request.input['parameters'];
    if (
      rawParameters !== undefined &&
      (rawParameters === null || typeof rawParameters !== 'object' || Array.isArray(rawParameters))
    ) {
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        error: 'Invalid tool parameters; expected a JSON object. No action was performed.',
      };
    }
    const parameters = (rawParameters ?? {}) as Record<string, unknown>;

    const handler = this.toolHandlers[toolName];
    if (typeof handler !== 'function') {
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        error: `No registered executor for tool '${toolName}'. No action was performed.`,
      };
    }

    const riskTier = this.resolveRiskTier(toolName);
    const rawApprovalToken = request.input['approvalToken'];
    if (rawApprovalToken !== undefined && typeof rawApprovalToken !== 'string') {
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        requiresApproval: true,
        error: 'Approval verification failed: invalid token type.',
      };
    }
    const approvalToken = rawApprovalToken as string | undefined;
    const requiresApproval = riskTier === 'destructive' || riskTier === 'high';

    if (requiresApproval) {
      if (!approvalToken) {
        const payload = createApprovalPayload({
          workspaceId: request.context.workspaceId,
          userId: request.context.userId,
          toolName,
          riskTier,
          parameters,
        });

        const pendingRiskTier: PendingApproval['riskTier'] =
          riskTier === 'destructive' ? 'DESTRUCTIVE' : 'EXTERNAL_WRITE';
        const pendingApproval: PendingApproval = {
          approvalId: payload.approvalId,
          toolName,
          riskTier: pendingRiskTier,
          parameters,
        };

        return {
          sourceSpecialist: 'action_executor',
          success: false,
          output: null,
          requiresApproval: true,
          pendingApproval,
          error: `Action '${toolName}' (${riskTier}) requires a signed human approval token.`,
        };
      }

      const approvalId = request.input['approvalId'];
      if (typeof approvalId !== 'string' || !approvalId) {
        return {
          sourceSpecialist: 'action_executor',
          success: false,
          output: null,
          requiresApproval: true,
          error: 'Approval verification failed: missing pending approval ID.',
        };
      }

      const verification = verifyApprovalToken(approvalToken, this.secretKey, {
        workspaceId: request.context.workspaceId,
        userId: request.context.userId,
        approvalId,
        toolName,
        riskTier,
        parameters,
      });

      if (!verification.valid || !verification.payload) {
        return {
          sourceSpecialist: 'action_executor',
          success: false,
          output: null,
          requiresApproval: true,
          error: `Approval validation failed: ${verification.reason ?? 'invalid token'}`,
        };
      }
    }

    try {
      const result = await handler(parameters, {
        workspaceId: request.context.workspaceId,
        userId: request.context.userId,
      });

      const executionResult: ActionExecutionResult = {
        success: true,
        toolName,
        result,
        approvalId: approvalToken ? (request.input['approvalId'] as string) : undefined,
      };

      return {
        sourceSpecialist: 'action_executor',
        success: true,
        output: executionResult,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        error: message,
      };
    }
  }

  private resolveRiskTier(toolName: string): RiskTier {
    const inferred = this.inferRiskTier(toolName);
    const configured = this.toolRiskTiers[toolName];

    // Unknown tools default to high risk unless explicitly classified by trusted server config.
    if (!inferred) {
      return configured ?? 'high';
    }
    if (!configured) {
      return inferred;
    }
    return RISK_ORDER[inferred] >= RISK_ORDER[configured] ? inferred : configured;
  }

  private inferRiskTier(toolName: string): RiskTier | undefined {
    const lower = toolName.toLowerCase();

    const destructiveTerms = [
      'delete',
      'purge',
      'drop',
      'destroy',
      'remove',
      'erase',
      'wipe',
      'terminate',
      'revoke',
      'reset',
    ];
    if (destructiveTerms.some(term => lower.includes(term))) {
      return 'destructive';
    }

    const highRiskTerms = [
      'send',
      'write',
      'update',
      'create',
      'modify',
      'set',
      'post',
      'put',
      'patch',
      'execute',
      'run',
      'commit',
      'publish',
      'invite',
      'grant',
      'transfer',
      'charge',
      'pay',
      'upload',
      'sync',
    ];
    if (highRiskTerms.some(term => lower.includes(term))) {
      return 'high';
    }

    const readOnlyPrefixes = [
      'get',
      'list',
      'search',
      'read',
      'fetch',
      'recall',
      'inspect',
      'describe',
      'health',
      'profile',
      'find',
      'query',
      'lookup',
    ];
    const separators = ['_', ':', '.', '/', '-'];
    if (
      readOnlyPrefixes.some(
        prefix =>
          lower === prefix ||
          separators.some(separator => lower.startsWith(`${prefix}${separator}`)),
      )
    ) {
      return 'read';
    }
    return undefined;
  }
}
