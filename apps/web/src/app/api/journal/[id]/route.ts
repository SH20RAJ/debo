import { NextResponse } from 'next/server';
import { assertCan } from '@debo/permissions';
import { getJournalRepository } from '@/lib/db';
import { getMemoryService } from '@/lib/memory';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import { readBoundedJsonBody } from '@/lib/bounded-json';

const MAX_JOURNAL_BODY_BYTES = 2 * 1024 * 1024;
const PRIVATE_BODY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function invalidBodyResponse(error: string, code: string, status = 400): NextResponse {
  return NextResponse.json({ error, code }, { status, headers: PRIVATE_BODY_HEADERS });
}

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    assertCan(tenantCtx, 'read');
    const { id } = await context.params;
    const repo = getJournalRepository();
    const entry = await repo.getEntry(tenantCtx, id);

    if (!entry) {
      return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
    }

    return NextResponse.json(entry);
  } catch (error) {
    return apiErrorResponse(error, 'Failed to get journal entry');
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request);
    assertCan(tenantCtx, 'write');
    const { id } = await context.params;
    const parsedBody = await readBoundedJsonBody(request, MAX_JOURNAL_BODY_BYTES, 'Journal request');
    if (!parsedBody.ok) {
      return invalidBodyResponse(parsedBody.error, parsedBody.code, parsedBody.status);
    }
    if (!isRecord(parsedBody.value)) {
      return invalidBodyResponse('A JSON object is required.', 'INVALID_JSON_BODY');
    }
    const { title, contentJson, contentText, tags } = parsedBody.value;
    if (
      (title !== undefined && typeof title !== 'string') ||
      (contentJson !== undefined && !Array.isArray(contentJson)) ||
      (contentText !== undefined && typeof contentText !== 'string') ||
      (tags !== undefined && (!Array.isArray(tags) || tags.some((tag: unknown) => typeof tag !== 'string')))
    ) {
      return invalidBodyResponse('Journal fields have invalid types.', 'INVALID_JOURNAL_FIELD');
    }

    const updateInput: { title?: string; contentJson?: unknown[]; contentText?: string; tags?: string[] } = {};
    if (title !== undefined) updateInput.title = title;
    if (contentJson !== undefined) updateInput.contentJson = contentJson as unknown[];
    if (contentText !== undefined) updateInput.contentText = contentText;
    if (tags !== undefined) updateInput.tags = tags as string[];

    const repo = getJournalRepository();
    const updated = await repo.updateEntry(tenantCtx, id, updateInput);

    if (typeof contentText === 'string' && contentText.trim()) {
      const memoryService = getMemoryService();
      await memoryService.remember(tenantCtx, {
        content: `Journal entry titled "${updated.title}": ${contentText}`,
        metadata: {
          source: 'journal',
          journalId: updated.id,
          title: updated.title,
          tags: updated.tags,
        },
      });
    }

    return NextResponse.json(updated);
  } catch (error) {
    return apiErrorResponse(error, 'Failed to update journal entry');
  }
}

export async function DELETE(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    // Authenticate before revealing that destructive deletion is disabled.
    await resolveTenantContext(request);
    return NextResponse.json(
      {
        success: false,
        status: 'unavailable',
        code: 'JOURNAL_DELETE_UNAVAILABLE',
        error: 'Journal deletion is disabled until explicit approval and a verified deletion executor are available.',
      },
      {
        status: 501,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch (error) {
    const response = apiErrorResponse(error, 'Failed to delete journal entry');
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  }
}
