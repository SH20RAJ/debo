import { ValidationError } from '@debo/types';

export function sanitizeFilename(filename: string): string {
  // Strip null bytes and traversal sequences
  let sanitized = filename
    .replace(/\0/g, '')
    .replace(/(\.\.[\/\\])+/g, '')
    .replace(/[^\w\.\-\s]/gi, '_')
    .trim();

  while (sanitized.includes('..')) {
    sanitized = sanitized.replace(/\.\./g, '');
  }

  sanitized = sanitized.replace(/^_+/, '').trim();

  if (!sanitized) {
    throw new ValidationError('Invalid or empty filename');
  }

  return sanitized;
}

export function buildSourceStorageKey(
  workspaceId: string,
  sourceId: string,
  filename: string,
): string {
  if (!workspaceId.startsWith('wsp_')) {
    throw new ValidationError(`Invalid workspaceId prefix: '${workspaceId}'`);
  }
  if (!sourceId.startsWith('src_')) {
    throw new ValidationError(`Invalid sourceId prefix: '${sourceId}'`);
  }

  const cleanFile = sanitizeFilename(filename);
  return `workspaces/${workspaceId}/sources/${sourceId}/${cleanFile}`;
}

/** Validate that a persisted source key belongs to the exact tenant/source pair. */
export function isSourceStorageKeyFor(workspaceId: string, sourceId: string, storageKey: string): boolean {
  if (!/^wsp_[A-Za-z0-9_-]{1,120}$/.test(workspaceId)) return false;
  if (!/^src_[A-Za-z0-9_-]{1,120}$/.test(sourceId)) return false;
  const prefix = `workspaces/${workspaceId}/sources/${sourceId}/`;
  if (!storageKey.startsWith(prefix)) return false;
  const filename = storageKey.slice(prefix.length);
  const containsControlCharacters = filename.split('').some((character) => {
    const code = character.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
  if (!filename || filename.length > 255 || filename === '.' || filename === '..' ||
      filename.includes('/') || filename.includes('\\') || containsControlCharacters) return false;
  try { return sanitizeFilename(filename) === filename; } catch { return false; }
}
