import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { getServerSupabase } from '@/lib/supabase/server';

// Invite and password-reset emails land here. The user then sets a password in Settings.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const token_hash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const sb = await getServerSupabase();
  const to = url.clone();
  to.search = '';

  if (sb && token_hash && type) {
    const { error } = await sb.auth.verifyOtp({ token_hash, type });
    if (!error) {
      to.pathname = '/settings';
      if (type === 'invite' || type === 'recovery') to.searchParams.set('setPassword', '1');
      return NextResponse.redirect(to);
    }
  }
  to.pathname = '/login';
  to.searchParams.set('error', 'link');
  return NextResponse.redirect(to);
}
