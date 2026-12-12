import { AppShell } from '@/components/app-shell';
import { UserToolsProvider } from '@/components/user-tools-provider';
import { getUser } from '@/lib/supabase/server';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <UserToolsProvider userId={user?.id ?? null}>
      <AppShell email={user?.email ?? null}>{children}</AppShell>
    </UserToolsProvider>
  );
}
