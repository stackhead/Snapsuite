import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_KEY, SUPABASE_URL, authDisabled, emailAllowed, supabaseReady } from './lib/supabase/config';

const PUBLIC_PATHS = ['/login', '/auth/'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(p => pathname.startsWith(p));
  const isApi = pathname.startsWith('/api/');

  if (authDisabled) return NextResponse.next();

  const deny = (reason?: 'denied') => {
    if (isApi) return NextResponse.json({ error: reason ? 'No access' : 'Please sign in' }, { status: reason ? 403 : 401 });
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = reason ? '?error=denied' : pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  };

  // Not configured: only the login page (which explains the setup) is reachable.
  if (!supabaseReady) return isPublic ? NextResponse.next() : deny();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: list => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refreshes the session cookie and verifies the user with Supabase.
  const { data } = await supabase.auth.getUser();

  if (!data.user && !isPublic) return deny();
  if (data.user && !emailAllowed(data.user.email)) {
    return isPublic ? response : deny('denied');
  }
  if (data.user && pathname === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|favicon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
