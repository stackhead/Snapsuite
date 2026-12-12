'use server';

import { getServerSupabase } from '@/lib/supabase/server';

export async function changePassword(_prev: { ok: boolean; msg: string } | null, form: FormData) {
  const sb = await getServerSupabase();
  if (!sb) return { ok: false, msg: 'Login is not set up.' };
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (password.length < 8) return { ok: false, msg: 'Use at least 8 characters.' };
  if (password !== confirm) return { ok: false, msg: 'The two passwords don’t match.' };
  const { error } = await sb.auth.updateUser({ password });
  return error ? { ok: false, msg: error.message } : { ok: true, msg: 'Password saved.' };
}
