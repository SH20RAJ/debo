import { MAX_ALLOWED_STEPS, PlanStep } from './types';

export interface DecomposeOptions {
  workspaceId?: string;
  maxSteps?: number;
}

/**
 * Decomposes a user goal into typed, structured execution steps.
 * Caps the maximum step count to 10 to enforce execution budgets.
 */
export function decomposeGoal(
  goal: string,
  options: DecomposeOptions = {},
): PlanStep[] {
  const maxSteps = Math.min(options.maxSteps ?? MAX_ALLOWED_STEPS, MAX_ALLOWED_STEPS);
  const normalizedGoal = goal.trim().toLowerCase();

  const steps: PlanStep[] = [];

  // Check for research/memory retrieval intent
  const needsResearch =
    normalizedGoal.includes('search') ||
    normalizedGoal.includes('find') ||
    normalizedGoal.includes('research') ||
    normalizedGoal.includes('history') ||
    normalizedGoal.includes('remember') ||
    normalizedGoal.includes('recall') ||
    normalizedGoal.includes('who') ||
    normalizedGoal.includes('when') ||
    normalizedGoal.includes('what');

  // Check for document analysis intent
  const needsDocAnalysis =
    normalizedGoal.includes('document') ||
    normalizedGoal.includes('pdf') ||
    normalizedGoal.includes('report') ||
    normalizedGoal.includes('file') ||
    normalizedGoal.includes('table') ||
    normalizedGoal.includes('layout') ||
    normalizedGoal.includes('analyze') ||
    normalizedGoal.includes('extract');

  // Check for tool action / mutating intent
  const needsAction =
    normalizedGoal.includes('send') ||
    normalizedGoal.includes('email') ||
    normalizedGoal.includes('delete') ||
    normalizedGoal.includes('purge') ||
    normalizedGoal.includes('create') ||
    normalizedGoal.includes('update') ||
    normalizedGoal.includes('post') ||
    normalizedGoal.includes('execute');

  // Step 1: Research / Retrieval (if applicable)
  if (needsResearch || (!needsDocAnalysis && !needsAction)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: `Search memory context for: ${goal}`,
      toolName: 'memory_search',
      inputs: { query: goal, limit: 5 },
      status: 'pending',
    });
  }

  // Step 2: Document Inspection / Analysis (if applicable)
  if (needsDocAnalysis) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: `Analyze document structure and extract chunks`,
      toolName: 'document_inspect',
      inputs: { target: goal },
      status: 'pending',
    });
  }

  // Step 3: Citation Verification
  if (needsResearch || needsDocAnalysis) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: `Verify citations and factual grounding`,
      toolName: 'verify_citation',
      inputs: { contextQuery: goal },
      status: 'pending',
    });
  }

  // Step 4: Action Execution (if applicable)
  if (needsAction) {
    const isDestructive =
      normalizedGoal.includes('delete') ||
      normalizedGoal.includes('purge') ||
      normalizedGoal.includes('drop');

    steps.push({
      id: `step_${steps.length + 1}`,
      title: isDestructive
        ? `Execute destructive action with human approval`
        : `Execute requested tool action`,
      toolName: isDestructive ? 'delete_resource' : 'action_executor',
      inputs: {
        goal,
        isDestructive,
      },
      status: 'pending',
    });
  }

  // Final Step: Synthesize Final Output
  steps.push({
    id: `step_${steps.length + 1}`,
    title: `Synthesize findings and compile response`,
    toolName: 'synthesize_response',
    inputs: { goal },
    status: 'pending',
  });

  // Enforce max step limit
  return steps.slice(0, maxSteps);
}
