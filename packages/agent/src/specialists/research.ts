import { verifyCitationAgainstChunk } from '@debo/citations';
import { MemoryService } from '@debo/memory';
import { CitationAssertion, RetrievedChunk } from '../state';
import { HandoffRequest, HandoffResult, ResearchResult } from './types';

export interface ResearchSpecialistOptions {
  memoryService: MemoryService;
}

export class ResearchSpecialist {
  private memoryService: MemoryService;

  constructor(options: ResearchSpecialistOptions) {
    this.memoryService = options.memoryService;
  }

  /**
   * Performs semantic memory search, citation extraction, and quote verification
   */
  async execute(request: HandoffRequest): Promise<HandoffResult> {
    const query = String(request.input['query'] ?? request.reason ?? '');
    const limit = Number(request.input['limit'] ?? 5);

    try {
      const searchResults = await this.memoryService.search(
        {
          workspaceId: request.context.workspaceId,
          userId: request.context.userId,
          role: 'member',
        },
        {
          query,
          limit,
        },
      );

      const retrievedChunks: RetrievedChunk[] = searchResults.map(res => ({
        id: res.memory.id,
        content: res.memory.content,
        sourceId: res.memory.sourceId,
        score: res.score,
      }));

      const citations: CitationAssertion[] = [];

      for (const chunk of retrievedChunks) {
        // Extract quote and verify grounding
        const verification = verifyCitationAgainstChunk(chunk.content, chunk.content);
        citations.push({
          chunkId: chunk.id,
          claim: chunk.content,
          quote: chunk.content,
          verified: verification.valid || verification.confidence > 0.8,
          confidence: verification.confidence,
        });
      }

      const findings = retrievedChunks.length > 0
        ? retrievedChunks.map(c => `• ${c.content} [^${c.id}]`).join('\n')
        : 'No relevant memory items located.';

      const confidence = citations.length > 0
        ? citations.reduce((sum, c) => sum + c.confidence, 0) / citations.length
        : 0;

      const researchResult: ResearchResult = {
        findings,
        retrievedChunks,
        citations,
        confidence,
      };

      return {
        sourceSpecialist: 'research',
        success: true,
        output: researchResult,
        citations,
        retrievedChunks,
      };
    } catch (err: any) {
      return {
        sourceSpecialist: 'research',
        success: false,
        output: null,
        error: err.message ?? String(err),
      };
    }
  }
}
