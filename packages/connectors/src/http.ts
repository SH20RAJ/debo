export const CONNECTOR_REQUEST_TIMEOUT_MS = 15_000;
export const MAX_CONNECTOR_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_RESPONSE_CHUNKS = 65_536;

export type ConnectorJsonRecord = Record<string, unknown>;

export function isJsonRecord(value: unknown): value is ConnectorJsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Provider base URLs come only from trusted server configuration, never request data. */
export function normalizeHttpsBaseUrl(rawUrl: string, provider: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(provider + ' base URL is invalid.');
  }

  if (
    parsed.protocol !== 'https:' ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(provider + ' base URL must use HTTPS and must not contain credentials, a query, or a fragment.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export async function cancelResponseBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Cancellation is best-effort; callers still fail closed.
  }
}

/** Reads provider JSON with an actual streamed-byte ceiling and sanitized failures. */
export async function readBoundedJsonResponse(
  response: Response,
  provider: string,
  operation: string,
): Promise<unknown> {
  const label = provider + ' ' + operation;
  const contentType = response.headers.get('content-type') || '';
  const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase();
  if (!mediaType || (mediaType !== 'application/json' && !mediaType.endsWith('+json'))) {
    await cancelResponseBody(response);
    throw new Error(label + ' returned a non-JSON response.');
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      await cancelResponseBody(response);
      throw new Error(label + ' returned an invalid Content-Length header.');
    }
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength)) {
      await cancelResponseBody(response);
      throw new Error(label + ' returned an invalid Content-Length header.');
    }
    if (declaredLength > MAX_CONNECTOR_RESPONSE_BYTES) {
      await cancelResponseBody(response);
      throw new Error(label + ' response exceeded the 2 MiB limit.');
    }
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error(label + ' returned an empty response body.');

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  const oversizedMessage = label + ' response exceeded the 2 MiB limit.';
  const chunkLimitMessage = label + ' response exceeded the stream chunk limit.';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_CONNECTOR_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error(oversizedMessage);
      }
      if (chunks.length >= MAX_RESPONSE_CHUNKS) {
        await reader.cancel().catch(() => undefined);
        throw new Error(chunkLimitMessage);
      }
      chunks.push(value);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === oversizedMessage || error.message === chunkLimitMessage)
    ) {
      throw error;
    }
    throw new Error(label + ' response could not be read.');
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(label + ' returned invalid UTF-8.');
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(label + ' returned invalid JSON.');
  }
}

