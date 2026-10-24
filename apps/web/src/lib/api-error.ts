import { DeboError } from '@debo/types';
import { NextResponse } from 'next/server';

/**
 * Convert expected domain/auth errors into safe HTTP responses.
 * Unexpected internal errors are logged server-side but never leaked to clients.
 */
export function apiErrorResponse(error: unknown, operation: string): Response {
  if (error instanceof DeboError) {
    if (error.statusCode >= 500) {
      console.error(`[${operation}]`, error);
      return NextResponse.json(
        { error: 'Service temporarily unavailable', code: error.code },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode },
    );
  }

  if (error instanceof Error) {
    if (error.message.includes('Forbidden')) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (
      error.message.includes('Unauthorized') ||
      error.message.includes('Authentication') ||
      error.message.includes('unauthenticated')
    ) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
  }

  console.error(`[${operation}]`, error);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}
