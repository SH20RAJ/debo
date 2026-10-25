import { NextResponse } from 'next/server';
import { getJwksMetadata } from '@debo/auth';

export async function GET() {
  const jwks = getJwksMetadata();
  return NextResponse.json(jwks, {
    headers: {
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
