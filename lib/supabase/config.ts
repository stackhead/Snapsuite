export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** Supabase is set up when both public values exist. */
export const supabaseReady = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Local-only escape hatch: AUTH_DISABLED=1 skips login (never use on a public server). */
export const authDisabled = process.env.AUTH_DISABLED === '1';

/**
 * Optional second lock for invite-only teams: ALLOWED_EMAILS="ali@x.com,@ilaaj.ai"
 * (exact emails or whole @domains). Empty = any account that exists in Supabase.
 */
export function emailAllowed(email: string | undefined | null) {
  const list = (process.env.ALLOWED_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return true;
  const e = (email ?? '').toLowerCase();
  return list.some(rule => (rule.startsWith('@') ? e.endsWith(rule) : e === rule));
}
