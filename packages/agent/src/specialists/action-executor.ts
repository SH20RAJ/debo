import { createApprovalPayload } from '../safety/approval';
import type { RiskTier } from '../safety/approval';
import type { PendingApproval } from '../state';
import {
  ActionExecutionResult,
  HandoffRequest,
  HandoffResult,
} from './types';

type ActionHandler = (
  params: Record<string, unknown>,
  context: { workspaceId: string; userId: string },
) => Promise<unknown>;

export interface ActionAuthorizationRequest {
  toolName: string;
  riskTier: RiskTier;
  parameters: Record<string, unknown>;
  workspaceId: string;
  userId: string;
}

export interface ActionExecutorOptions {
  /**
   * Kept for constructor compatibility. A signed token alone is deliberately not
   * accepted as authorization; durable approval issuance and one-time consumption
   * are not implemented in this runtime.
   */
  secretKey: string;
  toolHandlers?: Record<string, ActionHandler>;
  /** Server-owned risk metadata. Values from HandoffRequest.input are never trusted. */
  toolRiskTiers?: Record<string, RiskTier>;
  /** Must resolve canonical user/workspace permissions; never pass this through model input. */
  authorizeAction?: (request: ActionAuthorizationRequest) => boolean | Promise<boolean>;
}

const MAX_PARAMETERS_JSON_LENGTH = 256_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function containsUnsafeKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsUnsafeKeys);
  }
  if (!isPlainRecord(value)) {
    return false;
  }

  return Object.entries(value).some(([key, nested]) =>
    key === '__proto__' ||
    key === 'prototype' ||
    key === 'constructor' ||
    containsUnsafeKeys(nested)
  );
}

function isRiskTier(value: unknown): value is RiskTier {
  return value === 'read' || value === 'low' || value === 'high' || value === 'destructive';
}

function cloneJsonRecord(value: Record<string, unknown>): Record<string, unknown> | null {
  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string' || serialized.length > MAX_PARAMETERS_JSON_LENGTH) {
      return null;
    }

    const clone: unknown = JSON.parse(serialized);
    return isPlainRecord(clone) && !containsUnsafeKeys(clone) ? clone : null;
  } catch {
    return null;
  }
}

/**
 * Executes only explicitly registered, server-classified read handlers after a
 * host-provided authorization check. Write-capable actions stay disabled until
 * durable approval and idempotent execution are implemented.
 */
export class ActionExecutor {
  private readonly toolHandlers: Readonly<Record<string, ActionHandler>>;
  private readonly toolRiskTiers: Readonly<Record<string, RiskTier>>;
  private readonly authorizeAction: ActionExecutorOptions['authorizeAction'];

  constructor(options: ActionExecutorOptions) {
    if (typeof options.secretKey !== 'string' || options.secretKey.length < 16) {
      throw new Error('ActionExecutor requires a secretKey of at least 16 characters');
    }

    // Copy and freeze configuration so a request cannot mutate the trusted registry.
    this.toolHandlers = Object.freeze({ ...(options.toolHandlers ?? {}) });
    this.toolRiskTiers = Object.freeze({ ...(options.toolRiskTiers ?? {}) });
    this.authorizeAction = options.authorizeAction;
  }

  async execute(request: HandoffRequest): Promise<HandoffResult> {
    const rawToolName = request.input?.['toolName'];
    if (typeof rawToolName !== 'string') {
      return this.failure('Action request must include a valid tool name.');
    }

    const toolName = rawToolName.trim();
    if (!toolName || toolName.length > 128) {
      return this.failure('Action request must include a non-empty tool name no longer than 128 characters.');
    }

    const hasParameters = Object.prototype.hasOwnProperty.call(request.input, 'parameters');
    const rawParameters = hasParameters ? request.input['parameters'] : {};
    if (!isPlainRecord(rawParameters)) {
      return this.failure('Action parameters must be a plain JSON object.');
    }

    const parameters = cloneJsonRecord(rawParameters);
    if (!parameters) {
      return this.failure(
        'Action parameters must be JSON-serializable, safe-keyed, and no larger than 256 KB.',
      );
    }

    const workspaceId = request.context?.workspaceId;
    const userId = request.context?.userId;
    if (
      typeof workspaceId !== 'string' ||
      !workspaceId.trim() ||
      typeof userId !== 'string' ||
      !userId.trim()
    ) {
      return this.failure('Action execution requires an authenticated workspace and user context.');
    }

    // Own-property checks prevent inherited names such as "toString" from being
    // mistaken for registered handlers or trusted risk metadata.
    const handler = Object.prototype.hasOwnProperty.call(this.toolHandlers, toolName)
      ? this.toolHandlers[toolName]
      : undefined;
    if (typeof handler !== 'function') {
      return this.failure(`No registered server-side handler exists for tool '${toolName}'.`);
    }

    const riskTier = Object.prototype.hasOwnProperty.call(this.toolRiskTiers, toolName)
      ? this.toolRiskTiers[toolName]
      : undefined;
    if (!isRiskTier(riskTier)) {
      return this.failure(
        `No trusted server-side risk tier is registered for tool '${toolName}'; action was not executed.`,
      );
    }

    // Never let caller/model input lower risk. Until the durable approval record,
    // atomic one-time consumer, and idempotent executor exist, no write tier runs.
    if (riskTier !== 'read') {
      if (riskTier === 'high' || riskTier === 'destructive') {
        const payload = createApprovalPayload({
          workspaceId,
          userId,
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

        return this.failure(
          `Action '${toolName}' requires human approval, but durable server-owned approval issuance and atomic one-time consumption are not configured; the action was not executed.`,
          true,
          pendingApproval,
        );
      }

      return this.failure(
        `Write-capable action '${toolName}' is disabled until an idempotent executor and durable audit path are configured.`,
      );
    }

    const authorizeAction = this.authorizeAction;
    if (!authorizeAction) {
      return this.failure(
        `No server-side authorization policy is configured for read tool '${toolName}'; action was not executed.`,
      );
    }

    const authorizationParameters = cloneJsonRecord(parameters);
    const executionParameters = cloneJsonRecord(parameters);
    if (!authorizationParameters || !executionParameters) {
      return this.failure('Action parameters could not be safely isolated for authorization and execution.');
    }

    let authorized = false;
    try {
      authorized = await authorizeAction({
        toolName,
        riskTier,
        parameters: authorizationParameters,
        workspaceId,
        userId,
      });
    } catch {
      return this.failure('Server-side authorization could not be completed; action was not executed.');
    }

    if (authorized !== true) {
      return this.failure(`Server-side authorization denied tool '${toolName}'.`);
    }

    try {
      const result = await handler(executionParameters, { workspaceId, userId });
      const executionResult: ActionExecutionResult = {
        success: true,
        toolName,
        result,
      };

      return {
        sourceSpecialist: 'action_executor',
        success: true,
        output: executionResult,
      };
    } catch {
      return this.failure(
        `The registered handler for tool '${toolName}' failed; no successful completion was reported.`,
      );
    }
  }

  private failure(
    error: string,
    requiresApproval = false,
    pendingApproval?: PendingApproval,
  ): HandoffResult {
    return {
      sourceSpecialist: 'action_executor',
      success: false,
      output: null,
      ...(requiresApproval ? { requiresApproval: true } : {}),
      ...(pendingApproval ? { pendingApproval } : {}),
      error,
    };
  }
}
