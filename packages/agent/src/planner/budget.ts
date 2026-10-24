import {
  ExecutionBudget,
  ExecutionBudgetUsage,
  MAX_ALLOWED_STEPS,
} from './types';

export interface BudgetCheckResult {
  exceeded: boolean;
  reason?: 'step_limit' | 'token_limit' | 'time_limit' | 'cancelled';
  details?: string;
}

export class ExecutionBudgetTracker {
  private readonly budget: ExecutionBudget;
  private readonly usage: ExecutionBudgetUsage;

  constructor(budget: ExecutionBudget, initialUsage?: Partial<ExecutionBudgetUsage>) {
    // Hard cap step limit to MAX_ALLOWED_STEPS (10)
    const effectiveStepLimit = Math.min(budget.stepLimit, MAX_ALLOWED_STEPS);
    this.budget = {
      ...budget,
      stepLimit: effectiveStepLimit,
    };

    const now = Date.now();
    this.usage = {
      stepsExecuted: initialUsage?.stepsExecuted ?? 0,
      tokensUsed: initialUsage?.tokensUsed ?? 0,
      startedAt: initialUsage?.startedAt ?? now,
      elapsedMs: initialUsage?.elapsedMs ?? 0,
    };
  }

  checkBudget(): BudgetCheckResult {
    // 1. Cancellation check
    if (this.budget.cancellationToken?.isCancelled) {
      return {
        exceeded: true,
        reason: 'cancelled',
        details: 'Execution budget cancelled by cancellation token',
      };
    }

    // 2. Step limit check
    if (this.usage.stepsExecuted >= this.budget.stepLimit) {
      return {
        exceeded: true,
        reason: 'step_limit',
        details: `Step budget exceeded: executed ${this.usage.stepsExecuted} of maximum ${this.budget.stepLimit} steps`,
      };
    }

    // 3. Token limit check
    if (this.usage.tokensUsed >= this.budget.tokenLimit) {
      return {
        exceeded: true,
        reason: 'token_limit',
        details: `Token budget exceeded: used ${this.usage.tokensUsed} of maximum ${this.budget.tokenLimit} tokens`,
      };
    }

    // 4. Time limit check
    const now = Date.now();
    const elapsed = now - this.usage.startedAt;
    this.usage.elapsedMs = elapsed;

    if (elapsed >= this.budget.timeBudgetMs) {
      return {
        exceeded: true,
        reason: 'time_limit',
        details: `Time budget exceeded: elapsed ${elapsed}ms exceeded budget of ${this.budget.timeBudgetMs}ms`,
      };
    }

    return { exceeded: false };
  }

  recordStep(tokensUsed = 0): void {
    this.usage.stepsExecuted += 1;
    this.usage.tokensUsed += tokensUsed;
    this.usage.elapsedMs = Date.now() - this.usage.startedAt;
  }

  recordTokens(tokens: number): void {
    this.usage.tokensUsed += tokens;
  }

  getUsage(): ExecutionBudgetUsage {
    this.usage.elapsedMs = Date.now() - this.usage.startedAt;
    return { ...this.usage };
  }

  getBudget(): ExecutionBudget {
    return { ...this.budget };
  }
}
