export type PlanStepStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'interrupted';

export interface PlanStep {
  id: string;
  title: string;
  toolName: string;
  inputs: Record<string, unknown>;
  status: PlanStepStatus;
  output?: unknown;
  error?: string;
}

export interface ExecutionBudget {
  stepLimit: number; // max 10
  tokenLimit: number;
  timeBudgetMs: number;
  cancellationToken?: { isCancelled: boolean };
}

export interface ExecutionBudgetUsage {
  stepsExecuted: number;
  tokensUsed: number;
  startedAt: number;
  elapsedMs: number;
}

export interface PlannerState {
  threadId: string;
  workspaceId: string;
  userId: string;
  goal: string;
  goals: string[];
  steps: PlanStep[];
  stepList?: PlanStep[]; // getter/alias for step list
  currentStepIndex: number;
  budget: ExecutionBudget;
  budgetUsage: ExecutionBudgetUsage;
  isHalted: boolean;
  haltReason?:
    | 'budget_exceeded'
    | 'cancelled'
    | 'step_failed'
    | 'approval_required'
    | 'completed';
  error?: string;
  finalResult?: unknown;
}

export const MAX_ALLOWED_STEPS = 10;
export const DEFAULT_STEP_LIMIT = 10;
export const DEFAULT_TOKEN_LIMIT = 50_000;
export const DEFAULT_TIME_BUDGET_MS = 60_000; // 60 seconds

export function createDefaultExecutionBudget(
  overrides?: Partial<ExecutionBudget>,
): ExecutionBudget {
  const stepLimit = Math.min(
    overrides?.stepLimit ?? DEFAULT_STEP_LIMIT,
    MAX_ALLOWED_STEPS,
  );

  return {
    stepLimit: Math.max(1, stepLimit),
    tokenLimit: overrides?.tokenLimit ?? DEFAULT_TOKEN_LIMIT,
    timeBudgetMs: overrides?.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS,
    cancellationToken: overrides?.cancellationToken,
  };
}

export function createInitialPlannerState(params: {
  threadId?: string;
  workspaceId: string;
  userId: string;
  goal: string;
  goals?: string[];
  steps?: PlanStep[];
  budget?: Partial<ExecutionBudget>;
}): PlannerState {
  const now = Date.now();
  const goals = params.goals ?? [params.goal];
  const steps = params.steps ?? [];

  return {
    threadId: params.threadId ?? `th_plan_${crypto.randomUUID().replace(/-/g, '')}`,
    workspaceId: params.workspaceId,
    userId: params.userId,
    goal: params.goal,
    goals,
    steps,
    stepList: steps,
    currentStepIndex: 0,
    budget: createDefaultExecutionBudget(params.budget),
    budgetUsage: {
      stepsExecuted: 0,
      tokensUsed: 0,
      startedAt: now,
      elapsedMs: 0,
    },
    isHalted: false,
    haltReason: undefined,
  };
}
