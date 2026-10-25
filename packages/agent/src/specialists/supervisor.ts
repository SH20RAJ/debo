import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { MemoryService } from '@debo/memory';
import { AgentCheckpointer, MemoryCheckpointer } from '../checkpointer';
import { ExecutionBudgetTracker } from '../planner/budget';
import {
  createDefaultExecutionBudget,
  ExecutionBudget,
} from '../planner/types';
import { CitationAssertion, PendingApproval, RetrievedChunk } from '../state';
import { ActionExecutor } from './action-executor';
import { DocumentAnalyst } from './document-analyst';
import { ResearchSpecialist } from './research';
import {
  HandoffRequest,
  HandoffResult,
  SpecialistType,
  SupervisorState,
} from './types';

export interface SupervisorGraphOptions {
  memoryService: MemoryService;
  secretKey: string;
  checkpointer?: AgentCheckpointer;
  budget?: Partial<ExecutionBudget>;
  actionHandlers?: Record<
    string,
    (params: Record<string, unknown>, context: { workspaceId: string; userId: string }) => Promise<unknown>
  >;
}

export const SupervisorStateAnnotation = Annotation.Root({
  threadId: Annotation<string>(),
  workspaceId: Annotation<string>(),
  userId: Annotation<string>(),
  goal: Annotation<string>(),
  currentSpecialist: Annotation<SpecialistType | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  handoffHistory: Annotation<HandoffRequest[]>({
    reducer: (x, y) => (y ? [...x, ...y] : x),
    default: () => [],
  }),
  specialistResults: Annotation<Record<string, HandoffResult>>({
    reducer: (x, y) => ({ ...x, ...y }),
    default: () => ({}),
  }),
  retrievedChunks: Annotation<RetrievedChunk[]>({
    reducer: (x, y) => (y ? [...x, ...y] : x),
    default: () => [],
  }),
  citations: Annotation<CitationAssertion[]>({
    reducer: (x, y) => (y ? [...x, ...y] : x),
    default: () => [],
  }),
  pendingApproval: Annotation<PendingApproval | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  isInterrupted: Annotation<boolean>({
    reducer: (_, y) => y,
    default: () => false,
  }),
  finalResponse: Annotation<string | null>({
    reducer: (_, y) => y,
    default: () => null,
  }),
  budget: Annotation<ExecutionBudget>(),
  budgetUsage: Annotation<SupervisorState['budgetUsage']>({
    reducer: (_, y) => y,
  }),
  stepCount: Annotation<number>({
    reducer: (_, y) => y,
    default: () => 0,
  }),
  isHalted: Annotation<boolean>({
    reducer: (_, y) => y,
    default: () => false,
  }),
  haltReason: Annotation<string | undefined>({
    reducer: (_, y) => y,
  }),
});

export class DeboSupervisorGraph {
  private readonly researchSpecialist: ResearchSpecialist;
  private readonly documentAnalyst: DocumentAnalyst;
  private readonly actionExecutor: ActionExecutor;
  private readonly checkpointer: AgentCheckpointer;
  private readonly defaultBudget: ExecutionBudget;
  private readonly compiledGraph: ReturnType<typeof this.buildGraph>;

  constructor(options: SupervisorGraphOptions) {
    this.checkpointer = options.checkpointer ?? new MemoryCheckpointer();
    this.defaultBudget = createDefaultExecutionBudget(options.budget);

    this.researchSpecialist = new ResearchSpecialist({
      memoryService: options.memoryService,
    });
    this.documentAnalyst = new DocumentAnalyst();
    this.actionExecutor = new ActionExecutor({
      secretKey: options.secretKey,
      toolHandlers: options.actionHandlers,
    });

    this.compiledGraph = this.buildGraph();
  }

  private buildGraph() {
    const builder = new StateGraph(SupervisorStateAnnotation)
      .addNode('router_node', async (state: SupervisorState) => {
        const tracker = new ExecutionBudgetTracker(state.budget, state.budgetUsage);
        const check = tracker.checkBudget();

        if (check.exceeded) {
          return {
            isHalted: true,
            haltReason: check.reason === 'cancelled' ? 'cancelled' : 'budget_exceeded',
            finalResponse: `Execution halted: ${check.details}`,
            budgetUsage: tracker.getUsage(),
          };
        }

        const goalLower = state.goal.toLowerCase();
        let targetSpecialist: SpecialistType = 'research';

        if (
          goalLower.includes('delete') ||
          goalLower.includes('purge') ||
          goalLower.includes('drop') ||
          goalLower.includes('send') ||
          goalLower.includes('execute tool')
        ) {
          targetSpecialist = 'action_executor';
        } else if (
          goalLower.includes('document') ||
          goalLower.includes('pdf') ||
          goalLower.includes('table') ||
          goalLower.includes('layout')
        ) {
          targetSpecialist = 'document_analyst';
        }

        tracker.recordStep(50);

        const handoff: HandoffRequest = {
          targetSpecialist,
          reason: `Routing goal to ${targetSpecialist}`,
          input: {
            goal: state.goal,
            query: state.goal,
            toolName: goalLower.includes('delete') ? 'delete_resource' : 'general_action',
            isDestructive: goalLower.includes('delete') || goalLower.includes('purge'),
          },
          context: {
            workspaceId: state.workspaceId,
            userId: state.userId,
            threadId: state.threadId,
          },
        };

        return {
          currentSpecialist: targetSpecialist,
          handoffHistory: [handoff],
          stepCount: state.stepCount + 1,
          budgetUsage: tracker.getUsage(),
        };
      })
      .addNode('research_node', async (state: SupervisorState) => {
        const tracker = new ExecutionBudgetTracker(state.budget, state.budgetUsage);
        const check = tracker.checkBudget();
        if (check.exceeded) {
          return {
            isHalted: true,
            haltReason: check.reason,
            finalResponse: check.details,
            budgetUsage: tracker.getUsage(),
          };
        }

        const lastHandoff = state.handoffHistory[state.handoffHistory.length - 1]!;
        const result = await this.researchSpecialist.execute(lastHandoff);

        tracker.recordStep(150);

        return {
          specialistResults: { research: result },
          retrievedChunks: result.retrievedChunks ?? [],
          citations: result.citations ?? [],
          stepCount: state.stepCount + 1,
          budgetUsage: tracker.getUsage(),
        };
      })
      .addNode('document_analyst_node', async (state: SupervisorState) => {
        const tracker = new ExecutionBudgetTracker(state.budget, state.budgetUsage);
        const check = tracker.checkBudget();
        if (check.exceeded) {
          return {
            isHalted: true,
            haltReason: check.reason,
            finalResponse: check.details,
            budgetUsage: tracker.getUsage(),
          };
        }

        const lastHandoff = state.handoffHistory[state.handoffHistory.length - 1]!;
        const result = await this.documentAnalyst.execute(lastHandoff);

        tracker.recordStep(100);

        return {
          specialistResults: { document_analyst: result },
          stepCount: state.stepCount + 1,
          budgetUsage: tracker.getUsage(),
        };
      })
      .addNode('action_executor_node', async (state: SupervisorState) => {
        const tracker = new ExecutionBudgetTracker(state.budget, state.budgetUsage);
        const check = tracker.checkBudget();
        if (check.exceeded) {
          return {
            isHalted: true,
            haltReason: check.reason,
            finalResponse: check.details,
            budgetUsage: tracker.getUsage(),
          };
        }

        const lastHandoff = state.handoffHistory[state.handoffHistory.length - 1]!;
        const result = await this.actionExecutor.execute(lastHandoff);

        tracker.recordStep(100);

        if (result.requiresApproval && result.pendingApproval) {
          // Interrupt graph execution on destructive / high-risk operations awaiting human approval
          return {
            specialistResults: { action_executor: result },
            pendingApproval: result.pendingApproval,
            isInterrupted: true,
            isHalted: true,
            haltReason: 'approval_required',
            stepCount: state.stepCount + 1,
            budgetUsage: tracker.getUsage(),
          };
        }

        if (!result.success) {
          return {
            specialistResults: { action_executor: result },
            finalResponse: `Action failed: ${result.error ?? 'No action was performed.'}`,
            isHalted: true,
            haltReason: 'action_failed',
            stepCount: state.stepCount + 1,
            budgetUsage: tracker.getUsage(),
          };
        }

        return {
          specialistResults: { action_executor: result },
          stepCount: state.stepCount + 1,
          budgetUsage: tracker.getUsage(),
        };
      })
      .addNode('synthesize_node', async (state: SupervisorState) => {
        if (state.isInterrupted || state.isHalted) {
          return {};
        }

        const resultKeys = Object.keys(state.specialistResults);
        let finalResponse = '';

        if (state.specialistResults['research']) {
          const res = state.specialistResults['research'].output as any;
          finalResponse = `Research Findings:\n${res?.findings ?? 'No findings.'}`;
        } else if (state.specialistResults['document_analyst']) {
          const res = state.specialistResults['document_analyst'].output as any;
          finalResponse = `Document Analysis:\n${res?.summary ?? 'Analyzed document.'}`;
        } else if (state.specialistResults['action_executor']) {
          const actionResult = state.specialistResults['action_executor'];
          const res = actionResult.output as any;
          if (!actionResult.success) {
            finalResponse = `Action failed: ${actionResult.error ?? 'No action was performed.'}`;
          } else if (res?.success === true && typeof res?.toolName === 'string') {
            finalResponse = `Action Executed: Tool '${res.toolName}' succeeded.`;
          } else {
            finalResponse = 'Action outcome could not be verified; no success is claimed.';
          }
        } else {
          finalResponse = `Supervisor completed task with results from: ${resultKeys.join(', ')}`;
        }

        return {
          finalResponse,
          isHalted: true,
          haltReason: 'completed',
          stepCount: state.stepCount + 1,
        };
      })
      .addEdge(START, 'router_node')
      .addConditionalEdges('router_node', (state: SupervisorState) => {
        if (state.isHalted) {
          return END;
        }
        switch (state.currentSpecialist) {
          case 'research':
            return 'research_node';
          case 'document_analyst':
            return 'document_analyst_node';
          case 'action_executor':
            return 'action_executor_node';
          default:
            return 'synthesize_node';
        }
      })
      .addConditionalEdges('action_executor_node', (state: SupervisorState) => {
        if (state.isInterrupted || state.isHalted) {
          return END;
        }
        return 'synthesize_node';
      })
      .addEdge('research_node', 'synthesize_node')
      .addEdge('document_analyst_node', 'synthesize_node')
      .addEdge('synthesize_node', END);

    return builder.compile();
  }

  /**
   * Invokes the supervisor workflow graph
   */
  async invoke(params: {
    goal: string;
    workspaceId: string;
    userId: string;
    threadId?: string;
    budget?: Partial<ExecutionBudget>;
  }): Promise<SupervisorState> {
    const threadId = params.threadId ?? `th_sup_${crypto.randomUUID().replace(/-/g, '')}`;
    const budget = createDefaultExecutionBudget(params.budget ?? this.defaultBudget);

    const initialState: SupervisorState = {
      threadId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      goal: params.goal,
      currentSpecialist: null,
      handoffHistory: [],
      specialistResults: {},
      retrievedChunks: [],
      citations: [],
      pendingApproval: null,
      isInterrupted: false,
      finalResponse: null,
      budget,
      budgetUsage: {
        stepsExecuted: 0,
        tokensUsed: 0,
        startedAt: Date.now(),
        elapsedMs: 0,
      },
      stepCount: 0,
      isHalted: false,
    };

    const result = await this.compiledGraph.invoke(initialState, {
      recursionLimit: budget.stepLimit,
    });

    const finalState = result as SupervisorState;

    // Checkpoint-aware saving
    await this.checkpointer.save({
      threadId: finalState.threadId,
      workspaceId: finalState.workspaceId,
      userId: finalState.userId,
      messages: [{ role: 'user', content: finalState.goal }],
      query: finalState.goal,
      plan: finalState.handoffHistory.map(h => `Handoff to ${h.targetSpecialist}`),
      retrievedChunks: finalState.retrievedChunks,
      citations: finalState.citations,
      pendingApproval: finalState.pendingApproval,
      finalResponse: finalState.finalResponse,
      stepCount: finalState.stepCount,
      isInterrupted: finalState.isInterrupted,
      disclaimerAppended: false,
    });

    return finalState;
  }

  /**
   * Resumes an interrupted supervisor state with a cryptographically signed approval token.
   * Model cannot self-approve; the token must be signed by an authorized human.
   */
  async resumeWithApproval(
    threadId: string,
    workspaceId: string,
    signedApprovalToken: string,
  ): Promise<SupervisorState> {
    const saved = await this.checkpointer.getLatest(workspaceId, threadId);
    if (!saved) {
      throw new Error(`No saved state found for thread '${threadId}' in workspace '${workspaceId}'`);
    }

    if (!saved.isInterrupted || !saved.pendingApproval) {
      throw new Error(`Thread '${threadId}' is not paused on approval`);
    }

    // Reconstruct handoff request with the verified signed approval token
    const resumeHandoff: HandoffRequest = {
      targetSpecialist: 'action_executor',
      reason: 'Resuming paused action execution with signed human approval token',
      input: {
        toolName: saved.pendingApproval.toolName,
        parameters: saved.pendingApproval.parameters,
        riskTier: saved.pendingApproval.riskTier.toLowerCase() as any,
        approvalId: saved.pendingApproval.approvalId,
        approvalToken: signedApprovalToken,
      },
      context: {
        workspaceId,
        userId: saved.userId,
        threadId,
      },
    };

    const actionResult = await this.actionExecutor.execute(resumeHandoff);

    if (!actionResult.success || actionResult.requiresApproval) {
      throw new Error(`Approval resumption failed: ${actionResult.error}`);
    }

    const resumedState: SupervisorState = {
      threadId,
      workspaceId,
      userId: saved.userId,
      goal: saved.query,
      currentSpecialist: 'action_executor',
      handoffHistory: [resumeHandoff],
      specialistResults: { action_executor: actionResult },
      retrievedChunks: saved.retrievedChunks,
      citations: saved.citations,
      pendingApproval: null,
      isInterrupted: false,
      finalResponse: `Action '${saved.pendingApproval.toolName}' was cryptographically approved and executed successfully.`,
      budget: this.defaultBudget,
      budgetUsage: {
        stepsExecuted: saved.stepCount + 1,
        tokensUsed: 200,
        startedAt: Date.now(),
        elapsedMs: 10,
      },
      stepCount: saved.stepCount + 1,
      isHalted: true,
      haltReason: 'completed',
    };

    // Save resumed checkpoint
    await this.checkpointer.save({
      ...saved,
      isInterrupted: false,
      pendingApproval: null,
      finalResponse: resumedState.finalResponse,
      stepCount: resumedState.stepCount,
    });

    return resumedState;
  }

  getCheckpointer(): AgentCheckpointer {
    return this.checkpointer;
  }
}

export function createSupervisorGraph(options: SupervisorGraphOptions): DeboSupervisorGraph {
  return new DeboSupervisorGraph(options);
}
