import { describe, expect, it } from 'bun:test';
import { classifyUIAction } from '../src/lib/ui-action-policy';

describe('UI action execution policy', () => {
  it('allows only the registered memory-search handlers', () => {
    expect(classifyUIAction({ name: 'filter_memories' })).toEqual({
      kind: 'memory_search',
    });
    expect(classifyUIAction({ name: 'filter_query' })).toEqual({
      kind: 'memory_search',
    });
  });

  it('does not treat token-shaped caller input as authorization', () => {
    const tokenShapedValues = [
      'appr_' + 'a'.repeat(24),
      'token_' + 'b'.repeat(24),
      'c'.repeat(64),
    ];

    for (const approvalToken of tokenShapedValues) {
      const policy = classifyUIAction({
        name: 'purge_workspace',
        isDestructive: false,
        approvalToken,
      });
      expect(policy.kind).toBe('unavailable');
      if (policy.kind === 'unavailable') {
        expect(policy.code).toBe('ACTION_EXECUTOR_NOT_IMPLEMENTED');
      }
    }
  });

  it('fails closed when callers mark any action destructive', () => {
    const policy = classifyUIAction({
      name: 'unknown_external_action',
      isDestructive: true,
    });
    expect(policy.kind).toBe('unavailable');
    if (policy.kind === 'unavailable') {
      expect(policy.code).toBe('ACTION_EXECUTOR_NOT_IMPLEMENTED');
    }
  });

  it('does not fabricate citation verification', () => {
    const policy = classifyUIAction({ name: 'inspect_citation' });
    expect(policy.kind).toBe('unavailable');
    if (policy.kind === 'unavailable') {
      expect(policy.code).toBe('CITATION_VERIFICATION_UNAVAILABLE');
    }
  });

  it('does not claim generic acknowledgement actions completed', () => {
    for (const name of ['confirm_action', 'cancel_action', 'timeline_navigate', 'unknown']) {
      const policy = classifyUIAction({ name });
      expect(policy.kind).toBe('unavailable');
      if (policy.kind === 'unavailable') {
        expect(policy.code).toBe('UI_ACTION_HANDLER_NOT_IMPLEMENTED');
      }
    }
  });
});
