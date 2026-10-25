import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = resolve(webRoot, '../..');

function readWebFile(path: string): string {
  return readFileSync(resolve(webRoot, path), 'utf8');
}

function readRepoFile(path: string): string {
  return readFileSync(resolve(repoRoot, path), 'utf8');
}

describe('Production web entrypoint hardening', () => {
  it('starts the Next.js App Router rather than a demo handler', () => {
    const manifest = JSON.parse(readWebFile('package.json')) as {
      main?: string;
      scripts?: Record<string, string>;
    };
    const entrypoint = readWebFile('src/index.ts');

    expect(manifest.main).toBe('./src/index.ts');
    expect(manifest.scripts?.start).toBe('bun run src/index.ts');
    expect(manifest.scripts?.build).toBe('next build --webpack');
    expect(entrypoint).toContain("import next from 'next'");
    expect(entrypoint).toContain('app.getRequestHandler()');
    expect(entrypoint).not.toContain("from './app'");
    expect(entrypoint).not.toContain("from './api/chat'");
  });

  it('does not retain the unauthenticated demo handler or its renderer tree', () => {
    expect(existsSync(resolve(webRoot, 'src/app.ts'))).toBe(false);
    expect(existsSync(resolve(webRoot, 'src/api/chat.ts'))).toBe(false);
    expect(existsSync(resolve(webRoot, 'src/legacy'))).toBe(false);
  });

  it('derives chat identity only from the verified server tenant context', () => {
    const route = readWebFile('src/app/api/chat/route.ts');

    expect(route).toContain('resolveTenantContext(request)');
    expect(route).toContain('workspaceId: tenantCtx.workspaceId');
    expect(route).toContain('userId: tenantCtx.userId');
    expect(route).not.toContain('X-Debo-Workspace');
    expect(route).not.toContain('X-Debo-User');
  });

  it('keeps repository-owned build and deployment wiring off the demo path', () => {
    const productionCompose = readRepoFile('infrastructure/docker/compose.production.yaml');
    const buildWorkflow = readRepoFile('.github/workflows/build-test.yml');

    expect(productionCompose).not.toContain('apps/web/src/app.ts');
    expect(productionCompose).not.toContain('apps/web/src/api/chat.ts');
    expect(buildWorkflow).toContain('bun run build');
  });
});
