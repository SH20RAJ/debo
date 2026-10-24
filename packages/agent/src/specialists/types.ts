import { CitationAssertion, PendingApproval, RetrievedChunk } from '../state';
import { ExecutionBudget, ExecutionBudgetUsage } from '../planner/types';

export type SpecialistType = 'research' | 'document_analyst' | 'action_executor';

export interface HandoffRequest {
  targetSpecialist: SpecialistType;
  reason: string;
  input: Record<string, unknown>;
  context: {
    workspaceId: string;
    userId: string;
    threadId?: string;
  };
}

export interface HandoffResult {
  sourceSpecialist: SpecialistType;
  success: boolean;
  output: unknown;
  error?: string;
  citations?: CitationAssertion[];
  retrievedChunks?: RetrievedChunk[];
  requiresApproval?: boolean;
  pendingApproval?: PendingApproval | null;
}

export interface ResearchResult {
  findings: string;
  retrievedChunks: RetrievedChunk[];
  citations: CitationAssertion[];
  confidence: number;
}

export interface StructuralElement {
  type: 'header' | 'paragraph' | 'table' | 'section';
  page?: number;
  text: string;
  boundingBox?: { x1: number; y1: number; x2: number; y2: number };
}

export interface DocumentAnalysisResult {
  summary: string;
  structuralElements: StructuralElement[];
  synthesizedChunks: string[];
  keyInsights: string[];
}

export interface ActionExecutionResult {
  success: boolean;
  toolName: string;
  result?: unknown;
  approvalId?: string;
  requiresApproval?: boolean;
  pendingApproval?: PendingApproval | null;
  error?: string;
}

export interface SupervisorState {
  threadId: string;
  workspaceId: string;
  userId: string;
  goal: string;
  currentSpecialist: SpecialistType | null;
  handoffHistory: HandoffRequest[];
  specialistResults: Record<string, HandoffResult>;
  retrievedChunks: RetrievedChunk[];
  citations: CitationAssertion[];
  pendingApproval: PendingApproval | null;
  isInterrupted: boolean;
  finalResponse: string | null;
  budget: ExecutionBudget;
  budgetUsage: ExecutionBudgetUsage;
  stepCount: number;
  isHalted: boolean;
  haltReason?: string;
}
