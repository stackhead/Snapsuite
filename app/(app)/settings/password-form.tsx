'use client';

import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import { changePassword } from './actions';

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  const field = 'w-full rounded-lg bg-[#0B0F19] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500';
  return (
    <form action={action} className="space-y-3 max-w-sm">
      <div className="space-y-1">
        <label htmlFor="pw" className="text-sm text-gray-400">New password</label>
        <input id="pw" name="password" type="password" autoComplete="new-password" minLength={8} required className={field} />
      </div>
      <div className="space-y-1">
        <label htmlFor="pw2" className="text-sm text-gray-400">Repeat password</label>
        <input id="pw2" name="confirm" type="password" autoComplete="new-password" minLength={8} required className={field} />
      </div>
      {state && <p role="status" className={`text-sm ${state.ok ? 'text-emerald-400' : 'text-red-400'}`}>{state.msg}</p>}
      <button disabled={pending} className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-medium text-white flex items-center gap-2">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save password
      </button>
    </form>
  );
}
