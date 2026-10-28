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

    if (!title && !contentText) {
      return NextResponse.json({ error: 'Title or content is required' }, { status: 400 });
    }

    const repo = getJournalRepository();
    const entry = await repo.createEntry(tenantCtx, {
      title: title || 'Untitled Entry',
      contentJson: Array.isArray(contentJson) ? contentJson as unknown[] : [],
      contentText: typeof contentText === 'string' ? contentText : '',
      tags: Array.isArray(tags) ? tags as string[] : [],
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
