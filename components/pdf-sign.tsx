'use client';

import { useEffect, useRef, useState } from 'react';
import type SignaturePadType from 'signature_pad';
import { StandardFonts, rgb } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Signature, Download, X, ChevronLeft, ChevronRight, Trash2, Calendar, Eraser, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob } from './tool-ui';
import {
  isPdfFile, loadPdfFile, openPdfLib, usePageImage, useElementWidth, pdfBlob, baseName, placeBox, placeText, dataUrlToBytes,
  loadImage, type PageInfo,
} from '@/lib/pdf-client';

const ACCENT = '#6366f1';

const FONTS = [
  { v: 'brush', label: 'Brush', css: '"Brush Script MT", "Brush Script Std", "Segoe Script", "Snell Roundhand", cursive' },
  { v: 'elegant', label: 'Elegant', css: '"Snell Roundhand", "Apple Chancery", "Lucida Handwriting", "URW Chancery L", cursive' },
  { v: 'casual', label: 'Casual', css: '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Chalkboard SE", cursive' },
] as const;
type FontKey = (typeof FONTS)[number]['v'];

interface Item { id: string; page: number; kind: 'sig' | 'text'; x: number; y: number; w: number; h: number; src?: string; ratio?: number; text?: string; size?: number }

/** Crop a canvas to its non-transparent pixels. */
function trimCanvas(c: HTMLCanvasElement, pad = 6): HTMLCanvasElement | null {
  const ctx = c.getContext('2d')!;
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

const fmtDate = (f: string) => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  if (f === 'iso') return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (f === 'num') return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

export function PdfSign() {
  const [pdf, setPdf] = useState<{ name: string; bytes: Uint8Array; doc: PDFDocumentProxy; pages: PageInfo[] } | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [sig, setSig] = useState<{ src: string; ratio: number } | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // draw
  const padCanvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<SignaturePadType | null>(null);
  const [ink, setInk] = useState('#111827');
  // type
  const [name, setName] = useState('');
  const [font, setFont] = useState<FontKey>('brush');
  // upload
  const [removeBg, setRemoveBg] = useState(true);
  const [upload, setUpload] = useState<HTMLImageElement | null>(null);
  // date
  const [dateFmt, setDateFmt] = useState<'long' | 'num' | 'iso'>('long');

  const wrap = useRef<HTMLDivElement>(null);
  const cssW = useElementWidth(wrap);
  const pageImg = usePageImage(pdf?.doc ?? null, pageNo, cssW);
  const info = pdf?.pages[pageNo - 1];
  const scale = info && cssW ? cssW / info.w : 1;
  const drag = useRef<{ id: string; mode: 'move' | 'resize'; sx: number; sy: number; orig: Item } | null>(null);

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  // signature pad lifecycle
  useEffect(() => {
    if (tab !== 'draw' || !padCanvas.current) return;
    let dead = false;
    import('signature_pad').then(({ default: SignaturePad }) => {
      const c = padCanvas.current;
      if (dead || !c) return;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      c.width = c.offsetWidth * dpr; c.height = c.offsetHeight * dpr;
      c.getContext('2d')!.scale(dpr, dpr);
      pad.current = new SignaturePad(c, { penColor: ink, minWidth: 0.8, maxWidth: 2.6 });
    });
    return () => { dead = true; pad.current?.off(); pad.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, !!pdf]);
  useEffect(() => { if (pad.current) pad.current.penColor = ink; }, [ink]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      await openPdfLib(p.bytes); // fail early on encrypted files
      setPdf(p); setPageNo(1); setItems([]); setSel(null);
    } catch (e: any) { toast.error(e.message); }
  };

  const takeCanvas = (c: HTMLCanvasElement | null) => {
    const t = c && trimCanvas(c);
    if (!t) { toast.error('The signature is empty'); return; }
    setSig({ src: t.toDataURL('image/png'), ratio: t.height / t.width });
    toast.success('Signature ready — tap the page to place it');
  };

  const fromDraw = () => {
    if (!pad.current || pad.current.isEmpty()) { toast.error('Draw your signature first'); return; }
    takeCanvas(padCanvas.current);
  };

  const fromType = async () => {
    if (!name.trim()) { toast.error('Type your name first'); return; }
    const css = FONTS.find((f) => f.v === font)!.css;
    try { await (document as any).fonts?.load?.(`120px ${css}`); } catch { /* system fonts */ }
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d')!;
    ctx.font = `120px ${css}`;
    c.width = Math.ceil(ctx.measureText(name).width + 80); c.height = 220;
    ctx.font = `120px ${css}`;
    ctx.fillStyle = ink; ctx.textBaseline = 'middle';
    ctx.fillText(name, 40, 110);
    takeCanvas(c);
  };

  const fromUpload = () => {
    if (!upload) { toast.error('Choose an image first'); return; }
    const c = document.createElement('canvas');
    const r = Math.min(1, 1600 / Math.max(upload.naturalWidth, upload.naturalHeight));
    c.width = Math.round(upload.naturalWidth * r); c.height = Math.round(upload.naturalHeight * r);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(upload, 0, 0, c.width, c.height);
    if (removeBg) {
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        if (l > 225) d[i + 3] = 0;
        else if (l > 180) d[i + 3] = Math.min(d[i + 3], Math.round(((225 - l) / 45) * 255));
      }
      ctx.putImageData(id, 0, 0);
    }
    takeCanvas(c);
  };

  const placeAt = (e: React.MouseEvent<HTMLElement>) => {
    if (!info || !sig) { if (!sig) toast.info('Create a signature first (Draw, Type or Upload)'); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / scale, py = (e.clientY - r.top) / scale;
    const w = Math.min(info.w * 0.3, 200), h = w * sig.ratio;
    const it: Item = { id: Math.random().toString(36).slice(2), page: pageNo, kind: 'sig', x: px - w / 2, y: py - h / 2, w, h, src: sig.src, ratio: sig.ratio };
    setItems((p) => [...p, it]); setSel(it.id);
  };

  const addDate = () => {
    if (!info) return;
    const text = fmtDate(dateFmt);
    const size = 11;
    const last = items.slice().reverse().find((i) => i.page === pageNo && i.kind === 'sig');
    const x = last ? last.x : info.w * 0.55, y = last ? last.y + last.h + 4 : info.h * 0.85;
    const it: Item = { id: Math.random().toString(36).slice(2), page: pageNo, kind: 'text', x, y, w: text.length * size * 0.55, h: size * 1.2, text, size };
    setItems((p) => [...p, it]); setSel(it.id);
  };

  const update = (id: string, fn: (i: Item) => Item) => setItems((p) => p.map((i) => (i.id === id ? fn(i) : i)));
  const removeItem = (id: string) => { setItems((p) => p.filter((i) => i.id !== id)); setSel(null); };

  const resizeTo = (it: Item, w: number): Item => {
    w = Math.max(12, w);
    if (it.kind === 'sig') return { ...it, w, h: w * (it.ratio || 0.4) };
    const size = Math.max(5, (it.size || 11) * (w / it.w));
    return { ...it, w, h: size * 1.2, size };
  };

  const onPointerDown = (e: React.PointerEvent, it: Item, mode: 'move' | 'resize') => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: it.id, mode, sx: e.clientX, sy: e.clientY, orig: it };
    setSel(it.id);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
    if (d.mode === 'move') update(d.id, () => ({ ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy }));
    else update(d.id, () => resizeTo(d.orig, d.orig.w + dx));
  };
  const onKey = (e: React.KeyboardEvent, it: Item) => {
    const step = e.shiftKey ? 10 : 2;
    const k = e.key;
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); removeItem(it.id); return; }
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (mv[k]) { e.preventDefault(); update(it.id, (i) => ({ ...i, x: i.x + mv[k][0], y: i.y + mv[k][1] })); }
    if (k === '+' || k === '=') { e.preventDefault(); update(it.id, (i) => resizeTo(i, i.w * 1.08)); }
    if (k === '-') { e.preventDefault(); update(it.id, (i) => resizeTo(i, i.w / 1.08)); }
  };

  const save = async () => {
    if (!pdf || !items.length) return;
    setBusy(true);
    try {
      const doc = await openPdfLib(pdf.bytes);
      const helv = await doc.embedFont(StandardFonts.Helvetica);
      const cache: Record<string, any> = {};
      for (const it of items) {
        const page = doc.getPage(it.page - 1);
        if (it.kind === 'sig' && it.src) {
          const img = cache[it.src] || (cache[it.src] = await doc.embedPng(dataUrlToBytes(it.src)));
          page.drawImage(img, placeBox(page, it.x, it.y, it.w, it.h));
        } else if (it.text) {
          const size = it.size || 11;
          const safe = Array.from(it.text).map((ch) => { try { helv.encodeText(ch); return ch; } catch { return '?'; } }).join('');
          page.drawText(safe, { ...placeText(page, it.x, it.y + size), size, font: helv, color: rgb(0.07, 0.09, 0.15) });
        }
      }
      const bytes = await doc.save();
      downloadBlob(pdfBlob(bytes), `${baseName(pdf.name)}-signed.pdf`);
      toast.success('Signed PDF downloaded');
    } catch (e: any) { toast.error(e.message || 'Could not save'); } finally { setBusy(false); }
  };

  const pageItems = items.filter((i) => i.page === pageNo);
  const navBtn = 'p-2 rounded-lg border border-border text-foreground/80 hover:bg-muted/50 disabled:opacity-30';

  return (
    <div className="space-y-5">
      <ToolHeader icon={Signature} color={ACCENT} title="Sign PDF" sub="Draw, type or upload your signature, place it on the page, and download the signed PDF." />
      <p className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
        <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        This adds a visual signature (an image of your signature). It is not a certificate-based digital signature that proves the file wasn’t changed.
      </p>

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose the PDF to sign" />
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
            <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
            <button onClick={() => { setPdf(null); setItems([]); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
          </div>

          {/* 1. create signature */}
          <section className="rounded-xl border border-border p-4 space-y-3" aria-label="Create signature">
            <div className="flex flex-wrap items-center gap-3 justify-between">
              <Chips value={tab} onChange={setTab} color={ACCENT} options={[{ v: 'draw', label: 'Draw' }, { v: 'type', label: 'Type' }, { v: 'upload', label: 'Upload' }]} />
              <div className="flex items-center gap-2" role="group" aria-label="Ink colour">
                {['#111827', '#1d4ed8'].map((c) => (
                  <button key={c} onClick={() => setInk(c)} aria-label={c === '#111827' ? 'Black ink' : 'Blue ink'} aria-pressed={ink === c}
                    className={`h-6 w-6 rounded-full border-2 ${ink === c ? 'border-white' : 'border-input'}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>

            {tab === 'draw' && (
              <div className="space-y-2">
                <canvas ref={padCanvas} className="w-full h-40 rounded-lg bg-white touch-none" aria-label="Signature drawing area" />
                <div className="flex gap-2">
                  <button onClick={() => pad.current?.clear()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 border border-border hover:bg-muted/50"><Eraser className="h-3.5 w-3.5" />Clear</button>
                  <button onClick={fromDraw} className="px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}>Use this signature</button>
                </div>
              </div>
            )}
            {tab === 'type' && (
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground space-y-1 block"><span>Your name</span>
                  <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ayesha Khan" />
                </label>
                <div className="grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Signature style">
                  {FONTS.map((f) => (
                    <button key={f.v} role="radio" aria-checked={font === f.v} onClick={() => setFont(f.v)}
                      className={`rounded-lg bg-white px-3 py-2 text-2xl truncate text-left border-2 ${font === f.v ? 'border-indigo-400' : 'border-transparent'}`}
                      style={{ fontFamily: f.css, color: ink }}>{name || 'Your Name'}</button>
                  ))}
                </div>
                <button onClick={fromType} className="px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}>Use this signature</button>
              </div>
            )}
            {tab === 'upload' && (
              <div className="space-y-2">
                <label className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2 cursor-pointer focus-within:ring-2 focus-within:ring-primary/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {upload ? <img src={upload.src} alt="" className="h-10 max-w-[120px] object-contain bg-white rounded" /> : null}
                  <span className="text-sm text-foreground/80 flex-1">{upload ? 'Image chosen' : 'Choose a photo or scan of your signature'}</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                    const f = e.target.files?.[0]; e.target.value = '';
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = async () => { try { setUpload(await loadImage(String(r.result))); } catch (er: any) { toast.error(er.message); } };
                    r.readAsDataURL(f);
                  }} />
                </label>
                <label className="flex items-center gap-2 text-xs text-foreground/80"><input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="accent-indigo-500" />Remove white background</label>
                <button onClick={fromUpload} className="px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}>Use this signature</button>
              </div>
            )}
            {sig && (
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sig.src} alt="Your signature" className="h-10 max-w-[160px] object-contain bg-white rounded px-1" />
                Tap or click on the page below to place it.
              </div>
            )}
          </section>

          {/* 2. place on page */}
          <div className="flex flex-wrap items-center gap-2">
            <button className={navBtn} disabled={pageNo <= 1} onClick={() => setPageNo((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-sm text-foreground/80">Page {pageNo} of {pdf.pages.length}</span>
            <button className={navBtn} disabled={pageNo >= pdf.pages.length} onClick={() => setPageNo((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
            <div className="ml-auto flex items-center gap-2">
              <select className={`${inputCls} !w-auto !py-1.5`} value={dateFmt} onChange={(e) => setDateFmt(e.target.value as any)} aria-label="Date format">
                <option value="long">{fmtDate('long')}</option>
                <option value="num">{fmtDate('num')}</option>
                <option value="iso">{fmtDate('iso')}</option>
              </select>
              <button onClick={addDate} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 border border-border hover:bg-muted/50"><Calendar className="h-3.5 w-3.5" />Add date</button>
            </div>
          </div>

          <div ref={wrap} className="w-full max-w-3xl mx-auto">
            {info && (
              <div className="relative select-none bg-white shadow-lg" style={{ height: cssW ? info.h * scale : undefined, aspectRatio: cssW ? undefined : `${info.w} / ${info.h}` }}
                onPointerMove={onPointerMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pageImg && <img src={pageImg} alt={`Page ${pageNo}`} className="absolute inset-0 w-full h-full cursor-crosshair" draggable={false} onClick={placeAt} />}
                {pageItems.map((it) => (
                  <div key={it.id} role="button" tabIndex={0} aria-label={`${it.kind === 'sig' ? 'Signature' : 'Date'} — arrows move, +/- resize, Delete removes`}
                    onPointerDown={(e) => onPointerDown(e, it, 'move')} onKeyDown={(e) => onKey(e, it)} onFocus={() => setSel(it.id)}
                    className={`absolute cursor-move touch-none outline-none ${sel === it.id ? 'ring-2 ring-indigo-500' : 'hover:ring-1 hover:ring-indigo-300'}`}
                    style={{ left: it.x * scale, top: it.y * scale, width: it.w * scale, height: it.h * scale }}>
                    {it.kind === 'sig'
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={it.src} alt="" className="w-full h-full pointer-events-none" draggable={false} />
                      : <span className="block whitespace-nowrap text-[#111827] pointer-events-none" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: (it.size || 11) * scale, lineHeight: 1.2 }}>{it.text}</span>}
                    {sel === it.id && (
                      <>
                        <span onPointerDown={(e) => onPointerDown(e, it, 'resize')} className="absolute -right-2 -bottom-2 h-4 w-4 rounded-full bg-indigo-500 border-2 border-white cursor-nwse-resize touch-none" aria-hidden />
                        <button onPointerDown={(e) => e.stopPropagation()} onClick={() => removeItem(it.id)} aria-label="Remove"
                          className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center"><Trash2 className="h-3 w-3" /></button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground text-center">Drag to move · drag the blue dot to resize · select and use arrow keys, +/− or Delete.</p>

          <ActionButton onClick={save} busy={busy} busyText="Signing…" disabled={!items.length} color={ACCENT}>
            <Download className="h-4 w-4" />Download signed PDF{items.length ? ` (${items.length} item${items.length > 1 ? 's' : ''})` : ''}
          </ActionButton>
        </>
      )}
    </div>
  );
}
