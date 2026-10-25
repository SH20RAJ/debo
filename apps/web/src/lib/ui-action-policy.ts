/**
 * Server-side policy for generative UI action proposals.
 *
 * A caller-provided approval token is deliberately not authorization. Actions that
 * mutate data stay disabled until a server-owned approval record is verified and
 * a registered executor is available.
 */
export interface UIActionPolicyInput {
  name: string;
  isDestructive?: boolean;
  approvalToken?: string;
}

export type UIActionPolicy =
  | { kind: 'memory_search' }
  | {
      kind: 'unavailable';
      code:
        | 'ACTION_EXECUTOR_NOT_IMPLEMENTED'
        | 'CITATION_VERIFICATION_UNAVAILABLE'
        | 'UI_ACTION_HANDLER_NOT_IMPLEMENTED';
      message: string;
    };

const SENSITIVE_ACTIONS = new Set([
  'purge_memories',
  'purge_workspace',
  'delete_account',
  'destructive_confirm',
]);

export function classifyUIAction(action: UIActionPolicyInput): UIActionPolicy {
  // Intentionally do not inspect action.approvalToken: token shape is not proof
  // of a server-issued, user-bound, cryptographically verified approval.
  if (action.isDestructive === true || SENSITIVE_ACTIONS.has(action.name)) {
    return {
      kind: 'unavailable',
      code: 'ACTION_EXECUTOR_NOT_IMPLEMENTED',
      message:
        'This action is disabled until a server-owned approval record is verified and a real action executor is registered.',
    };
  }

  if (action.name === 'inspect_citation') {
    return {
      kind: 'unavailable',
      code: 'CITATION_VERIFICATION_UNAVAILABLE',
      message:
        'Citation inspection is disabled until the canonical source can be checked.',
    };
  }

  if (action.name === 'filter_memories' || action.name === 'filter_query') {
    return { kind: 'memory_search' };
  }

  return {
    kind: 'unavailable',
    code: 'UI_ACTION_HANDLER_NOT_IMPLEMENTED',
    message: 'No server-side handler is registered for this UI action.',
  };
}
