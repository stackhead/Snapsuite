import { DashboardHome } from '@/components/dashboard-home';
import { getUser } from '@/lib/supabase/server';

export default async function DashboardPage() {
  const user = await getUser();
  const name = (user?.user_metadata?.name as string | undefined) ?? user?.email?.split('@')[0] ?? null;
  return <DashboardHome name={name} />;
}
