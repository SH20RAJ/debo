import { AgentCheckpointer } from '../checkpointer';
import { AgentState } from '../state';
import { ExecutionBudgetTracker } from './budget';
import { decomposeGoal } from './decompose';
import {
  PlannerState,
  PlanStep,
} from './types';

export interface StepExecutionResult {
  output?: unknown;
  error?: string;
  interrupted?: boolean;
  tokensUsed?: number;
}

export type StepExecutor = (
  step: PlanStep,
  state: PlannerState,
) => Promise<StepExecutionResult>;

export interface PlannerNodeOptions {
  checkpointer?: AgentCheckpointer;
  stepExecutor?: StepExecutor;
  decomposer?: (goal: string) => PlanStep[];
  tokensPerStep?: number;
}

/**
 * Default step executor simulating standard specialist tool dispatch
 */
export const defaultStepExecutor: StepExecutor = async (
  step: PlanStep,
): Promise<StepExecutionResult> => {
  if (step.toolName === 'delete_resource' && step.inputs['isDestructive']) {
    return {
      interrupted: true,
      error: 'Destructive operation requires cryptographic human approval',
    };
  }

  return {
    output: `Executed step '${step.title}' via tool '${step.toolName}' successfully.`,
    tokensUsed: 150,
  };
};

/**
 * Creates a checkpoint-aware planner node.
 * Decomposes user goal, manages step-by-step execution, and halts if budget exceeded or cancelled.
 */
export function createPlannerNode(options: PlannerNodeOptions = {}) {
  const checkpointer = options.checkpointer;
  const stepExecutor = options.stepExecutor ?? defaultStepExecutor;
  const decomposer = options.decomposer ?? decomposeGoal;
  const tokensPerStep = options.tokensPerStep ?? 100;

  return async function plannerNode(state: PlannerState): Promise<PlannerState> {
    const currentState: PlannerState = {
      ...state,
      steps: [...state.steps],
      goals: [...state.goals],
      budgetUsage: { ...state.budgetUsage },
    };

    // If already halted, return immediately
    if (currentState.isHalted) {
      return currentState;
    }

    // 1. Initial Goal Decomposition if steps list is empty
    if (currentState.steps.length === 0) {
      const generatedSteps = decomposer(currentState.goal);
      currentState.steps = generatedSteps;
      currentState.stepList = generatedSteps;

      if (checkpointer) {
        await savePlannerCheckpoint(checkpointer, currentState);
      }
    }

    // 2. Budget & Cancellation Evaluation
    const tracker = new ExecutionBudgetTracker(
      currentState.budget,
      currentState.budgetUsage,
    );

    const budgetCheck = tracker.checkBudget();
    if (budgetCheck.exceeded) {
      currentState.isHalted = true;
      currentState.haltReason =
        budgetCheck.reason === 'cancelled' ? 'cancelled' : 'budget_exceeded';
      currentState.error = budgetCheck.details;
      currentState.budgetUsage = tracker.getUsage();

      if (checkpointer) {
        await savePlannerCheckpoint(checkpointer, currentState);
      }
      return currentState;
    }

    // 3. Check if all steps have already completed
    if (currentState.currentStepIndex >= currentState.steps.length) {
      currentState.isHalted = true;
      currentState.haltReason = 'completed';
      currentState.budgetUsage = tracker.getUsage();

      if (checkpointer) {
        await savePlannerCheckpoint(checkpointer, currentState);
      }
      return currentState;
    }

    // 4. Retrieve and execute the current plan step
    const stepIndex = currentState.currentStepIndex;
    const step = { ...currentState.steps[stepIndex]! };
    step.status = 'running';
    currentState.steps[stepIndex] = step;
    currentState.stepList = currentState.steps;

    try {
      const execResult = await stepExecutor(step, currentState);

      if (execResult.interrupted) {
        step.status = 'interrupted';
        step.error = execResult.error;
        currentState.isHalted = true;
        currentState.haltReason = 'approval_required';
      } else if (execResult.error) {
        step.status = 'failed';
        step.error = execResult.error;
        currentState.isHalted = true;
        currentState.haltReason = 'step_failed';
        currentState.error = execResult.error;
      } else {
        step.status = 'completed';
        step.output = execResult.output;
        currentState.currentStepIndex += 1;
      }

      tracker.recordStep(execResult.tokensUsed ?? tokensPerStep);
    } catch (err: any) {
      step.status = 'failed';
      step.error = err.message ?? String(err);
      currentState.isHalted = true;
      currentState.haltReason = 'step_failed';
      currentState.error = step.error;
      tracker.recordStep(tokensPerStep);
    }

    currentState.steps[stepIndex] = step;
    currentState.stepList = currentState.steps;
    currentState.budgetUsage = tracker.getUsage();

    // Check completion condition
    if (currentState.currentStepIndex >= currentState.steps.length && !currentState.isHalted) {
      currentState.isHalted = true;
      currentState.haltReason = 'completed';
      currentState.finalResult = currentState.steps.map(s => ({
        id: s.id,
        title: s.title,
        output: s.output,
      }));
    }

    if (checkpointer) {
      await savePlannerCheckpoint(checkpointer, currentState);
    }

    return currentState;
  };
}

/**
 * Helper to adapt PlannerState into AgentCheckpointer format
 */
async function savePlannerCheckpoint(
  checkpointer: AgentCheckpointer,
  state: PlannerState,
): Promise<void> {
  const agentStateSnapshot: AgentState = {
    threadId: state.threadId,
    workspaceId: state.workspaceId,
    userId: state.userId,
    messages: [
      {
        role: 'user',
        content: state.goal,
      },
      {
        role: 'assistant',
        content: `Planner status: ${state.haltReason ?? 'running'} (Step ${state.currentStepIndex}/${state.steps.length})`,
      },
    ],
    query: state.goal,
    plan: state.steps.map(s => `[${s.status.toUpperCase()}] ${s.title}`),
    retrievedChunks: [],
    citations: [],
    pendingApproval:
      state.haltReason === 'approval_required'
        ? {
            approvalId: `appr_${crypto.randomUUID().replace(/-/g, '')}`,
            toolName: state.steps[state.currentStepIndex]?.toolName ?? 'unknown',
            riskTier: 'DESTRUCTIVE',
            parameters: state.steps[state.currentStepIndex]?.inputs ?? {},
          }
        : null,
    finalResponse: state.isHalted ? JSON.stringify(state.finalResult ?? state.error) : null,
    stepCount: state.budgetUsage.stepsExecuted,
    isInterrupted: state.haltReason === 'approval_required',
    disclaimerAppended: false,
  };

  await checkpointer.save(agentStateSnapshot);
}

/**
 * Runs the planner node iteratively until the plan completes, fails, or halts on budget/cancellation.
 */
export async function runPlanToCompletion(
  initialState: PlannerState,
  options: PlannerNodeOptions = {},
): Promise<PlannerState> {
  const node = createPlannerNode(options);
  let state = initialState;

  while (!state.isHalted) {
    state = await node(state);
  }

  return state;
}
