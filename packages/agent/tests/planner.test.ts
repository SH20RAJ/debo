import { describe, expect, it } from 'bun:test';
import { MemoryCheckpointer } from '../src/checkpointer';
import {
  createDefaultExecutionBudget,
  createInitialPlannerState,
  createPlannerNode,
  decomposeGoal,
  MAX_ALLOWED_STEPS,
  PlannerState,
  PlanStep,
  runPlanToCompletion,
} from '../src/planner';

describe('@debo/agent Multi-Step Planner', () => {
  it('decomposes user goal into typed steps capped at 10 steps', () => {
    const goal = 'Research company history, inspect financial tables in document, and delete temp records';
    const steps = decomposeGoal(goal);

    expect(steps.length).toBeGreaterThan(0);
    expect(steps.length).toBeLessThanOrEqual(MAX_ALLOWED_STEPS);

    // Verify step typing
    for (const step of steps) {
      expect(step.id).toBeDefined();
      expect(step.title).toBeDefined();
      expect(step.toolName).toBeDefined();
      expect(step.inputs).toBeDefined();
      expect(step.status).toBe('pending');
    }

    // High step count request capped to 10
    const longGoalSteps = decomposeGoal(goal, { maxSteps: 25 });
    expect(longGoalSteps.length).toBeLessThanOrEqual(10);
  });

  it('createPlannerNode decomposes goal on first step and advances plan progress', async () => {
    const checkpointer = new MemoryCheckpointer();
    const initialState = createInitialPlannerState({
      workspaceId: 'ws_test_planner',
      userId: 'usr_planner_1',
      goal: 'Research Q3 report and summarize findings',
    });

    expect(initialState.steps.length).toBe(0);

    const plannerNode = createPlannerNode({ checkpointer });

    // Step 1: Decompose & execute first step
    const stateAfterStep1 = await plannerNode(initialState);

    expect(stateAfterStep1.steps.length).toBeGreaterThan(0);
    expect(stateAfterStep1.currentStepIndex).toBe(1);
    expect(stateAfterStep1.steps[0]?.status).toBe('completed');
    expect(stateAfterStep1.budgetUsage.stepsExecuted).toBe(1);

    // Complete all remaining steps
    let state = stateAfterStep1;
    while (!state.isHalted) {
      state = await plannerNode(state);
    }

    expect(state.isHalted).toBe(true);
    expect(state.haltReason).toBe('completed');
    expect(state.currentStepIndex).toBe(state.steps.length);
    for (const s of state.steps) {
      expect(s.status).toBe('completed');
    }
  });

  it('enforces execution budget step limit and halts when exceeded', async () => {
    const steps: PlanStep[] = Array.from({ length: 6 }, (_, i) => ({
      id: `step_${i + 1}`,
      title: `Step ${i + 1}`,
      toolName: 'test_tool',
      inputs: {},
      status: 'pending',
    }));

    const state = createInitialPlannerState({
      workspaceId: 'ws_budget',
      userId: 'usr_budget',
      goal: 'Execute 6 steps',
      steps,
      budget: { stepLimit: 3 }, // Limit to 3 steps
    });

    const plannerNode = createPlannerNode();
    let current = state;

    while (!current.isHalted) {
      current = await plannerNode(current);
    }

    expect(current.isHalted).toBe(true);
    expect(current.haltReason).toBe('budget_exceeded');
    expect(current.budgetUsage.stepsExecuted).toBe(3);
    expect(current.error).toContain('Step budget exceeded');
    expect(current.currentStepIndex).toBe(3);
    expect(current.steps[3]?.status).toBe('pending');
  });

  it('enforces execution budget token limit and halts', async () => {
    const steps: PlanStep[] = [
      { id: 's1', title: 'Step 1', toolName: 'heavy_llm', inputs: {}, status: 'pending' },
      { id: 's2', title: 'Step 2', toolName: 'heavy_llm', inputs: {}, status: 'pending' },
      { id: 's3', title: 'Step 3', toolName: 'heavy_llm', inputs: {}, status: 'pending' },
    ];

    const state = createInitialPlannerState({
      workspaceId: 'ws_budget',
      userId: 'usr_budget',
      goal: 'Execute token-heavy plan',
      steps,
      budget: { tokenLimit: 250 }, // Cap at 250 tokens
    });

    // Each step consumes 150 tokens
    const plannerNode = createPlannerNode({
      tokensPerStep: 150,
    });

    let current = state;
    while (!current.isHalted) {
      current = await plannerNode(current);
    }

    expect(current.isHalted).toBe(true);
    expect(current.haltReason).toBe('budget_exceeded');
    expect(current.error).toContain('Token budget exceeded');
    expect(current.budgetUsage.tokensUsed).toBeGreaterThanOrEqual(250);
  });

  it('enforces execution budget time limit and halts', async () => {
    const steps: PlanStep[] = [
      { id: 's1', title: 'Step 1', toolName: 't1', inputs: {}, status: 'pending' },
      { id: 's2', title: 'Step 2', toolName: 't2', inputs: {}, status: 'pending' },
    ];

    const state = createInitialPlannerState({
      workspaceId: 'ws_budget',
      userId: 'usr_budget',
      goal: 'Time budget test',
      steps,
      budget: { timeBudgetMs: 5 }, // 5ms budget
    });

    // Step executor that delays 15ms
    const slowExecutor = async (step: PlanStep) => {
      await new Promise(r => setTimeout(r, 15));
      return { output: 'done', tokensUsed: 10 };
    };

    const plannerNode = createPlannerNode({ stepExecutor: slowExecutor });

    let current = state;
    while (!current.isHalted) {
      current = await plannerNode(current);
    }

    expect(current.isHalted).toBe(true);
    expect(current.haltReason).toBe('budget_exceeded');
    expect(current.error).toContain('Time budget exceeded');
  });

  it('halts execution immediately when cancellation token is triggered', async () => {
    const cancellationToken = { isCancelled: false };

    const steps: PlanStep[] = [
      { id: 's1', title: 'Step 1', toolName: 't1', inputs: {}, status: 'pending' },
      { id: 's2', title: 'Step 2', toolName: 't2', inputs: {}, status: 'pending' },
      { id: 's3', title: 'Step 3', toolName: 't3', inputs: {}, status: 'pending' },
    ];

    const state = createInitialPlannerState({
      workspaceId: 'ws_cancel',
      userId: 'usr_cancel',
      goal: 'Cancellation test',
      steps,
      budget: { cancellationToken },
    });

    const plannerNode = createPlannerNode();

    // Step 1 finishes
    const state1 = await plannerNode(state);
    expect(state1.currentStepIndex).toBe(1);
    expect(state1.isHalted).toBe(false);

    // Cancel before step 2
    cancellationToken.isCancelled = true;

    const state2 = await plannerNode(state1);
    expect(state2.isHalted).toBe(true);
    expect(state2.haltReason).toBe('cancelled');
    expect(state2.error).toContain('cancelled by cancellation token');
    expect(state2.currentStepIndex).toBe(1); // Did not execute step 2
  });

  it('is checkpoint-aware: saves plan progress in checkpointer at each step', async () => {
    const checkpointer = new MemoryCheckpointer();
    const initialState = createInitialPlannerState({
      workspaceId: 'ws_chk_test',
      userId: 'usr_alice',
      goal: 'Research Project Debo',
    });

    const finalState = await runPlanToCompletion(initialState, { checkpointer });

    expect(finalState.isHalted).toBe(true);

    const history = await checkpointer.getHistory('ws_chk_test', finalState.userId, finalState.threadId);
    expect(history.length).toBeGreaterThanOrEqual(2);

    // Verify latest checkpoint state matches
    const latest = await checkpointer.getLatest('ws_chk_test', finalState.userId, finalState.threadId);
    expect(latest).toBeDefined();
    expect(latest?.threadId).toBe(finalState.threadId);
    expect(latest?.workspaceId).toBe('ws_chk_test');
    expect(latest?.plan.length).toBeGreaterThan(0);
  });
});
