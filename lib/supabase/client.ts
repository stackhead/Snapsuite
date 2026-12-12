'use client';

import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from './config';

let client: ReturnType<typeof createBrowserClient> | null = null;

/** Browser client, or null when Supabase isn't configured (local mode). */
export function getBrowserSupabase() {
  if (!supabaseReady) return null;
  if (!client) client = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
