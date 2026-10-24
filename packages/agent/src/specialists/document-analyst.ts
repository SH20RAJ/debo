import {
  DocumentAnalysisResult,
  HandoffRequest,
  HandoffResult,
  StructuralElement,
} from './types';

export class DocumentAnalyst {
  /**
   * Analyzes document structure, inspects layout elements, and synthesizes chunks
   */
  async execute(request: HandoffRequest): Promise<HandoffResult> {
    const rawContent = String(
      request.input['content'] ?? request.input['documentText'] ?? request.reason ?? '',
    );
    const pageNumber = Number(request.input['page'] ?? 1);

    try {
      const structuralElements = this.inspectLayout(rawContent, pageNumber);
      const synthesizedChunks = this.synthesizeChunks(structuralElements);
      const keyInsights = this.extractKeyInsights(structuralElements);

      const summary = `Document analysis identified ${structuralElements.length} structural elements across page ${pageNumber}. ` +
        `Detected ${structuralElements.filter(e => e.type === 'table').length} tables and ${structuralElements.filter(e => e.type === 'header').length} section headers.`;

      const analysisResult: DocumentAnalysisResult = {
        summary,
        structuralElements,
        synthesizedChunks,
        keyInsights,
      };

      return {
        sourceSpecialist: 'document_analyst',
        success: true,
        output: analysisResult,
      };
    } catch (err: any) {
      return {
        sourceSpecialist: 'document_analyst',
        success: false,
        output: null,
        error: err.message ?? String(err),
      };
    }
  }

  /**
   * Inspects layout and decomposes text into typed structural elements
   */
  private inspectLayout(text: string, pageNumber: number): StructuralElement[] {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const elements: StructuralElement[] = [];

    let currentTableRows: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;

      // 1. Table detection (markdown or delimiter)
      if (line.includes('|') && (line.startsWith('|') || line.endsWith('|'))) {
        currentTableRows.push(line);
        continue;
      } else if (currentTableRows.length > 0) {
        // Flush completed table
        elements.push({
          type: 'table',
          page: pageNumber,
          text: currentTableRows.join('\n'),
          boundingBox: { x1: 50, y1: 200, x2: 550, y2: 350 },
        });
        currentTableRows = [];
      }

      // 2. Header detection (markdown '#' or all uppercase short line)
      if (line.startsWith('#') || (/^[A-Z0-9\s:_-]{3,60}$/.test(line) && line.length < 60)) {
        elements.push({
          type: 'header',
          page: pageNumber,
          text: line.replace(/^#+\s*/, ''),
          boundingBox: { x1: 50, y1: 50 + i * 15, x2: 550, y2: 70 + i * 15 },
        });
        continue;
      }

      // 3. Section / Paragraph detection
      elements.push({
        type: line.length > 100 ? 'paragraph' : 'section',
        page: pageNumber,
        text: line,
        boundingBox: { x1: 50, y1: 75 + i * 15, x2: 550, y2: 95 + i * 15 },
      });
    }

    if (currentTableRows.length > 0) {
      elements.push({
        type: 'table',
        page: pageNumber,
        text: currentTableRows.join('\n'),
        boundingBox: { x1: 50, y1: 200, x2: 550, y2: 350 },
      });
    }

    return elements;
  }

  /**
   * Synthesizes structural elements into cohesive document chunks
   */
  private synthesizeChunks(elements: StructuralElement[]): string[] {
    return elements.map(el => {
      switch (el.type) {
        case 'header':
          return `[Section Header] ${el.text}`;
        case 'table':
          return `[Structured Table Data]\n${el.text}`;
        case 'paragraph':
        case 'section':
          return `[Content Block] ${el.text}`;
      }
    });
  }

  /**
   * Extracts key factual insights from structural elements
   */
  private extractKeyInsights(elements: StructuralElement[]): string[] {
    const insights: string[] = [];
    for (const el of elements) {
      if (el.type === 'table') {
        insights.push(`Contains tabular data with ${el.text.split('\n').length} rows`);
      } else if (el.type === 'header') {
        insights.push(`Defines topic: "${el.text}"`);
      }
    }
    return insights;
  }
}
