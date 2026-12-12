'use client';

import { useState } from 'react';
import { Archive, Download, Info, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, downloadBlob, formatBytes } from './tool-ui';
import { pdfToPdfa, fileBytes, pdfBlob, bigPdfWarning, PdfWasmError } from '@/lib/pdf-wasm';

const ACCENT = '#14b8a6';
const MAX = 500 * 1024 * 1024;

export function PdfToPdfaWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string; intent: boolean } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large for the browser (max 500 MB)'); return; }
    setFile(f); setResult(null); setError('');
  };

  const run = async () => {
    if (!file || busy) return;
    setBusy(true); setResult(null); setError('');
    try {
      const { data, intent } = await pdfToPdfa(await fileBytes(file));
      setResult({ blob: pdfBlob(data), name: file.name.replace(/\.pdf$/i, '') + '_pdfa.pdf', intent });
      toast.success('Converted to PDF/A-2b');
    } catch (e: any) {
      setError(e instanceof PdfWasmError ? e.message : e?.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  };

  const warn = file ? bigPdfWarning(file.size) : null;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Archive} color={ACCENT} title="PDF to PDF/A" sub="Make an archive-ready PDF/A-2b copy with embedded fonts and sRGB colour, using Ghostscript in your browser." />

      <DropZone accept="application/pdf,.pdf" label="Upload a PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {warn && (
        <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" /><p>{warn}</p>
        </div>
      )}

      {file && (
        <ActionButton onClick={run} busy={busy} busyText="Converting…" color={ACCENT}>
          <Archive className="h-4 w-4" />Convert to PDF/A
        </ActionButton>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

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
          {!result.intent && (
            <p className="text-xs text-amber-600">The sRGB colour profile could not be loaded in your browser (it is built into the engine, with a download as backup), so the file has no output intent and strict validators will likely reject it. Try again with an internet connection, or use the PC version.</p>
          )}
        </div>
      )}

      <div className="flex gap-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: ACCENT }} />
        <p>
          Best effort: Ghostscript fixes most things (fonts, colours, metadata), but it doesn&apos;t validate the result.
          Transparency, attachments, encryption or broken fonts in the original can still make it fail a strict checker.
          If you must prove compliance, check the file with a validator such as veraPDF. The first use downloads Ghostscript (about 16 MB, then cached); everything runs on your device.
        </p>
      </div>
    </div>
  );
}
