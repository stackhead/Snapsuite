'use client';

import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import { changePassword } from './actions';

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  const field = 'w-full rounded-lg border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';
  return (
    <form action={action} className="space-y-3 max-w-sm">
      <div className="space-y-1">
        <label htmlFor="pw" className="text-sm font-medium">New password</label>
        <input id="pw" name="password" type="password" autoComplete="new-password" minLength={8} required className={field} />
      </div>
      <div className="space-y-1">
        <label htmlFor="pw2" className="text-sm font-medium">Repeat password</label>
        <input id="pw2" name="confirm" type="password" autoComplete="new-password" minLength={8} required className={field} />
      </div>
      {state && <p role="status" className={`text-sm ${state.ok ? 'text-emerald-600' : 'text-destructive'}`}>{state.msg}</p>}
      <button disabled={pending} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-60">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save password
      </button>
    </form>
  );
}
