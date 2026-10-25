import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { MemoryService } from '@debo/memory';
import { UnauthorizedError } from '@debo/types';
import { AgentCheckpointer, MemoryCheckpointer } from './checkpointer';
import { verifyApprovalToken } from './safety/approval';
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

export interface ApprovedActionRequest {
  /** Stable idempotency key: executors must deduplicate retries by this ID. */
  approvalId: string;
  workspaceId: string;
  userId: string;
  toolName: string;
  riskTier: PendingApproval['riskTier'];
  parameters: Record<string, unknown>;
}

export interface GraphExecutionOptions {
  maxSteps?: number;
  checkpointer?: AgentCheckpointer;
  /** HMAC secret shared with the server-side approval issuer. Must be 32+ chars. */
  approvalSecret?: string;
  /**
   * Must atomically and durably consume the matching server-owned approval record.
   * It must return true only once for a given approval ID; an in-memory-only
   * implementation is not sufficient for production use.
   */
  consumeApproval?: (request: ApprovedActionRequest) => Promise<boolean>;
  /** Real executor; omitted means approval cannot resume into a fake success. */
  executeApprovedAction?: (request: ApprovedActionRequest) => Promise<string>;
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
});

/**
 * DeboAgentGraph
 * Production LangGraph JS StateGraph implementation with persistent checkpointer,
 * citation validation gate, and human-in-the-loop approval interrupts.
 */
export class DeboAgentGraph {
  private readonly memoryService: MemoryService;
  private readonly checkpointer: AgentCheckpointer;
  private readonly maxSteps: number;
  private readonly approvalSecret: string | undefined;
  private readonly consumeApproval: GraphExecutionOptions['consumeApproval'];
  private readonly executeApprovedAction: GraphExecutionOptions['executeApprovedAction'];
  private readonly compiledGraph: ReturnType<typeof this.buildGraph>;

  constructor(memoryService: MemoryService, options: GraphExecutionOptions = {}) {
    this.memoryService = memoryService;
    this.checkpointer = options.checkpointer ?? new MemoryCheckpointer();
    this.maxSteps = options.maxSteps ?? 25;
    this.approvalSecret = options.approvalSecret ?? process.env.DEBO_APPROVAL_SECRET;
    this.consumeApproval = options.consumeApproval;
    this.executeApprovedAction = options.executeApprovedAction;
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
   * plan_node -> retrieve_node -> reason_node -> (interrupt if approval needed) -> validate_node -> respond_node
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
  async resumeWithApproval(
    threadId: string,
    workspaceId: string,
    approvalToken: string,
  ): Promise<AgentState> {
    const savedState = await this.checkpointer.getLatest(workspaceId, threadId);
    if (!savedState) {
      throw new Error(
        `No saved state found for thread '${threadId}' in workspace '${workspaceId}'`,
      );
    }

    if (!savedState.isInterrupted || !savedState.pendingApproval) {
      throw new Error(`Thread '${threadId}' is not currently paused on approval`);
    }

    const pending = savedState.pendingApproval;
    const secret = this.approvalSecret;
    if (!secret || secret.length < 32) {
      throw new Error('DEBO_APPROVAL_SECRET must be configured with at least 32 characters');
    }

    const riskTier =
      pending.riskTier === 'DESTRUCTIVE'
        ? 'destructive'
        : pending.riskTier === 'EXTERNAL_WRITE'
          ? 'high'
          : pending.riskTier === 'LOW_WRITE'
            ? 'low'
            : 'read';
    const verification = verifyApprovalToken(approvalToken, secret, {
      workspaceId,
      userId: savedState.userId,
      toolName: pending.toolName,
      riskTier,
      parameters: pending.parameters,
    });
    if (!verification.valid || !verification.payload) {
      throw new UnauthorizedError(`Approval verification failed: ${verification.reason ?? 'invalid token'}`);
    }
    if (verification.payload.approvalId !== pending.approvalId) {
      throw new UnauthorizedError('Approval token does not match the pending approval request');
    }

    if (!this.executeApprovedAction) {
      throw new Error('Approved action executor is not configured; no action was executed');
    }
    if (!this.consumeApproval) {
      throw new Error('Atomic durable approval consumer is not configured; no action was executed');
    }

    const actionRequest: ApprovedActionRequest = {
      approvalId: pending.approvalId,
      workspaceId,
      userId: savedState.userId,
      toolName: pending.toolName,
      riskTier: pending.riskTier,
      parameters: pending.parameters,
    };

    // Signature verification alone does not prevent replay. Claim the canonical
    // approval record atomically before dispatch; the storage adapter must reject
    // duplicate claims across processes and survive restarts.
    const consumed = await this.consumeApproval(actionRequest);
    if (!consumed) {
      throw new UnauthorizedError('Approval has already been consumed or is not pending');
    }

    // The executor must still deduplicate by approvalId: a process can fail after
    // the side effect succeeds but before the graph records the completed result.
    const actionResult = await this.executeApprovedAction(actionRequest);

    // Resumption graph continues only after verified approval and real execution.
    const resumeBuilder = new StateGraph(AgentStateAnnotation)
      .addNode('approval_execution_node', async (state: AgentState) => {
        const patch = {
          isInterrupted: false,
          finalResponse: actionResult,
          pendingApproval: null,
          stepCount: state.stepCount + 1,
        };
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
      .addEdge(START, 'approval_execution_node')
      .addEdge('approval_execution_node', 'validate_node')
      .addEdge('validate_node', 'respond_node')
      .addEdge('respond_node', END);

    const resumeApp = resumeBuilder.compile();
    const result = await resumeApp.invoke(savedState, {
      recursionLimit: this.maxSteps,
    });
    return result as AgentState;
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
