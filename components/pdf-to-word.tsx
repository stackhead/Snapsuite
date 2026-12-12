'use client';

import { useState } from 'react';
import { FileType, Download, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#0ea5e9';
const MAX = 200 * 1024 * 1024;

export function PdfToWord() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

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
      form.append('op', 'pdf-to-word');
      form.append('file', file);
      const blob = await postForBlob('/api/pdf', form);
      setResult({ blob, name: file.name.replace(/\.pdf$/i, '') + '.docx' });
      toast.success('Converted to Word');
    } catch (e: any) {
      toast.error(e.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileType} color={ACCENT} title="PDF to Word" sub="Convert a PDF into an editable Word (.docx) file on the server with LibreOffice." />

      <DropZone accept="application/pdf,.pdf" label="Upload a PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      <div className="flex gap-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: ACCENT }} />
        <p>
          The Word file keeps the original look: each line of text becomes a text box at the same spot on the page,
          with images kept. Good for copying text and small edits; long text won&apos;t reflow like a normal Word document.
          Scanned PDFs contain only pictures, so run them through OCR first.
        </p>
      </div>

      {file && (
        <ActionButton onClick={run} busy={busy} busyText="Converting…" color={ACCENT}>
          <FileType className="h-4 w-4" />Convert to Word
        </ActionButton>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-foreground truncate">{result.name}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)}</p>
          </div>
          <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
            <Download className="h-4 w-4" />Download .docx
          </button>
        </div>
      )}
    </div>
  );
}
