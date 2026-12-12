import { getUser } from '@/lib/supabase/server';
import { PasswordForm } from './password-form';

export const metadata = { title: 'Settings · Snapsuite' };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ setPassword?: string }> }) {
  const user = await getUser();
  const { setPassword } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <section className="rounded-2xl border bg-card p-6 shadow-sm space-y-4">
        <div>
          <h2 className="font-medium">Account</h2>
          <p className="text-sm text-muted-foreground">{user?.email ?? 'Local mode: no account.'}</p>
        </div>
        {user && (
          <>
            {setPassword && <p className="text-sm rounded-lg bg-amber-50 px-3 py-2 text-amber-800">Welcome! Set a password to finish your account.</p>}
            <PasswordForm />
          </>
        )}
      </section>
    </div>
  );
}
