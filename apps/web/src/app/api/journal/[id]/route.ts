import { NextResponse } from 'next/server';
import { assertCan } from '@debo/permissions';
import { getJournalRepository } from '@/lib/db';
import { getMemoryService } from '@/lib/memory';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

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
    const body = await request.json();
    const { title, contentJson, contentText, tags } = body;

    const repo = getJournalRepository();
    const updated = await repo.updateEntry(
      tenantCtx,
      id,
      {
        title,
        contentJson,
        contentText,
        tags,
      },
    );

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
