'use client';

import { useState } from 'react';
import { Shrink, Download, ArrowRight, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#84cc16';
const MAX = 200 * 1024 * 1024;

type Level = 'screen' | 'ebook' | 'printer';
const LEVELS: Record<Level, { label: string; hint: string }> = {
  screen: { label: 'Smallest', hint: 'Images at 72 DPI: smallest file, fine for reading on screen' },
  ebook: { label: 'Balanced', hint: 'Images at 150 DPI: good quality at a much smaller size' },
  printer: { label: 'High quality', hint: 'Images at 300 DPI: print quality, smaller savings' },
};

export function PdfCompressPro() {
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<Level>('ebook');
  const [busy, setBusy] = useState(false);
  const [notSmaller, setNotSmaller] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string; before: number; level: Level } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large (max 200 MB)'); return; }
    setFile(f); setResult(null); setNotSmaller('');
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null); setNotSmaller('');
    try {
      const form = new FormData();
      form.append('op', 'compress-gs');
      form.append('file', file);
      form.append('level', level);
      const res = await fetch('/api/pdf', { method: 'POST', body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        if (res.status === 422) { setNotSmaller(j.error || 'The compressed file was not smaller.'); return; }
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const blob = await res.blob();
      setResult({ blob, name: file.name.replace(/\.pdf$/i, '') + '_compressed.pdf', before: file.size, level });
      toast.success('PDF compressed');
    } catch (e: any) {
      toast.error(e.message || 'Compression failed');
    } finally {
      setBusy(false);
    }
  };

  const saved = result ? Math.round((1 - result.blob.size / result.before) * 100) : 0;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Shrink} color={ACCENT} title="PDF Compress Pro" sub="Shrink PDFs with Ghostscript on the server. Images are resampled; text stays sharp and selectable." />

      <DropZone accept="application/pdf,.pdf" label="Upload a PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {file && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Compression level</p>
            <Chips value={level} onChange={(v) => { setLevel(v); setNotSmaller(''); }} color={ACCENT}
              options={(Object.keys(LEVELS) as Level[]).map((l) => ({ v: l, label: LEVELS[l].label }))} />
            <p className="text-xs text-muted-foreground">{LEVELS[level].hint}</p>
          </div>
          <ActionButton onClick={run} busy={busy} busyText="Compressing…" color={ACCENT}>
            <Shrink className="h-4 w-4" />Compress PDF
          </ActionButton>
        </div>
      )}

      {notSmaller && (
        <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <p>{notSmaller}</p>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <div className="flex items-center justify-center gap-3 text-sm">
            <span className="text-muted-foreground">{formatBytes(result.before)}</span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
            <span className="text-foreground font-semibold">{formatBytes(result.blob.size)}</span>
            <span className="px-2 py-0.5 rounded-md text-xs font-medium" style={{ backgroundColor: 'rgba(132,204,22,0.15)', color: ACCENT }}>−{saved}%</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground truncate min-w-0">{result.name} · {LEVELS[result.level].label}</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
