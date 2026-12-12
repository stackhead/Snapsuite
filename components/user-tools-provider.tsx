'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase/client';
import { TOOL_MAP } from '@/lib/tools';

interface UserToolsValue {
  favourites: string[];
  recent: string[];
  isFavourite: (slug: string) => boolean;
  toggleFavourite: (slug: string) => void;
  recordUse: (slug: string) => void;
}

const Ctx = createContext<UserToolsValue | null>(null);
const LOCAL_KEY = 'snapsuite.userTools';
const MAX_RECENT = 8;

interface Row { slug: string; favourite: boolean; last_used: string | null }

function readLocal(): Row[] {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]'); } catch { return []; }
}
function writeLocal(rows: Row[]) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(rows)); } catch {}
}

/** Favourites + recent tools: saved in Supabase when signed in, else in this browser. */
export function UserToolsProvider({ userId, children }: { userId: string | null; children: React.ReactNode }) {
  const [rows, setRows] = useState<Row[]>([]);
  const sb = userId ? getBrowserSupabase() : null;

  useEffect(() => {
    if (!sb) { setRows(readLocal()); return; }
    sb.from('user_tools').select('slug, favourite, last_used').then(({ data }: { data: Row[] | null }) => {
      if (data) setRows(data);
    });
  }, [sb]);

  const update = useCallback((slug: string, change: (r: Row) => Row) => {
    setRows(prev => {
      const cur = prev.find(r => r.slug === slug) ?? { slug, favourite: false, last_used: null };
      const next = [...prev.filter(r => r.slug !== slug), change(cur)];
      if (!sb) writeLocal(next);
      return next;
    });
  }, [sb]);

  const toggleFavourite = useCallback((slug: string) => {
    const fav = !rows.find(r => r.slug === slug)?.favourite;
    update(slug, r => ({ ...r, favourite: fav }));
    if (sb) {
      sb.from('user_tools')
        .upsert({ user_id: userId, slug, favourite: fav }, { onConflict: 'user_id,slug' })
        .then(() => {});
    }
  }, [rows, sb, update, userId]);

  const recordUse = useCallback((slug: string) => {
    if (!TOOL_MAP[slug]) return;
    update(slug, r => ({ ...r, last_used: new Date().toISOString() }));
    if (sb) sb.rpc('use_tool', { p_slug: slug }).then(() => {});
  }, [sb, update]);

  const value = useMemo<UserToolsValue>(() => {
    const valid = rows.filter(r => TOOL_MAP[r.slug]);
    const favourites = valid.filter(r => r.favourite).map(r => r.slug)
      .sort((a, b) => TOOL_MAP[a].name.localeCompare(TOOL_MAP[b].name));
    const recent = valid.filter(r => r.last_used)
      .sort((a, b) => (b.last_used ?? '').localeCompare(a.last_used ?? ''))
      .slice(0, MAX_RECENT).map(r => r.slug);
    const favSet = new Set(favourites);
    return { favourites, recent, isFavourite: s => favSet.has(s), toggleFavourite, recordUse };
  }, [rows, toggleFavourite, recordUse]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUserTools() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useUserTools must be used inside UserToolsProvider');
  return v;
}
