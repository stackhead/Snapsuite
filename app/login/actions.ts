'use server';

import { redirect } from 'next/navigation';
import { getServerSupabase } from '@/lib/supabase/server';
import { emailAllowed } from '@/lib/supabase/config';

function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/';
}

export async function signIn(_prev: string | null, form: FormData): Promise<string | null> {
  const sb = await getServerSupabase();
  if (!sb) return 'Login is not set up yet (Supabase keys missing).';
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || !password) return 'Enter your email and password.';
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message;
  if (!emailAllowed(email)) {
    await sb.auth.signOut();
    return 'This account doesn’t have access. Ask an admin.';
  }
  redirect(safeNext(form.get('next')));
}

export async function signOut() {
  const sb = await getServerSupabase();
  await sb?.auth.signOut();
  redirect('/login');
}
