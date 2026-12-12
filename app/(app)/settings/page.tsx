import { getUser } from '@/lib/supabase/server';
import { PasswordForm } from './password-form';

export const metadata = { title: 'Settings · Snapsuite' };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ setPassword?: string }> }) {
  const user = await getUser();
  const { setPassword } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold text-white">Settings</h1>
      <section className="rounded-xl border border-white/10 bg-[#111827] p-6 space-y-4">
        <div>
          <h2 className="font-medium text-white">Account</h2>
          <p className="text-sm text-gray-500">{user?.email ?? 'Local mode: no account.'}</p>
        </div>
        {user && (
          <>
            {setPassword && <p className="text-sm text-amber-300">Welcome! Set a password to finish your account.</p>}
            <PasswordForm />
          </>
        )}
      </section>
    </div>
  );
}
