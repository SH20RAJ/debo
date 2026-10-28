import { NextResponse } from 'next/server';
import { hasBrowserSessionCredential } from '@/lib/auth';

/**
 * Validates the browser origin for cookie-authenticated state-changing requests.
 * Prefer Origin; use Referer only when Origin is absent. Missing, opaque, malformed,
 * and cross-origin values fail closed.
 */
export function isSameOriginRequest(
  request: Pick<Request, 'url' | 'headers'>,
): boolean {
  try {
    const requestOrigin = new URL(request.url).origin;
    const origin = request.headers.get('origin');

    if (origin !== null) {
      if (!origin || origin === 'null') return false;
      const parsedOrigin = new URL(origin);
      return parsedOrigin.origin === origin && parsedOrigin.origin === requestOrigin;
    }

    const referer = request.headers.get('referer');
    if (!referer) return false;
    return new URL(referer).origin === requestOrigin;
  } catch {
    return false;
  }
}

/**
 * Rejects cross-origin state-changing requests authenticated by an ambient
 * Better Auth session cookie. Explicit Authorization credentials are not
 * ambient browser credentials and are handled by their own scope policies.
 */
export function rejectCrossOriginSessionMutation(request: Request): Response | null {
  if (!hasBrowserSessionCredential(request) || isSameOriginRequest(request)) return null;

  return NextResponse.json(
    {
      error: 'Cross-origin session mutation rejected',
      code: 'CSRF_ORIGIN_REJECTED',
    },
    {
      status: 403,
      headers: {
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
