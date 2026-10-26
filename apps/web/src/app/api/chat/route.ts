import { createDeboAgentGraph, createInitialAgentState, isNeonConnectionString, NeonAgentCheckpointer } from '@debo/agent';
import { normalizeAssistantPreferences } from '@debo/types';
import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/api-error';
import { resolveTenantContext } from '@/lib/auth';
import { readBoundedJsonBody } from '@/lib/bounded-json';
import { getMemoryService } from '@/lib/memory';

const MAX_CHAT_BODY_BYTES = 2 * 1024 * 1024;
const MAX_MESSAGES = 50;
const MAX_MESSAGE_CONTENT_LENGTH = 32_000;
const MAX_QUERY_LENGTH = 8_000;
const STREAM_CHUNK_SIZE = 96;

let cachedCheckpointUrl: string | undefined;
let cachedNeonCheckpointer: NeonAgentCheckpointer | undefined;

function getConfiguredAgentCheckpointer(): NeonAgentCheckpointer | undefined {
  const connectionString = process.env.DATABASE_URL;
  if (!isNeonConnectionString(connectionString)) return undefined;
  if (cachedNeonCheckpointer && cachedCheckpointUrl === connectionString) {
    return cachedNeonCheckpointer;
  }
  cachedCheckpointUrl = connectionString;
  cachedNeonCheckpointer = new NeonAgentCheckpointer(connectionString);
  return cachedNeonCheckpointer;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function privateJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function addPrivateResponseHeaders(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}

const MAX_SERVER_HISTORY_MESSAGES = 40;
const MAX_SERVER_HISTORY_CHARS = 160_000;
const MAX_SERVER_HISTORY_MESSAGE_CHARS = 16_000;

/**
 * Restore only role/content conversation messages from a previously verified
 * server-owned checkpoint. Keep a recent, bounded suffix so long threads cannot
 * blow up each new checkpoint. Client-provided assistant history is never used
 * as the source of truth for an existing durable thread.
 */
function boundedServerHistory(
  messages: Array<{ role: string; content: string }>,
): IncomingMessage[] {
  const selected: IncomingMessage[] = [];
  let remainingChars = MAX_SERVER_HISTORY_CHARS;

  for (
    let index = messages.length - 1;
    index >= 0 && selected.length < MAX_SERVER_HISTORY_MESSAGES && remainingChars > 0;
    index -= 1
  ) {
    const message = messages[index];
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue;
    if (typeof message.content !== 'string' || message.content.length === 0) continue;

    const perMessageContent = message.content.slice(-MAX_SERVER_HISTORY_MESSAGE_CHARS);
    const content = perMessageContent.slice(-remainingChars);
    if (content.length === 0) continue;
    selected.push({ role: message.role, content });
    remainingChars -= content.length;
  }

  return selected.reverse();
}

export async function POST(request: Request) {
  try {
    // Identity and workspace scope always come from the verified session/API key.
    const tenantCtx = await resolveTenantContext(request);
    const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      return privateJson({ error: 'Content-Type must be application/json', code: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
    }

    const parsedBody = await readBoundedJsonBody(request, MAX_CHAT_BODY_BYTES, 'Chat request');
    if (!parsedBody.ok) {
      return privateJson(
        { error: parsedBody.error, code: parsedBody.code },
        parsedBody.status,
      );
    }
    if (!isRecord(parsedBody.value)) {
      return privateJson({ error: 'A JSON object is required', code: 'INVALID_CHAT_BODY' }, 400);
    }

    const rawThreadId = parsedBody.value['threadId'];
    if (
      rawThreadId !== undefined &&
      (typeof rawThreadId !== 'string' || !/^th_[A-Za-z0-9_-]{1,120}$/.test(rawThreadId))
    ) {
      return privateJson({ error: 'threadId must be a valid Debo thread identifier', code: 'INVALID_THREAD_ID' }, 400);
    }
    const requestedThreadId = typeof rawThreadId === 'string' ? rawThreadId : undefined;

    const rawMessages = parsedBody.value['messages'];
    if (!Array.isArray(rawMessages) || rawMessages.length === 0 || rawMessages.length > MAX_MESSAGES) {
      return privateJson(
        { error: `messages must be a non-empty array with at most ${MAX_MESSAGES} items`, code: 'INVALID_MESSAGES' },
        400,
      );
    }

    const messages: IncomingMessage[] = [];
    for (const item of rawMessages) {
      if (!isRecord(item)) {
        return privateJson(
          { error: 'Each message must contain a user/assistant role and string content', code: 'INVALID_MESSAGE' },
          400,
        );
      }
      const role = item['role'];
      const content = item['content'];
      if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
        return privateJson(
          { error: 'Each message must contain a user/assistant role and string content', code: 'INVALID_MESSAGE' },
          400,
        );
      }
      if (content.length > MAX_MESSAGE_CONTENT_LENGTH) {
        return privateJson(
          { error: `Each message must not exceed ${MAX_MESSAGE_CONTENT_LENGTH} characters`, code: 'MESSAGE_TOO_LONG' },
          413,
        );
      }
      messages.push({ role, content });
    }

    // A request must end with the user turn it asks Debo to process. The validated
    // history is context only; it never grants roles or authorizes an action.
    const lastMessage = messages[messages.length - 1];
    const lastUserMessage = [...messages].reverse().find(message => message.role === 'user');
    const userQuery = lastUserMessage?.content.trim();

    if (!lastMessage || lastMessage.role !== 'user' || !userQuery) {
      return privateJson({ error: 'A user message is required', code: 'USER_MESSAGE_REQUIRED' }, 400);
    }
    if (userQuery.length > MAX_QUERY_LENGTH) {
      return privateJson(
        { error: `User message must be at most ${MAX_QUERY_LENGTH} characters`, code: 'QUERY_TOO_LONG' },
        413,
      );
    }

    // Preferences are allowlisted presentation settings, never authorization input.
    const memoryService = getMemoryService();
    const checkpointer = getConfiguredAgentCheckpointer();
    const graph = createDeboAgentGraph(memoryService, checkpointer ? { checkpointer } : undefined);
    // Rehydrate a reused thread from the current user's persisted checkpoint.
    // Incoming client history is validated for the current turn, but is not
    // trusted as prior assistant output when a durable thread already exists.
    const previousState =
      checkpointer && requestedThreadId
        ? await checkpointer.getLatest(tenantCtx.workspaceId, tenantCtx.userId, requestedThreadId)
        : undefined;
    const priorMessages = previousState ? boundedServerHistory(previousState.messages) : [];
    const initialState = createInitialAgentState({
      threadId: requestedThreadId,
      workspaceId: tenantCtx.workspaceId,
      userId: tenantCtx.userId,
      query: userQuery,
      messages: [...priorMessages, { role: 'user', content: userQuery }],
      assistantPreferences: normalizeAssistantPreferences(parsedBody.value['assistantPreferences']),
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
          threadId: result.threadId,
          totalSteps: result.stepCount,
          finalText,
        });
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return addPrivateResponseHeaders(apiErrorResponse(error, 'Chat API failed'));
  }
}
