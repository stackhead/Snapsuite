'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FileCode2, X, Copy, Check, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, inputCls, downloadBlob } from './tool-ui';
import { isPdfFile, loadPdfFile, getTextBoxes, groupIntoLines, buildMarkdown, baseName, type LoadedPdf, type TextLine } from '@/lib/pdf-client';

const ACCENT = '#06b6d4';

/** Minimal, safe renderer for the Markdown subset this tool produces (no HTML injection). */
function MdPreview({ md }: { md: string }) {
  const blocks: ReactNode[] = [];
  const lines = md.split('\n');
  let i = 0, k = 0;
  const inline = (s: string) => s;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim() || /^<!--.*-->$/.test(l.trim())) { i++; continue; }
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const lvl = h[1].length;
      const cls = lvl === 1 ? 'text-2xl font-bold mt-4' : lvl === 2 ? 'text-xl font-semibold mt-3' : 'text-lg font-semibold mt-2';
      blocks.push(<p key={k++} role="heading" aria-level={lvl} className={`${cls} text-foreground`}>{inline(h[2])}</p>);
      i++; continue;
    }
    if (/^---+$/.test(l.trim())) { blocks.push(<hr key={k++} className="border-border my-3" />); i++; continue; }
    if (/^\|/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|/.test(lines[i])) {
        if (!/^\|(\s*---\s*\|)+$/.test(lines[i].replace(/\s/g, ' '))) rows.push(lines[i].replace(/\\\|/g, '\u0000').replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/\u0000/g, '|')));
        i++;
      }
      blocks.push(
        <div key={k++} className="overflow-x-auto"><table className="text-sm border-collapse my-2">
          <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => ri === 0
            ? <th key={ci} className="border border-input px-2 py-1 text-left text-foreground">{c}</th>
            : <td key={ci} className="border border-border px-2 py-1">{c}</td>)}</tr>)}</tbody>
        </table></div>,
      );
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l);
      const items: string[] = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) { items.push(lines[i].replace(/^(- |\d+\. )/, '')); i++; }
      const Tag = ordered ? 'ol' : 'ul';
      blocks.push(<Tag key={k++} className={`${ordered ? 'list-decimal' : 'list-disc'} pl-6 space-y-0.5`}>{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</Tag>);
      continue;
    }
    blocks.push(<p key={k++} className="leading-relaxed">{inline(l)}</p>);
    i++;
  }
  return <div dir="auto" className="space-y-2 text-sm text-foreground/80">{blocks}</div>;
}

export function PdfToMarkdown() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [pages, setPages] = useState<TextLine[][] | null>(null);
  const [progress, setProgress] = useState('');
  const [pageBreaks, setPageBreaks] = useState(false);
  const [headings, setHeadings] = useState(true);
  const [tables, setTables] = useState(true);
  const [view, setView] = useState<'md' | 'preview'>('preview');
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      setPdf(p); setPages(null); setEdited(null);
      const out: TextLine[][] = [];
      for (let i = 1; i <= p.doc.numPages; i++) {
        setProgress(`Reading page ${i} of ${p.doc.numPages}…`);
        out.push(groupIntoLines(await getTextBoxes(await p.doc.getPage(i))));
      }
      setPages(out);
      if (!out.some((pg) => pg.length)) toast.info('No text found — this looks like a scanned PDF. Run “OCR PDF” first.');
    } catch (e: any) { toast.error(e.message); } finally { setProgress(''); }
  };

  const generated = useMemo(() => (pages ? buildMarkdown(pages, { pageBreaks, headings, tables }) : ''), [pages, pageBreaks, headings, tables]);
  const md = edited ?? generated;
  useEffect(() => setEdited(null), [generated]);

  const name = pdf ? `${baseName(pdf.name)}.md` : 'document.md';

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileCode2} color={ACCENT} title="PDF → Markdown" sub="Pull the text out of a PDF as clean Markdown: headings, paragraphs, lists and simple tables." />

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF" />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
          <button onClick={() => { setPdf(null); setPages(null); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
        </div>
      )}

      {progress && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{progress}</p>}

      {pages && (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-foreground/80">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-cyan-500" checked={headings} onChange={(e) => setHeadings(e.target.checked)} />Detect headings (bigger text → #, ##)</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-cyan-500" checked={tables} onChange={(e) => setTables(e.target.checked)} />Detect tables</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-cyan-500" checked={pageBreaks} onChange={(e) => setPageBreaks(e.target.checked)} />Keep page breaks</label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Chips value={view} onChange={setView} color={ACCENT} options={[{ v: 'preview', label: 'Preview' }, { v: 'md', label: 'Markdown' }]} />
            <div className="ml-auto flex gap-2">
              <button onClick={async () => { await navigator.clipboard.writeText(md); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-black" style={{ backgroundColor: ACCENT }}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}
              </button>
              <button onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), name)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 border border-input"><Download className="h-3.5 w-3.5" />Download .md</button>
            </div>
          </div>

          {view === 'md' ? (
            <textarea aria-label="Markdown" dir="auto" className={`${inputCls} min-h-[420px] font-mono text-[13px] leading-relaxed`} value={md} onChange={(e) => setEdited(e.target.value)} />
          ) : (
            <div className="rounded-lg border border-border bg-muted/50 p-4 max-h-[600px] overflow-auto">
              {md.trim() ? <MdPreview md={md} /> : <p className="text-sm text-muted-foreground">No text found.</p>}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Layout is rebuilt from text positions, so complex layouts (columns, forms) may need small fixes. You can edit in the Markdown tab before copying.</p>
        </>
      )}
    </div>
  );
}
