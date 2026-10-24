import { NextResponse } from 'next/server';
import { getJournalRepository } from '@/lib/db';
import { getMemoryService } from '@/lib/memory';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const tenantCtx = await resolveTenantContext(request);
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
    const tenantCtx = await resolveTenantContext(request);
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

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    const { id } = await context.params;
    const repo = getJournalRepository();
    const success = await repo.deleteEntry(tenantCtx, id);

    if (!success) {
      return NextResponse.json({ error: 'Entry not found or already deleted' }, { status: 404 });
    }

    return NextResponse.json({ success: true, id });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to delete journal entry');
  }
}
