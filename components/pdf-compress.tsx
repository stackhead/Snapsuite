'use client';

import { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { Minimize2, Download, X, TriangleAlert, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
}

const ACCENT = '#22c55e';
const MAX_PIXELS = 25_000_000;

type Level = 'small' | 'medium' | 'high';
const LEVELS: Record<Level, { dpi: number; q: number; label: string; hint: string }> = {
  small: { dpi: 72, q: 0.5, label: 'Small', hint: '72 DPI · JPEG 50% — smallest file, fine for screens' },
  medium: { dpi: 110, q: 0.65, label: 'Medium', hint: '110 DPI · JPEG 65% — good balance' },
  high: { dpi: 150, q: 0.8, label: 'High', hint: '150 DPI · JPEG 80% — sharper, good for printing' },
};

type Result = { ok: true; blob: Blob; level: Level } | { ok: false; size: number; level: Level };

function canvasToBlob(c: HTMLCanvasElement, q: number) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode page'))), 'image/jpeg', q));
}

export function PdfCompress() {
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<Level>('medium');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    setFile(f);
    setResult(null);
  };

  const compress = async () => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const { dpi, q } = LEVELS[level];
      const src = new Uint8Array(await file.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: src }).promise;
      const out = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i++) {
        setProgress(`Page ${i} of ${pdf.numPages}…`);
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        let s = dpi / 72;
        if (vp1.width * vp1.height * s * s > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (vp1.width * vp1.height));
        const viewport = page.getViewport({ scale: s });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const jpg = new Uint8Array(await (await canvasToBlob(canvas, q)).arrayBuffer());
        canvas.width = canvas.height = 0;
        page.cleanup();
        const img = await out.embedJpg(jpg);
        const p = out.addPage([vp1.width, vp1.height]);
        p.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      }
      await pdf.destroy();
      out.setProducer('Snapsuite');
      const bytes = await out.save();
      if (bytes.length >= file.size) {
        setResult({ ok: false, size: bytes.length, level });
      } else {
        setResult({ ok: true, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), level });
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.name === 'PasswordException' ? 'This PDF is password-protected' : e?.message || 'Could not compress this PDF');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const base = (file?.name || 'document').replace(/\.pdf$/i, '');
  const after = result ? (result.ok ? result.blob.size : result.size) : 0;
  const pct = file && after ? Math.round((1 - after / file.size) * 100) : 0;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Minimize2} color={ACCENT} title="Compress PDF" sub="Make a PDF smaller by re-saving each page as a compressed image. Runs in your browser — nothing is uploaded." />

      <div className="flex gap-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-sm text-amber-200" role="note">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          Every page becomes a picture, so <strong>text will no longer be selectable or searchable</strong> and links are removed.
          This works best for <strong>scanned PDFs</strong> and photo-heavy files. Keep your original.
        </p>
      </div>

      {!file ? (
        <DropZone accept="application/pdf,.pdf" onFiles={pick} label="Choose a PDF" color={ACCENT} />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <Minimize2 className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {formatBytes(file.size)}</span>
          <button onClick={() => { setFile(null); setResult(null); }} aria-label="Remove PDF" className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button>
        </div>
      )}

      {file && (
        <>
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground" id="pc-level">Quality</p>
            <div role="group" aria-labelledby="pc-level">
              <Chips value={level} onChange={(v) => { setLevel(v); setResult(null); }} color={ACCENT}
                options={(Object.keys(LEVELS) as Level[]).map((k) => ({ v: k, label: LEVELS[k].label }))} />
            </div>
            <p className="text-xs text-muted-foreground">{LEVELS[level].hint}</p>
          </div>

          <ActionButton onClick={compress} busy={busy} busyText={progress ? `Compressing · ${progress}` : 'Compressing…'} color={ACCENT}>
            <Minimize2 className="h-4 w-4" />Compress PDF
          </ActionButton>

          {result && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4" aria-live="polite">
              <div className="flex items-center justify-center gap-3 text-lg font-semibold">
                <span className="text-foreground/80">{formatBytes(file.size)}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span style={{ color: result.ok ? ACCENT : '#f87171' }}>{formatBytes(after)}</span>
              </div>
              {result.ok ? (
                <>
                  <p className="text-center text-sm text-muted-foreground">{pct}% smaller with “{LEVELS[result.level].label}”</p>
                  <ActionButton onClick={() => downloadBlob(result.blob, `${base}-compressed.pdf`)} color={ACCENT}>
                    <Download className="h-4 w-4" />Download compressed PDF
                  </ActionButton>
                </>
              ) : (
                <p className="text-center text-sm text-red-700">
                  The result would be bigger than your original, so it wasn’t saved.
                  {result.level !== 'small' ? ' Try “Small”, or the' : ' The'} PDF is probably already well compressed (typical for text-only PDFs).
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
