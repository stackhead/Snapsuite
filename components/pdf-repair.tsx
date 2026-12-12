'use client';

import { useState } from 'react';
import { Wrench, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#a855f7';
const MAX = 200 * 1024 * 1024;

export function PdfRepair() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string; method: string } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large (max 200 MB)'); return; }
    setFile(f); setResult(null); setError('');
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null); setError('');
    try {
      const form = new FormData();
      form.append('op', 'repair');
      form.append('file', file);
      const res = await fetch('/api/pdf', { method: 'POST', body: form });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const blob = await res.blob();
      setResult({ blob, name: file.name.replace(/\.pdf$/i, '') + '_repaired.pdf', method: res.headers.get('X-Repair-Method') || 'qpdf' });
      toast.success('PDF repaired');
    } catch (e: any) {
      setError(e.message || 'Repair failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Wrench} color={ACCENT} title="Repair PDF" sub="Fix PDFs that won't open or show errors: rebuilds the file structure with qpdf, falling back to Ghostscript." />

      <DropZone accept="application/pdf,.pdf" label="Upload a damaged PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {file && (
        <ActionButton onClick={run} busy={busy} busyText="Repairing…" color={ACCENT}>
          <Wrench className="h-4 w-4" />Repair PDF
        </ActionButton>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-foreground truncate">{result.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · fixed with {result.method === 'ghostscript' ? 'Ghostscript' : 'qpdf'}</p>
            </div>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
          {result.method === 'ghostscript' && (
            <p className="text-xs text-muted-foreground">The file was badly damaged, so it was rebuilt page by page. Check that every page is there; form fields and bookmarks may be lost.</p>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">Password-protected PDFs need to be unlocked first. Pages whose data is missing can&apos;t be brought back.</p>
    </div>
  );
}
