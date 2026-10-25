import { createDeboAgentGraph, createInitialAgentState } from '@debo/agent';
import { NextResponse } from 'next/server';
import { getMemoryService } from '@/lib/memory';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { normalizeAssistantPreferences } from '@debo/types';

const MAX_MESSAGES = 50;
const MAX_QUERY_LENGTH = 8_000;
const STREAM_CHUNK_SIZE = 96;

interface IncomingMessage {
  role: string;
  content: string;
}

function isIncomingMessage(value: unknown): value is IncomingMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  return typeof message.role === 'string' && typeof message.content === 'string';
}

export async function POST(request: Request) {
  try {
    // Identity and workspace scope always come from the verified session/API key.
    const tenantCtx = await resolveTenantContext(request);
    const body = await request.json() as { messages?: unknown; assistantPreferences?: unknown };

    if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
      return NextResponse.json(
        { error: `messages must be a non-empty array with at most ${MAX_MESSAGES} items` },
        { status: 400 },
      );
    }

    const messages = body.messages.filter(isIncomingMessage);
    const lastUserMessage = [...messages].reverse().find(message => message.role === 'user');
    const userQuery = lastUserMessage?.content.trim();

    if (!userQuery) {
      return NextResponse.json({ error: 'A user message is required' }, { status: 400 });
    }
    if (userQuery.length > MAX_QUERY_LENGTH) {
      return NextResponse.json({ error: `User message must be at most ${MAX_QUERY_LENGTH} characters` }, { status: 413 });
    }

    // Run Debo's LangGraph StateGraph; don't manufacture an answer from the
    // first search result or claim grounding before the citation gate completes.
    const memoryService = getMemoryService();
    const graph = createDeboAgentGraph(memoryService);
    const initialState = createInitialAgentState({
      workspaceId: tenantCtx.workspaceId,
      userId: tenantCtx.userId,
      query: userQuery,
      assistantPreferences: normalizeAssistantPreferences(body.assistantPreferences),
    });
    const result = await graph.invoke(initialState);

    const finalText = result.isInterrupted
      ? `This request requires explicit human approval before any action can be taken. No action was executed. ${result.pendingApproval?.toolName ? `Pending action: ${result.pendingApproval.toolName}.` : ''}`.trim()
      : (result.finalResponse || 'No response was generated.');

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        const sendEvent = (event: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        };

        for (const citation of result.citations.filter(item => item.verified)) {
          sendEvent({
            type: 'citation',
            chunkId: citation.chunkId,
            quote: citation.quote,
            confidence: citation.confidence,
            sourceTitle: 'Saved memory',
            verified: true,
          });
        }

        for (let offset = 0; offset < finalText.length; offset += STREAM_CHUNK_SIZE) {
          sendEvent({
            type: 'text-delta',
            text: finalText.slice(offset, offset + STREAM_CHUNK_SIZE),
          });
        }

        sendEvent({
          type: 'finish',
          totalSteps: result.stepCount,
          finalText,
        });
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return apiErrorResponse(error, 'Chat API failed');
  }
}
