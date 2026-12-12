import { notFound } from 'next/navigation';
import { TOOL_MAP } from '@/lib/tools';
import { ToolPage } from '@/components/tool-page';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = TOOL_MAP[(await params).slug];
  return { title: t ? `${t.name} · Snapsuite` : 'Snapsuite' };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!TOOL_MAP[slug]) notFound();
  return <ToolPage slug={slug} />;
}
