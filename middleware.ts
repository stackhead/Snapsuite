import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { checkBasicAuth, createAuthChallenge } from './lib/auth';

export function middleware(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const isAuthenticated = checkBasicAuth(authHeader);

  if (!isAuthenticated) {
    return createAuthChallenge();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
