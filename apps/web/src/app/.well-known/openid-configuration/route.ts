import { NextResponse } from 'next/server';
import { getOAuthDiscoveryMetadata, getOAuthIssuer, parseOAuthPublicJwk } from '@debo/auth';
export async function GET(_request: Request) {
  const issuer = getOAuthIssuer();
  const publicJwk = parseOAuthPublicJwk();
  if (!issuer || !publicJwk) return NextResponse.json({ error: 'OAuth discovery is unavailable until issuer and RS256 public key are configured' }, { status: 503 });
  return NextResponse.json(getOAuthDiscoveryMetadata(issuer), {
    headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' },
  });
}
