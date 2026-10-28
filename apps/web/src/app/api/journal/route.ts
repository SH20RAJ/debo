import { NextResponse } from 'next/server';
import { assertCan } from '@debo/permissions';
import { getJournalRepository } from '@/lib/db';
import { getMemoryService } from '@/lib/memory';
import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    assertCan(tenantCtx, 'read');
    const repo = getJournalRepository();
    const entries = await repo.listEntries(tenantCtx);

    return NextResponse.json({ entries });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to list journal entries');
  }
}

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request);
    assertCan(tenantCtx, 'write');
    const body = await request.json();
    const { title, contentJson, contentText, tags } = body;

    if (!title && !contentText) {
      return NextResponse.json({ error: 'Title or content is required' }, { status: 400 });
    }

    const repo = getJournalRepository();
    const entry = await repo.createEntry(tenantCtx, {
      title: title || 'Untitled Entry',
      contentJson: contentJson || [],
      contentText: contentText || '',
      tags: tags || [],
    });

    if (typeof contentText === 'string' && contentText.trim()) {
      const memoryService = getMemoryService();
      await memoryService.remember(tenantCtx, {
        content: `Journal entry titled "${entry.title}": ${contentText}`,
        metadata: {
          source: 'journal',
          journalId: entry.id,
          title: entry.title,
          tags: entry.tags,
        },
      });
    }

    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to create journal entry');
  }
}
