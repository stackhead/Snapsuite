'use client';

import { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, StandardFonts, rgb, degrees, PDFFont } from 'pdf-lib';
import { Hash, Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
}

const ACCENT = '#8b5cf6';
const MM = 72 / 25.4;
const PREVIEW_W = 180;

type Mode = 'n' | 'pageof' | 'slash' | 'text';
type Pos = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';

const POSITIONS: { v: Pos; label: string }[] = [
  { v: 'tl', label: 'Top left' }, { v: 'tc', label: 'Top centre' }, { v: 'tr', label: 'Top right' },
  { v: 'bl', label: 'Bottom left' }, { v: 'bc', label: 'Bottom centre' }, { v: 'br', label: 'Bottom right' },
];

const norm = (a: number) => ((Math.round(a / 90) * 90) % 360 + 360) % 360;

function makeLabel(mode: Mode, n: number, last: number, stamp: string) {
  if (mode === 'n') return String(n);
  if (mode === 'pageof') return `Page ${n} of ${last}`;
  if (mode === 'slash') return `${n} / ${last}`;
  return stamp.replace(/\{n\}/gi, String(n)).replace(/\{total\}/gi, String(last));
}

/** Point (vx, vy) measured on the page as displayed (origin bottom-left) → unrotated user-space point. */
function visualToUser(vx: number, vy: number, rot: number, box: { x: number; y: number; width: number; height: number }) {
  const { x, y, width: w, height: h } = box;
  switch (rot) {
    case 90: return { x: x + w - vy, y: y + vx };
    case 180: return { x: x + w - vx, y: y + h - vy };
    case 270: return { x: x + vy, y: y + h - vx };
    default: return { x: x + vx, y: y + vy };
  }
}

interface StampOptions {
  mode: Mode; stamp: string; pos: Pos; size: number; marginMm: number; start: number; skipFirst: boolean; color: string;
}

async function stampPdf(bytes: Uint8Array, o: StampOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font: PDFFont = await doc.embedFont(StandardFonts.Helvetica);
  const ok = new Map<string, boolean>();
  const clean = (s: string) => Array.from(s).map((ch) => {
    if (!ok.has(ch)) { try { font.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); } }
    return ok.get(ch) ? ch : '?';
  }).join('');
  const n = parseInt(o.color.replace('#', ''), 16) || 0;
  const color = rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  const pages = doc.getPages();
  const numbered = pages.length - (o.skipFirst ? 1 : 0);
  const last = o.start + numbered - 1;
  const mg = o.marginMm * MM;

  pages.forEach((page, i) => {
    if (o.skipFirst && i === 0) return;
    const num = o.start + i - (o.skipFirst ? 1 : 0);
    const text = clean(makeLabel(o.mode, num, last, o.stamp));
    if (!text.trim()) return;
    const rot = norm(page.getRotation().angle);
    const box = page.getCropBox();
    const W = rot % 180 ? box.height : box.width;
    const H = rot % 180 ? box.width : box.height;
    const tw = font.widthOfTextAtSize(text, o.size);
    const capH = font.heightAtSize(o.size, { descender: false });
    const vx = o.pos[1] === 'l' ? mg : o.pos[1] === 'c' ? (W - tw) / 2 : W - mg - tw;
    const vy = o.pos[0] === 't' ? H - mg - capH : mg;
    const p = visualToUser(vx, vy, rot, box);
    page.drawText(text, { x: p.x, y: p.y, size: o.size, font, color, rotate: degrees(rot) });
  });
  return doc.save();
}

export function PdfPageNumbers() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [preview, setPreview] = useState<{ src: string; w: number; h: number; idx: number }[]>([]);
  const [mode, setMode] = useState<Mode>('pageof');
  const [stamp, setStamp] = useState('CONFIDENTIAL');
  const [pos, setPos] = useState<Pos>('bc');
  const [size, setSize] = useState('11');
  const [margin, setMargin] = useState('12');
  const [start, setStart] = useState('1');
  const [skipFirst, setSkipFirst] = useState(false);
  const [color, setColor] = useState('#374151');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    setFile(f);
    setLoading(true);
    setPreview([]);
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: b.slice() }).promise;
      const prev: { src: string; w: number; h: number; idx: number }[] = [];
      for (let i = 1; i <= Math.min(2, pdf.numPages); i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (PREVIEW_W * 2) / vp.width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        prev.push({ src: canvas.toDataURL('image/jpeg', 0.75), w: vp.width, h: vp.height, idx: i - 1 });
      }
      setPageCount(pdf.numPages);
      await pdf.destroy();
      setBytes(b);
      setPreview(prev);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.name === 'PasswordException' ? 'This PDF is password-protected' : 'Could not read this PDF');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const opts = (): StampOptions => ({
    mode, stamp, pos,
    size: Math.min(72, Math.max(4, parseFloat(size) || 11)),
    marginMm: Math.min(100, Math.max(0, parseFloat(margin) || 0)),
    start: Number.isFinite(parseInt(start, 10)) ? parseInt(start, 10) : 1,
    skipFirst, color,
  });

  const run = async () => {
    if (!bytes) return;
    if (mode === 'text' && !stamp.trim()) { toast.error('Type the text to stamp'); return; }
    if (skipFirst && pageCount < 2) { toast.error('There is only one page to skip'); return; }
    setBusy(true);
    try {
      const out = await stampPdf(bytes, opts());
      const base = (file?.name || 'document').replace(/\.pdf$/i, '');
      downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), `${base}-numbered.pdf`);
      toast.success('PDF ready');
    } catch (e: any) {
      console.error(e);
      toast.error(/encrypt/i.test(e?.message || '') ? 'This PDF is encrypted and can’t be edited' : e?.message || 'Could not save PDF');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { setFile(null); setBytes(null); setPreview([]); setPageCount(0); };

  // live preview on the first numbered page
  const o = opts();
  const pv = preview.find((p) => p.idx === (skipFirst ? 1 : 0));
  const last = o.start + pageCount - (skipFirst ? 1 : 0) - 1;
  const previewText = makeLabel(mode, o.start, last, stamp);
  const k = pv ? PREVIEW_W / pv.w : 1;
  const labelStyle: React.CSSProperties = {
    fontSize: o.size * k,
    lineHeight: 1,
    color,
    fontFamily: 'Helvetica, Arial, sans-serif',
    whiteSpace: 'nowrap',
    [pos[0] === 't' ? 'top' : 'bottom']: o.marginMm * MM * k,
    ...(pos[1] === 'l' ? { left: o.marginMm * MM * k } : pos[1] === 'r' ? { right: o.marginMm * MM * k } : { left: '50%', transform: 'translateX(-50%)' }),
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Hash} color={ACCENT} title="PDF Page Numbers" sub="Add page numbers or a text stamp to every page. Runs in your browser — nothing is uploaded." />

      {!file ? (
        <DropZone accept="application/pdf,.pdf" onFiles={load} label="Choose a PDF" color={ACCENT} />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <Hash className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {formatBytes(file.size)}{pageCount ? ` · ${pageCount} page${pageCount === 1 ? '' : 's'}` : ''}</span>
          <button onClick={reset} aria-label="Remove PDF" className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button>
        </div>
      )}

      {loading && <p className="text-sm text-muted-foreground">Reading PDF…</p>}

      {bytes && (
        <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground" id="ppn-mode">What to add</p>
              <div role="group" aria-labelledby="ppn-mode">
                <Chips value={mode} onChange={setMode} color={ACCENT} options={[
                  { v: 'n', label: '1' }, { v: 'pageof', label: 'Page 1 of N' }, { v: 'slash', label: '1 / N' }, { v: 'text', label: 'Text stamp' },
                ]} />
              </div>
            </div>

            {mode === 'text' && (
              <label className="block space-y-1 text-xs text-muted-foreground">
                Stamp text <span className="text-muted-foreground">— use {'{n}'} for the page number and {'{total}'} for the last number</span>
                <input className={inputCls} value={stamp} maxLength={120} onChange={(e) => setStamp(e.target.value)} placeholder="CONFIDENTIAL · {n}" />
              </label>
            )}

            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground" id="ppn-pos">Position</p>
              <div role="radiogroup" aria-labelledby="ppn-pos" className="grid grid-cols-3 gap-1.5 max-w-xs">
                {POSITIONS.map((p) => (
                  <button
                    key={p.v}
                    role="radio"
                    aria-checked={pos === p.v}
                    aria-label={p.label}
                    onClick={() => setPos(p.v)}
                    className="rounded-md border px-2 py-1.5 text-[11px] transition-colors"
                    style={pos === p.v
                      ? { backgroundColor: ACCENT, borderColor: ACCENT, color: '#fff' }
                      : { backgroundColor: 'hsl(var(--muted) / 0.5)', borderColor: 'hsl(var(--border))', color: '#9CA3AF' }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted-foreground">
              <label className="space-y-1">Font size (pt)<input type="number" min={4} max={72} inputMode="decimal" className={inputCls} value={size} onChange={(e) => setSize(e.target.value)} /></label>
              <label className="space-y-1">Margin (mm)<input type="number" min={0} max={100} inputMode="decimal" className={inputCls} value={margin} onChange={(e) => setMargin(e.target.value)} /></label>
              <label className="space-y-1">Start at<input type="number" inputMode="numeric" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label className="space-y-1">Colour<input type="color" className="h-[38px] w-full rounded-lg bg-transparent" value={color} onChange={(e) => setColor(e.target.value)} /></label>
            </div>

            <label className="flex items-center gap-2 text-sm text-foreground/80">
              <input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} style={{ accentColor: ACCENT }} />
              Skip the first page (cover) — numbering starts on page 2
            </label>
          </div>

          {pv && (
            <figure className="mx-auto space-y-1">
              <div className="relative overflow-hidden rounded bg-white shadow" style={{ width: PREVIEW_W, aspectRatio: `${pv.w} / ${pv.h}` }}>
                <img src={pv.src} alt={`Preview of page ${pv.idx + 1}`} className="absolute inset-0 h-full w-full" />
                <span className="absolute" style={labelStyle}>{previewText}</span>
              </div>
              <figcaption className="text-center text-[11px] text-muted-foreground">Preview · page {pv.idx + 1}</figcaption>
            </figure>
          )}
        </div>
      )}

      {bytes && (
        <ActionButton onClick={run} busy={busy} busyText="Adding numbers…" color={ACCENT}>
          <Download className="h-4 w-4" />{mode === 'text' ? 'Add stamp & download' : 'Add page numbers & download'}
        </ActionButton>
      )}
    </div>
  );
}
