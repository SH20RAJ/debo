export type BoundedJsonResult =
  | { ok: true; value: unknown }
  | {
      ok: false;
      status: 400 | 413;
      code: 'INVALID_JSON_BODY' | 'PAYLOAD_TOO_LARGE';
      error: string;
    };

/**
 * Read and parse a JSON body with a strict streamed-byte ceiling. Content-Length
 * is an early-rejection hint only; the actual body stream is always counted.
 */
export async function readBoundedJsonBody(
  request: Request,
  maxBytes: number,
  bodyLabel = 'Request',
): Promise<BoundedJsonResult> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError('maxBytes must be a positive safe integer');
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\\d+$/.test(contentLength)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JSON_BODY',
        error: 'Invalid Content-Length header.',
      };
    }

    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_JSON_BODY',
        error: 'Invalid Content-Length header.',
      };
    }

    if (declaredLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `${bodyLabel} body must not exceed ${maxBytes} bytes.`,
      };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'A JSON request body is required.',
    };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // The size violation remains authoritative if cancellation fails.
        }
        return {
          ok: false,
          status: 413,
          code: 'PAYLOAD_TOO_LARGE',
          error: `${bodyLabel} body must not exceed ${maxBytes} bytes.`,
        };
      }

      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'Unable to read the JSON request body.',
    };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'The JSON request body must be valid UTF-8.',
    };
  }

  try {
    return { ok: true, value: JSON.parse(decoded) as unknown };
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_JSON_BODY',
      error: 'Invalid JSON body.',
    };
  }
}
