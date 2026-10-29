import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';

describe('journal route role authorization', () => {
  it('checks read capability before accessing the journal collection', async () => {
    const source = await readFile(new URL('../src/app/api/journal/route.ts', import.meta.url), 'utf8');
    const getHandler = source.slice(source.indexOf('export async function GET'), source.indexOf('export async function POST'));

    expect(getHandler).toContain("assertCan(tenantCtx, 'read')");
    expect(getHandler.indexOf("assertCan(tenantCtx, 'read')")).toBeLessThan(getHandler.indexOf('getJournalRepository()'));
  });

  it('checks write capability before parsing or mutating a journal create request', async () => {
    const source = await readFile(new URL('../src/app/api/journal/route.ts', import.meta.url), 'utf8');
    const postHandler = source.slice(source.indexOf('export async function POST'));

    expect(postHandler).toContain("assertCan(tenantCtx, 'write')");
    expect(postHandler.indexOf("assertCan(tenantCtx, 'write')")).toBeLessThan(postHandler.indexOf('readBoundedJsonBody'));
    expect(postHandler.indexOf("assertCan(tenantCtx, 'write')")).toBeLessThan(postHandler.indexOf('createEntry('));
  });

  it('checks read/write capabilities on individual journal records before repository access', async () => {
    const source = await readFile(new URL('../src/app/api/journal/[id]/route.ts', import.meta.url), 'utf8');
    const getHandler = source.slice(source.indexOf('export async function GET'), source.indexOf('export async function PUT'));
    const putHandler = source.slice(source.indexOf('export async function PUT'), source.indexOf('export async function DELETE'));

    expect(getHandler).toContain("assertCan(tenantCtx, 'read')");
    expect(getHandler.indexOf("assertCan(tenantCtx, 'read')")).toBeLessThan(getHandler.indexOf('getJournalRepository()'));
    expect(putHandler).toContain("assertCan(tenantCtx, 'write')");
    expect(putHandler.indexOf("assertCan(tenantCtx, 'write')")).toBeLessThan(putHandler.indexOf('readBoundedJsonBody'));
    expect(putHandler.indexOf("assertCan(tenantCtx, 'write')")).toBeLessThan(putHandler.indexOf('updateEntry('));
  });
});
