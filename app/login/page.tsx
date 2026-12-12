import { Zap } from 'lucide-react';
import { supabaseReady } from '@/lib/supabase/config';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in · Snapsuite' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = '/', error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-blue-50 via-white to-white px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 justify-center mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary shadow-md">
            <Zap className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-2xl font-semibold tracking-tight">Snapsuite</span>
        </div>
        <div className="rounded-2xl border bg-card p-7 shadow-lg shadow-blue-100/60">
          <h1 className="text-lg font-semibold">Sign in</h1>
          <p className="mb-5 text-sm text-muted-foreground">Team access only. Ask an admin for an invite.</p>
          {error === 'link' && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">That link has expired. Ask for a new invite.</p>}
          {error === 'denied' && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">This account doesn’t have access. Ask an admin.</p>}
          {supabaseReady ? (
            <LoginForm next={next} />
          ) : (
            <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <p>Login isn’t set up yet.</p>
              <p className="text-amber-800">
                Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to
                <code> .env.local</code>, or set <code>AUTH_DISABLED=1</code> to run locally without login.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
