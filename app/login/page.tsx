import { Zap } from 'lucide-react';
import { supabaseReady } from '@/lib/supabase/config';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in · Snapsuite' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = '/', error } = await searchParams;
  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-[#0B0F19]">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 justify-center mb-8">
          <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-semibold text-white">Snapsuite</span>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111827] p-6 shadow-2xl">
          <h1 className="text-lg font-semibold text-white">Sign in</h1>
          <p className="text-sm text-gray-500 mb-5">Team access only. Ask an admin for an invite.</p>
          {error === 'link' && <p className="text-sm text-red-400 mb-4">That link has expired. Ask for a new invite.</p>}
          {error === 'denied' && <p className="text-sm text-red-400 mb-4">This account doesn’t have access. Ask an admin.</p>}
          {supabaseReady ? (
            <LoginForm next={next} />
          ) : (
            <div className="text-sm text-amber-300 space-y-2">
              <p>Login isn’t set up yet.</p>
              <p className="text-gray-400">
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
