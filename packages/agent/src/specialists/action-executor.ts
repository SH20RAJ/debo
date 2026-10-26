import { types as utilTypes } from 'node:util';
import { canonicalizeApprovalParameters, type RiskTier } from '../safety/approval';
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

const MAX_PARAMETERS_JSON_BYTES = 256 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (
    value === null ||
    typeof value !== 'object' ||
    utilTypes.isProxy(value) ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

interface OwnDataProperty {
  ok: boolean;
  present: boolean;
  value?: unknown;
}

/** Read an own data property without invoking getters or proxy traps. */
function readOwnDataProperty(record: unknown, key: string): OwnDataProperty {
  if (!isPlainRecord(record)) return { ok: false, present: false };

  let descriptor: PropertyDescriptor | undefined;
  try {
    descriptor = Object.getOwnPropertyDescriptor(record, key);
  } catch {
    return { ok: false, present: false };
  }
  if (!descriptor) return { ok: true, present: false };
  if (!Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
    return { ok: false, present: true };
  }
  return { ok: true, present: true, value: descriptor.value };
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
    // Validate and bound the original object before materializing JSON. JSON.stringify
    // first can invoke getters/toJSON hooks and allocate large copies before a size check.
    const serialized = canonicalizeApprovalParameters(value);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_PARAMETERS_JSON_BYTES) return null;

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
    const inputField = readOwnDataProperty(request, 'input');
    const contextField = readOwnDataProperty(request, 'context');
    if (!inputField.ok || !inputField.present || !contextField.ok || !contextField.present) {
      return this.failure('Action request must contain safe, own input and context records.');
    }

    const input = inputField.value;
    if (!isPlainRecord(input)) {
      return this.failure('Action request input must be a plain JSON object.');
    }

    const toolNameField = readOwnDataProperty(input, 'toolName');
    if (!toolNameField.ok || !toolNameField.present || typeof toolNameField.value !== 'string') {
      return this.failure('Action request must include a valid tool name.');
    }

    const toolName = toolNameField.value.trim();
    if (!toolName || toolName.length > 128) {
      return this.failure('Action request must include a non-empty tool name no longer than 128 characters.');
    }

    const parametersField = readOwnDataProperty(input, 'parameters');
    if (!parametersField.ok) {
      return this.failure('Action parameters must be an own data property.');
    }
    const rawParameters = parametersField.present ? parametersField.value : {};
    if (!isPlainRecord(rawParameters)) {
      return this.failure('Action parameters must be a plain JSON object.');
    }

    const parameters = cloneJsonRecord(rawParameters);
    if (!parameters) {
      return this.failure(
        'Action parameters must be JSON-serializable, safe-keyed, and no larger than 256 KB.',
      );
    }

    const workspaceField = readOwnDataProperty(contextField.value, 'workspaceId');
    const userField = readOwnDataProperty(contextField.value, 'userId');
    if (
      !workspaceField.ok ||
      !workspaceField.present ||
      !userField.ok ||
      !userField.present
    ) {
      return this.failure('Action execution requires a safe, authenticated workspace and user context.');
    }

    const workspaceId = workspaceField.value;
    const userId = userField.value;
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

    // Caller/model input cannot lower risk. Until durable approval issuance,
    // atomic one-time consumption, and idempotent execution exist, no write tier runs.
    if (riskTier !== 'read') {
      if (riskTier === 'high' || riskTier === 'destructive') {
        return this.failure(
          `Action '${toolName}' requires human approval, but durable server-owned approval issuance, atomic one-time consumption, and idempotent execution are not configured; the action was not executed.`,
          true,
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

  private failure(error: string, requiresApproval = false): HandoffResult {
    return {
      sourceSpecialist: 'action_executor',
      success: false,
      output: null,
      ...(requiresApproval ? { requiresApproval: true } : {}),
      error,
    };
  }
}
