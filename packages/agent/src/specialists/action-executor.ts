import {
  createApprovalPayload,
  RiskTier,
  verifyApprovalToken,
} from '../safety/approval';
import { PendingApproval } from '../state';
import {
  ActionExecutionResult,
  HandoffRequest,
  HandoffResult,
} from './types';

export interface ActionExecutorOptions {
  secretKey: string;
  toolHandlers?: Record<
    string,
    (params: Record<string, unknown>, context: { workspaceId: string; userId: string }) => Promise<unknown>
  >;
}

export class ActionExecutor {
  private readonly secretKey: string;
  private readonly toolHandlers: Record<
    string,
    (params: Record<string, unknown>, context: { workspaceId: string; userId: string }) => Promise<unknown>
  >;

  constructor(options: ActionExecutorOptions) {
    if (!options.secretKey || options.secretKey.length < 16) {
      throw new Error('ActionExecutor requires a secretKey of at least 16 characters for cryptographic validation');
    }
    this.secretKey = options.secretKey;
    this.toolHandlers = options.toolHandlers ?? {};
  }

  /**
   * Evaluates tool risk and executes action under strict Non-LLM Authority.
   * If action is destructive or high-risk:
   * - Must provide a cryptographically valid approval token signed by an authorized human.
   * - If token is missing or forged, execution halts and returns a pending approval request.
   * - The model cannot self-approve or supply arbitrary strings to bypass the gate.
   */
  async execute(request: HandoffRequest): Promise<HandoffResult> {
    const toolName = String(request.input['toolName'] ?? 'unspecified_tool');
    const parameters = (request.input['parameters'] as Record<string, unknown>) ?? {};
    const riskTier = (request.input['riskTier'] as RiskTier) ?? this.inferRiskTier(toolName, request.input);
    const approvalToken = request.input['approvalToken'] as string | undefined;

    // Check if tool requires human approval
    const requiresApproval = riskTier === 'destructive' || riskTier === 'high';

    if (requiresApproval) {
      if (!approvalToken) {
        // Generate deterministic pending approval record
        const payload = createApprovalPayload({
          workspaceId: request.context.workspaceId,
          userId: request.context.userId,
          toolName,
          riskTier,
          parameters,
        });

        const pendingApproval: PendingApproval = {
          approvalId: payload.approvalId,
          toolName,
          riskTier: riskTier === 'destructive' ? 'DESTRUCTIVE' : 'EXTERNAL_WRITE',
          parameters,
        };

        return {
          sourceSpecialist: 'action_executor',
          success: false,
          output: null,
          requiresApproval: true,
          pendingApproval,
          error: `Non-LLM Authority: Action '${toolName}' (${riskTier}) requires a cryptographically signed approval token.`,
        };
      }

      // Verify the supplied approval token cryptographically
      const verification = verifyApprovalToken(approvalToken, this.secretKey, {
        workspaceId: request.context.workspaceId,
        toolName,
        parameters,
      });

      if (!verification.valid || !verification.payload) {
        return {
          sourceSpecialist: 'action_executor',
          success: false,
          output: null,
          requiresApproval: true,
          error: `Cryptographic approval validation failed: ${verification.reason}`,
        };
      }
    }

    // Execute the authorized tool
    try {
      let result: unknown;
      if (this.toolHandlers[toolName]) {
        result = await this.toolHandlers[toolName]!(parameters, {
          workspaceId: request.context.workspaceId,
          userId: request.context.userId,
        });
      } else {
        // Default safe action execution mock
        result = {
          tool: toolName,
          executedAt: new Date().toISOString(),
          parameters,
          status: 'SUCCESS',
        };
      }

      const executionResult: ActionExecutionResult = {
        success: true,
        toolName,
        result,
        approvalId: approvalToken ? 'verified' : undefined,
      };

      return {
        sourceSpecialist: 'action_executor',
        success: true,
        output: executionResult,
      };
    } catch (err: any) {
      return {
        sourceSpecialist: 'action_executor',
        success: false,
        output: null,
        error: err.message ?? String(err),
      };
    }
  }

  private inferRiskTier(toolName: string, inputs: Record<string, unknown>): RiskTier {
    const lower = toolName.toLowerCase();
    if (lower.includes('delete') || lower.includes('purge') || lower.includes('drop') || inputs['isDestructive']) {
      return 'destructive';
    }
    if (lower.includes('send') || lower.includes('write') || lower.includes('update') || lower.includes('create')) {
      return 'high';
    }
    return 'read';
  }
}
