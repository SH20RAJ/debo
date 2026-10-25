import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { MemoryService } from '@debo/memory';
import { DEFAULT_ASSISTANT_PREFERENCES, type AssistantPreferences } from '@debo/types';
import { AgentCheckpointer, resolveAgentCheckpointer } from './checkpointer';
import { planNode } from './nodes/plan';
import { reasonNode } from './nodes/reason';
import { respondNode } from './nodes/respond';
import { createRetrieveNode } from './nodes/retrieve';
import { validateNode } from './nodes/validate';
import {
  AgentMessage,
  AgentState,
  CitationAssertion,
  createInitialAgentState,
  PendingApproval,
  RetrievedChunk,
} from './state';

export interface GraphExecutionOptions {
  maxSteps?: number;
  checkpointer?: AgentCheckpointer;
}

/**
 * LangGraph State Channels Annotation defining the Debo Agent State schema
 */
export const AgentStateAnnotation = Annotation.Root({
  threadId: Annotation<string>(),
  workspaceId: Annotation<string>(),
  userId: Annotation<string>(),
  messages: Annotation<AgentMessage[]>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => [],
  }),
  query: Annotation<string>(),
  plan: Annotation<string[]>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => [],
  }),
  retrievedChunks: Annotation<RetrievedChunk[]>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => [],
  }),
  citations: Annotation<CitationAssertion[]>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => [],
  }),
  pendingApproval: Annotation<PendingApproval | null>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => null,
  }),
  finalResponse: Annotation<string | null>({
    reducer: (x, y) => (y !== undefined ? y : x),
    default: () => null,
  }),
  stepCount: Annotation<number>({
    reducer: (x, y) => (typeof y === 'number' ? y : x),
    default: () => 0,
  }),
  isInterrupted: Annotation<boolean>({
    reducer: (x, y) => (typeof y === 'boolean' ? y : x),
    default: () => false,
  }),
  disclaimerAppended: Annotation<boolean>({
    reducer: (x, y) => (typeof y === 'boolean' ? y : x),
    default: () => false,
  }),
  assistantPreferences: Annotation<AssistantPreferences>({
    reducer: (_current, next) => next ?? DEFAULT_ASSISTANT_PREFERENCES,
    default: () => DEFAULT_ASSISTANT_PREFERENCES,
  }),
});

/**
 * DeboAgentGraph
 * LangGraph JS StateGraph with explicit checkpoint durability requirements.
 * citation validation gate, and fail-closed handling for sensitive action intents.
 */
export class DeboAgentGraph {
  private readonly memoryService: MemoryService;
  private readonly checkpointer: AgentCheckpointer;
  private readonly maxSteps: number;
  private readonly compiledGraph: ReturnType<typeof this.buildGraph>;

  constructor(memoryService: MemoryService, options: GraphExecutionOptions = {}) {
    this.memoryService = memoryService;
    this.checkpointer = resolveAgentCheckpointer(options.checkpointer);
    this.maxSteps = options.maxSteps ?? 25;
    this.compiledGraph = this.buildGraph();
  }

  private buildGraph() {
    const retrieveFn = createRetrieveNode(this.memoryService);

    const builder = new StateGraph(AgentStateAnnotation)
      .addNode('plan_node', async (state: AgentState) => {
        const patch = await planNode(state);
        const updated = { ...state, ...patch };
        await this.checkpointer.save(updated);
        return patch;
      })
      .addNode('retrieve_node', async (state: AgentState) => {
        const patch = await retrieveFn(state);
        const updated = { ...state, ...patch };
        await this.checkpointer.save(updated);
        return patch;
      })
      .addNode('reason_node', async (state: AgentState) => {
        const patch = await reasonNode(state);
        const updated = { ...state, ...patch };
        await this.checkpointer.save(updated);
        return patch;
      })
      .addNode('validate_node', async (state: AgentState) => {
        const patch = await validateNode(state);
        const updated = { ...state, ...patch };
        await this.checkpointer.save(updated);
        return patch;
      })
      .addNode('respond_node', async (state: AgentState) => {
        const patch = await respondNode(state);
        const updated = { ...state, ...patch };
        await this.checkpointer.save(updated);
        return patch;
      })
      .addEdge(START, 'plan_node')
      .addEdge('plan_node', 'retrieve_node')
      .addEdge('retrieve_node', 'reason_node')
      .addConditionalEdges('reason_node', (state: AgentState) => {
        if (state.isInterrupted) {
          return END;
        }
        return 'validate_node';
      })
      .addEdge('validate_node', 'respond_node')
      .addEdge('respond_node', END);

    return builder.compile();
  }

  /**
   * Invokes the compiled LangGraph StateGraph pipeline:
   * plan_node -> retrieve_node -> reason_node -> fail-closed sensitive-intent response -> validate_node -> respond_node
   */
  async invoke(initialState: AgentState): Promise<AgentState> {
    await this.checkpointer.save(initialState);
    const result = await this.compiledGraph.invoke(initialState, {
      recursionLimit: this.maxSteps,
    });
    return result as AgentState;
  }

  /**
   * Resumes an interrupted agent state after user signs a valid approval
   */
  /**
   * Resumes an interrupted agent state after approval.
   *
   * This remains fail-closed until approval issuance is backed by a server-owned
   * durable record, a cryptographic verifier bound to user/workspace/tool/risk/
   * parameters, and a registered executor that performs the actual action.
   */
  async resumeWithApproval(
    threadId: string,
    workspaceId: string,
    userId: string,
    _approvalId: string,
  ): Promise<AgentState> {
    const savedState = await this.checkpointer.getLatest(workspaceId, userId, threadId);
    if (!savedState) {
      throw new Error(
        `No saved state found for thread '${threadId}' in workspace '${workspaceId}'`,
      );
    }

    if (!savedState.isInterrupted || !savedState.pendingApproval) {
      throw new Error(`Thread '${threadId}' is not currently paused on approval`);
    }

    throw new Error(
      'Approval resume is unavailable until a server-owned pending approval record is cryptographically verified and a registered action executor is available.',
    );
  }

  getCheckpointer(): AgentCheckpointer {
    return this.checkpointer;
  }
}

export function createDeboAgentGraph(
  memoryService: MemoryService,
  options?: GraphExecutionOptions,
): DeboAgentGraph {
  return new DeboAgentGraph(memoryService, options);
}

export { createInitialAgentState };
