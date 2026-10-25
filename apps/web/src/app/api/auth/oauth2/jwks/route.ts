import { NextResponse } from 'next/server';
import { getJwksMetadata, parseOAuthPublicJwk } from '@debo/auth';
export async function GET() {
  const publicJwk = parseOAuthPublicJwk();
  if (!publicJwk) return NextResponse.json({ error: 'OAuth public signing key is not configured' }, { status: 503 });
  return NextResponse.json(getJwksMetadata(publicJwk), {
    headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' },
  });
}
