import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';

describe('journal deletion approval boundary', () => {
  it('fails closed before any repository deletion until approval execution is verified', async () => {
    const source = await readFile(
      new URL('../src/app/api/journal/[id]/route.ts', import.meta.url),
      'utf8',
    );
    const deleteHandler = source.slice(source.indexOf('export async function DELETE'));

    expect(deleteHandler).toContain('JOURNAL_DELETE_UNAVAILABLE');
    expect(deleteHandler).toContain('status: 501');
    expect(deleteHandler).toContain('await resolveTenantContext(request)');
    expect(deleteHandler).not.toContain('deleteEntry(');
    expect(deleteHandler).not.toContain('getJournalRepository()');
  });
});
