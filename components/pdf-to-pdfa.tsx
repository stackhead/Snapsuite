'use client';

import { useState } from 'react';
import { Archive, Download, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#14b8a6';
const MAX = 200 * 1024 * 1024;

export function PdfToPdfa() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string; intent: boolean } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large (max 200 MB)'); return; }
    setFile(f); setResult(null);
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('op', 'pdfa');
      form.append('file', file);
      const res = await fetch('/api/pdf', { method: 'POST', body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const blob = await res.blob();
      setResult({ blob, name: file.name.replace(/\.pdf$/i, '') + '_pdfa.pdf', intent: res.headers.get('X-Pdfa-Output-Intent') === 'sRGB' });
      toast.success('Converted to PDF/A-2b');
    } catch (e: any) {
      toast.error(e.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Archive} color={ACCENT} title="PDF to PDF/A" sub="Make an archive-ready PDF/A-2b copy with embedded fonts and sRGB colour, using Ghostscript." />

      <DropZone accept="application/pdf,.pdf" label="Upload a PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {file && (
        <ActionButton onClick={run} busy={busy} busyText="Converting…" color={ACCENT}>
          <Archive className="h-4 w-4" />Convert to PDF/A
        </ActionButton>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-foreground truncate">{result.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · PDF/A-2b{result.intent ? ' · sRGB output intent' : ''}</p>
            </div>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
          {!result.intent && <p className="text-xs text-amber-600">No sRGB colour profile was found on the server, so strict validators will likely reject this file.</p>}
        </div>
      )}

      <div className="flex gap-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: ACCENT }} />
        <p>
          Best effort: Ghostscript fixes most things (fonts, colours, metadata), but it doesn&apos;t validate the result.
          Transparency, attachments, encryption or broken fonts in the original can still make it fail a strict checker.
          If you must prove compliance, check the file with a validator such as veraPDF.
        </p>
      </div>
    </div>
  );
}
