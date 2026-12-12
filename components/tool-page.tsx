'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
import { CATEGORIES, TOOL_MAP } from '@/lib/tools';
import { ToolLoader } from '@/components/tool-loader';
import { FavouriteButton } from '@/components/app-shell';
import { useUserTools } from '@/components/user-tools-provider';

export function ToolPage({ slug }: { slug: string }) {
  const t = TOOL_MAP[slug];
  const { recordUse } = useUserTools();
  const category = CATEGORIES.find(c => c.id === t.category)?.name;

  useEffect(() => { recordUse(slug); }, [slug, recordUse]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center gap-2">
        <nav className="flex items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-foreground">Dashboard</Link>
          <ChevronRight className="h-3 w-3" />
          <span>{category}</span>
        </nav>
        <div className="ml-auto"><FavouriteButton slug={slug} /></div>
      </div>
      <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
        <ToolLoader slug={slug} />
      </div>
    </div>
  );
}
