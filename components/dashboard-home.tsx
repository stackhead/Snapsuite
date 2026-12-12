'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORIES, TOOL_MAP, searchTools, type ToolDef } from '@/lib/tools';
import { useUserTools } from '@/components/user-tools-provider';
import { FavouriteButton } from '@/components/app-shell';

function ToolCard({ t }: { t: ToolDef }) {
  return (
    <div className="group relative rounded-xl border border-white/10 bg-[#111827] p-4 hover:border-white/20 hover:bg-[#151d2e] transition-colors">
      <Link href={`/tools/${t.slug}`} className="absolute inset-0 rounded-xl" aria-label={t.name} />
      <div className="flex items-start gap-3">
        <span className="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center" style={{ background: `${t.color}1f` }}>
          <t.icon className="h-5 w-5" style={{ color: t.color }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-white text-sm">{t.name}</p>
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.desc}</p>
        </div>
        <div className="relative z-10 opacity-60 group-hover:opacity-100">
          <FavouriteButton slug={t.slug} />
        </div>
      </div>
    </div>
  );
}

function Grid({ tools }: { tools: ToolDef[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {tools.map(t => <ToolCard key={t.slug} t={t} />)}
    </div>
  );
}

export function DashboardHome({ name }: { name: string | null }) {
  const [q, setQ] = useState('');
  const { favourites, recent } = useUserTools();
  const results = searchTools(q);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">{name ? `Hi, ${name}` : 'Dashboard'}</h1>
          <p className="text-sm text-gray-500">{results.length} tools ready. Everything stays private.</p>
        </div>
        <label className="relative sm:w-72">
          <span className="sr-only">Filter tools</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Filter tools…"
            className="w-full rounded-lg border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-indigo-500"
          />
        </label>
      </div>

      {q.trim() ? (
        results.length ? <Grid tools={results} /> : <p className="text-sm text-gray-500">No tool matches “{q}”.</p>
      ) : (
        <>
          {favourites.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-gray-400">Favourites</h2>
              <Grid tools={favourites.map(s => TOOL_MAP[s])} />
            </section>
          )}
          {recent.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-gray-400">Recently used</h2>
              <Grid tools={recent.slice(0, 4).map(s => TOOL_MAP[s])} />
            </section>
          )}
          {CATEGORIES.map(c => {
            const list = results.filter(t => t.category === c.id);
            return list.length ? (
              <section key={c.id} className="space-y-3">
                <h2 className="text-sm font-medium text-gray-400">{c.name}</h2>
                <Grid tools={list} />
              </section>
            ) : null;
          })}
        </>
      )}
    </div>
  );
}
