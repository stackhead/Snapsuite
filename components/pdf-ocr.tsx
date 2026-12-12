'use client';

import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ScanSearch, X, Download, Copy, Check, Loader2, Minus, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import {
  isPdfFile, loadPdfFile, renderPage, canvasToBytes, pdfBlob, baseName, placeBox, placeText, getTextBoxes, friendlyPdfError, type LoadedPdf,
} from '@/lib/pdf-client';

const ACCENT = '#84cc16';

type Lang = 'eng' | 'urd' | 'eng+urd';
interface Status { state: 'waiting' | 'reading' | 'done' | 'skipped' | 'error'; pct: number; note?: string }

/** Fallback text layer: place each OCR word as invisible Helvetica text (Latin characters only). */
function drawWords(page: PDFPage, font: PDFFont, blocks: any[] | null, k: number) {
  let placed = 0;
  (blocks || []).forEach((b) => b.paragraphs?.forEach((p: any) => p.lines?.forEach((l: any) => l.words?.forEach((w: any) => {
    const text = Array.from(String(w.text || '')).filter((ch) => { try { font.encodeText(ch); return true; } catch { return false; } }).join('');
    if (!text.trim()) return;
    const x = w.bbox.x0 / k, y1 = w.bbox.y1 / k, wpt = (w.bbox.x1 - w.bbox.x0) / k, hpt = (w.bbox.y1 - w.bbox.y0) / k;
    const unit = font.widthOfTextAtSize(text, 1) || 1;
    const size = Math.max(2, Math.min(hpt * 1.3, wpt / unit));
    page.drawText(text, { ...placeText(page, x, y1 - hpt * 0.18), size, font, opacity: 0 });
    placed++;
  }))));
  return placed;
}

export function PdfOcr() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [lang, setLang] = useState<Lang>('eng');
  const [dpi, setDpi] = useState<'200' | '300'>('200');
  const [skipText, setSkipText] = useState(true);
  const [status, setStatus] = useState<Status[]>([]);
  const [busy, setBusy] = useState(false);
  const [texts, setTexts] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const cancel = useRef(false);

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      setPdf(p); setStatus(p.pages.map(() => ({ state: 'waiting', pct: 0 }))); setTexts([]); setResult(null);
    } catch (e: any) { toast.error(e.message); }
  };

  const setSt = (i: number, s: Status) => setStatus((p) => p.map((x, j) => (j === i ? s : x)));

  const run = async () => {
    if (!pdf) return;
    setBusy(true); cancel.current = false; setResult(null); setTexts([]);
    setStatus(pdf.pages.map(() => ({ state: 'waiting', pct: 0 })));
    let worker: any = null;
    try {
      let out: PDFDocument;
      let rebuild = false;
      try {
        out = await PDFDocument.load(pdf.bytes, { ignoreEncryption: true });
      } catch (e) { throw new Error(friendlyPdfError(e)); }
      if (out.isEncrypted) { out = await PDFDocument.create(); rebuild = true; }
      const font = await out.embedFont(StandardFonts.Helvetica);

      const cur = { i: 0 };
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker(lang, 1, {
        logger: (m: any) => { if (m.status === 'recognizing text') setSt(cur.i, { state: 'reading', pct: Math.round(m.progress * 100) }); },
      });
      const s = parseInt(dpi, 10) / 72;
      await worker.setParameters({ user_defined_dpi: dpi });
      const allText: string[] = [];
      let done = 0;

      for (let i = 0; i < pdf.pages.length; i++) {
        if (cancel.current) throw new Error('Stopped');
        cur.i = i;
        const jsPage = await pdf.doc.getPage(i + 1);
        const { w, h } = pdf.pages[i];
        if (skipText && !rebuild) {
          const existing = (await getTextBoxes(jsPage)).map((b) => b.str).join('').trim();
          if (existing.length > 20) {
            allText.push(existing); setSt(i, { state: 'skipped', pct: 100, note: 'already has text' }); continue;
          }
        }
        setSt(i, { state: 'reading', pct: 0 });
        const canvas = await renderPage(jsPage, s);
        const k = canvas.width / w; // pixels per point actually used
        const { data } = await worker.recognize(canvas, { pdfTitle: 'OCR', pdfTextOnly: true }, { text: true, blocks: true, pdf: true });
        const page = rebuild ? out.addPage([w, h]) : out.getPage(i);
        if (rebuild) {
          const jpg = await out.embedJpg(await canvasToBytes(canvas, 'image/jpeg', 0.85));
          page.drawImage(jpg, { x: 0, y: 0, width: w, height: h });
        }
        canvas.width = canvas.height = 0;
        let layered = false;
        if (data.pdf && data.pdf.length) {
          try {
            const layer = await PDFDocument.load(Uint8Array.from(data.pdf));
            const [emb] = await out.embedPdf(layer, [0]);
            page.drawPage(emb, placeBox(page, 0, 0, w, h));
            layered = true;
          } catch { /* fall back below */ }
        }
        const words = layered ? -1 : drawWords(page, font, data.blocks, k);
        const t = String(data.text || '').trim();
        allText.push(t);
        done++;
        setSt(i, { state: 'done', pct: 100, note: t ? `${(t.match(/\S+/g) || []).length} words${words === 0 && t ? ' (text layer: Latin only)' : ''}` : 'no text found' });
      }
      await worker.terminate(); worker = null;
      setTexts(allText);
      const bytes = await out.save();
      const res = { blob: pdfBlob(bytes), name: `${baseName(pdf.name)}-searchable.pdf` };
      setResult(res);
      downloadBlob(res.blob, res.name);
      toast.success(`OCR done on ${done} page${done !== 1 ? 's' : ''} · ${formatBytes(bytes.length)}`);
    } catch (e: any) {
      if (e?.message === 'Stopped') toast.info('Stopped');
      else toast.error(e?.message || 'OCR failed');
    } finally {
      if (worker) { try { await worker.terminate(); } catch { /* ignore */ } }
      setBusy(false);
    }
  };

  const allText = texts.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
  const doneCount = status.filter((s) => s.state === 'done' || s.state === 'skipped').length;

  return (
    <div className="space-y-5">
      <ToolHeader icon={ScanSearch} color={ACCENT} title="OCR PDF" sub="Make a scanned PDF searchable and copyable: each page gets a hidden text layer (English and/or Urdu). Runs on your device." />

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a scanned PDF" />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
          <button onClick={() => { if (!busy) { setPdf(null); setStatus([]); setTexts([]); } }} disabled={busy} className="text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
        </div>
      )}

      {pdf && (
        <>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Language</p>
              <Chips value={lang} onChange={setLang} color={ACCENT} options={[{ v: 'eng', label: 'English' }, { v: 'urd', label: 'Urdu' }, { v: 'eng+urd', label: 'Both' }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Scan resolution</p>
              <Chips value={dpi} onChange={setDpi} color={ACCENT} options={[{ v: '200', label: '200 dpi (faster)' }, { v: '300', label: '300 dpi (small text)' }]} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground/80">
            <input type="checkbox" className="h-4 w-4 accent-lime-500" checked={skipText} onChange={(e) => setSkipText(e.target.checked)} />
            Skip pages that already have text
          </label>
          <p className="text-xs text-muted-foreground">Pages keep their original look; an invisible text layer is added on top. The first run downloads the language data (a few MB).</p>

          <div className="flex gap-2">
            <div className="flex-1">
              <ActionButton onClick={run} busy={busy} busyText={`Reading page ${Math.min(doneCount + 1, pdf.pages.length)} of ${pdf.pages.length}…`} color={ACCENT}>
                <ScanSearch className="h-4 w-4" />Make searchable PDF
              </ActionButton>
            </div>
            {busy && <button onClick={() => (cancel.current = true)} className="px-4 rounded-lg text-sm text-foreground/80 border border-input">Stop</button>}
          </div>

          {status.some((s) => s.state !== 'waiting') && (
            <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Progress per page">
              {status.map((s, i) => (
                <li key={i} className="rounded-lg border border-border bg-muted/50 px-2.5 py-2 text-xs">
                  <div className="flex items-center gap-1.5 text-foreground/80">
                    {s.state === 'done' ? <Check className="h-3.5 w-3.5 text-lime-600" /> : s.state === 'reading' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-lime-600" /> : s.state === 'skipped' ? <FileText className="h-3.5 w-3.5 text-muted-foreground" /> : <Minus className="h-3.5 w-3.5 text-muted-foreground/80" />}
                    Page {i + 1}
                    {s.state === 'reading' && <span className="ml-auto text-muted-foreground">{s.pct}%</span>}
                  </div>
                  <div className="mt-1.5 h-1 rounded bg-muted overflow-hidden" role="progressbar" aria-valuenow={s.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Page ${i + 1} progress`}>
                    <div className="h-full bg-lime-500 transition-all" style={{ width: `${s.pct}%` }} />
                  </div>
                  {s.note && <p className="mt-1 text-muted-foreground truncate">{s.note}</p>}
                </li>
              ))}
            </ol>
          )}

          {result && (
            <button onClick={() => downloadBlob(result.blob, result.name)} className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-sm text-foreground/80 border border-input hover:bg-muted/50">
              <Download className="h-4 w-4" />Download again
            </button>
          )}

          {texts.length > 0 && (
            <div className="space-y-2">
              <label htmlFor="ocr-text" className="text-xs text-muted-foreground">All recognised text</label>
              <textarea id="ocr-text" dir="auto" readOnly className={`${inputCls} min-h-[200px] font-mono text-[13px]`} value={allText} />
              <div className="flex gap-2">
                <button onClick={async () => { await navigator.clipboard.writeText(texts.join('\n\n')); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-black font-medium" style={{ backgroundColor: ACCENT }}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy all text'}
                </button>
                <button onClick={() => downloadBlob(new Blob([allText], { type: 'text/plain;charset=utf-8' }), `${baseName(pdf.name)}.txt`)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-foreground/80 border border-input"><Download className="h-4 w-4" />.txt</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
