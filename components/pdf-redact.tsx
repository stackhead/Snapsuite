'use client';

import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { EyeOff, X, ChevronLeft, ChevronRight, Search, Trash2, Download, Info, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import {
  isPdfFile, loadPdfFile, usePageImage, useElementWidth, getTextBoxes, groupIntoLines, renderPage, canvasToBytes, pdfBlob, baseName,
  friendlyPdfError, type LoadedPdf, type TextBox,
} from '@/lib/pdf-client';

const ACCENT = '#dc2626';

interface Box { id: string; page: number; x: number; y: number; w: number; h: number; auto?: boolean }
const rid = () => Math.random().toString(36).slice(2);

/** Relative text width (canvas metrics of a Helvetica-like font; falls back to character count). */
let mctx: CanvasRenderingContext2D | null | undefined;
function measure(s: string): number {
  if (mctx === undefined) { try { mctx = document.createElement('canvas').getContext('2d'); if (mctx) mctx.font = '100px Helvetica, Arial, sans-serif'; } catch { mctx = null; } }
  return mctx ? mctx.measureText(s).width : s.length;
}

/** Find `q` on one page; returns one box per match (matches may span several text items on a line). */
function findOnPage(items: TextBox[], q: string, matchCase: boolean): Omit<Box, 'id' | 'page'>[] {
  const out: Omit<Box, 'id' | 'page'>[] = [];
  const needle = matchCase ? q : q.toLowerCase();
  for (const line of groupIntoLines(items)) {
    let s = '';
    const map: { it: TextBox; k: number }[] = [];
    let prevEnd = -Infinity;
    for (const it of line.items) {
      if (s && !/\s$/.test(s) && !/^\s/.test(it.str) && it.x - prevEnd > it.size * 0.18) { s += ' '; map.push({ it, k: -1 }); }
      for (let k = 0; k < it.str.length; k++) { s += it.str[k]; map.push({ it, k }); }
      prevEnd = Math.max(prevEnd, it.x + it.w);
    }
    const hay = matchCase ? s : s.toLowerCase();
    let from = 0;
    for (;;) {
      const at = hay.indexOf(needle, from);
      if (at < 0) break;
      from = at + Math.max(1, needle.length);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let c = at; c < at + needle.length; c++) {
        const m = map[c];
        if (!m || m.k < 0) continue;
        const it = m.it;
        if (it.horizontal) {
          // position inside the item, estimated from font metrics, padded by a fraction of a character
          const total = measure(it.str) || 1;
          const pad = Math.max(1.5, (it.w / Math.max(1, it.str.length)) * 0.35);
          x0 = Math.min(x0, it.x + (it.w * measure(it.str.slice(0, m.k))) / total - pad);
          x1 = Math.max(x1, it.x + (it.w * measure(it.str.slice(0, m.k + 1))) / total + pad);
        } else { x0 = Math.min(x0, it.x); x1 = Math.max(x1, it.x + it.w); }
        y0 = Math.min(y0, it.y); y1 = Math.max(y1, it.y + it.h);
      }
      if (x1 > x0) out.push({ x: x0, y: y0 - 1, w: x1 - x0, h: y1 - y0 + 2, auto: true });
    }
  }
  return out;
}

export function PdfRedact() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [undoStack, setUndoStack] = useState<Box[][]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [temp, setTemp] = useState<Omit<Box, 'id' | 'page'> | null>(null);
  const [query, setQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [finding, setFinding] = useState(false);
  const [dpi, setDpi] = useState<'150' | '200' | '300'>('200');
  const [busy, setBusy] = useState('');
  const wrap = useRef<HTMLDivElement>(null);
  const cssW = useElementWidth(wrap);
  const img = usePageImage(pdf?.doc ?? null, pageNo, cssW);
  const info = pdf?.pages[pageNo - 1];
  const scale = info && cssW ? cssW / info.w : 1;
  const start = useRef<{ x: number; y: number } | null>(null);
  const textCache = useRef<Record<number, TextBox[]>>({});

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try { const p = await loadPdfFile(f); textCache.current = {}; setPdf(p); setPageNo(1); setBoxes([]); setUndoStack([]); }
    catch (e: any) { toast.error(e.message); }
  };

  const change = (fn: (b: Box[]) => Box[]) => {
    setUndoStack((u) => [...u.slice(-30), boxes]);
    setBoxes(fn(boxes));
  };
  const undo = () => { const prev = undoStack[undoStack.length - 1]; if (prev) { setBoxes(prev); setUndoStack((u) => u.slice(0, -1)); } };

  const pt = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = pt(e); setSel(null);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const p = pt(e), s = start.current;
    setTemp({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const onUp = () => {
    if (temp && temp.w > 3 && temp.h > 3) { const b = { ...temp, id: rid(), page: pageNo }; change((bs) => [...bs, b]); setSel(b.id); }
    start.current = null; setTemp(null);
  };

  const find = async () => {
    if (!pdf || !query.trim()) return;
    setFinding(true);
    try {
      const found: Box[] = [];
      for (let i = 1; i <= pdf.doc.numPages; i++) {
        if (!textCache.current[i]) textCache.current[i] = await getTextBoxes(await pdf.doc.getPage(i));
        findOnPage(textCache.current[i], query.trim(), matchCase).forEach((b) => found.push({ ...b, id: rid(), page: i }));
      }
      if (!found.length) toast.info('No matches. Scanned pages have no text — draw boxes by hand there.');
      else {
        change((bs) => [...bs, ...found]);
        const pagesHit = new Set(found.map((f) => f.page)).size;
        toast.success(`Marked ${found.length} match${found.length > 1 ? 'es' : ''} on ${pagesHit} page${pagesHit > 1 ? 's' : ''}`);
        setPageNo(found[0].page);
      }
    } catch (e: any) { toast.error(e.message || 'Search failed'); } finally { setFinding(false); }
  };

  const apply = async () => {
    if (!pdf || !boxes.length) return;
    setBusy('Preparing…');
    try {
      let lib: PDFDocument | null = null;
      try { lib = await PDFDocument.load(pdf.bytes, { ignoreEncryption: true, updateMetadata: false }); } catch (e) { throw new Error(friendlyPdfError(e)); }
      const encrypted = lib.isEncrypted; // pdf-lib can't copy encrypted pages → rasterise everything
      const redacted = new Set(boxes.map((b) => b.page));
      const out = await PDFDocument.create();
      const keep = encrypted ? [] : pdf.pages.map((_, i) => i).filter((i) => !redacted.has(i + 1));
      const copied = keep.length ? await out.copyPages(lib, keep) : [];
      const s = parseInt(dpi, 10) / 72;
      let k = 0;
      for (let i = 0; i < pdf.pages.length; i++) {
        const n = i + 1;
        if (!encrypted && !redacted.has(n)) { out.addPage(copied[k++]); continue; }
        setBusy(`Flattening page ${n} of ${pdf.pages.length}…`);
        const page = await pdf.doc.getPage(n);
        const c = await renderPage(page, s);
        const ctx = c.getContext('2d')!;
        const ks = c.width / pdf.pages[i].w;
        ctx.fillStyle = '#000';
        boxes.filter((b) => b.page === n).forEach((b) => ctx.fillRect(Math.floor(b.x * ks), Math.floor(b.y * ks), Math.ceil(b.w * ks) + 1, Math.ceil(b.h * ks) + 1));
        const jpg = await out.embedJpg(await canvasToBytes(c, 'image/jpeg', 0.9));
        c.width = c.height = 0;
        const { w, h } = pdf.pages[i];
        out.addPage([w, h]).drawImage(jpg, { x: 0, y: 0, width: w, height: h });
      }
      out.setProducer('Snapsuite'); out.setCreator('Snapsuite');
      setBusy('Saving…');
      const bytes = await out.save();
      downloadBlob(pdfBlob(bytes), `${baseName(pdf.name)}-redacted.pdf`);
      toast.success(`Redacted ${encrypted ? pdf.pages.length : redacted.size} page(s) · ${formatBytes(bytes.length)}`);
      if (encrypted) toast.info('This PDF was protected, so every page was flattened to an image.');
    } catch (e: any) { toast.error(e.message || 'Redaction failed'); } finally { setBusy(''); }
  };

  const pageBoxes = boxes.filter((b) => b.page === pageNo);
  const navBtn = 'p-2 rounded-lg border border-border text-foreground/80 hover:bg-muted/50 disabled:opacity-30';
  const pagesWithBoxes = Array.from(new Set(boxes.map((b) => b.page))).sort((x, y) => x - y);

  return (
    <div className="space-y-5">
      <ToolHeader icon={EyeOff} color={ACCENT} title="Redact PDF" sub="Black out names, numbers and other private details — for real, not just covered up." />
      <div className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
        <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        <p>
          True redaction: every page that has a black box is turned into an image (at the quality you choose) with the boxes burned in,
          so the hidden text, links and form data on that page are really gone and can’t be copied or searched. Pages without boxes stay exactly as they were.
          Document info and bookmarks are not carried over.
        </p>
      </div>

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF to redact" />
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
            <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
            <button onClick={() => setPdf(null)} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
          </div>

          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); find(); }}>
            <label className="flex-1 min-w-[180px] text-xs text-muted-foreground space-y-1">
              <span>Find text to black out (whole document)</span>
              <input className={inputCls} dir="auto" placeholder="e.g. a name, CNIC or account number" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground pb-2.5"><input type="checkbox" className="accent-red-600" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />Match case</label>
            <button type="submit" disabled={finding || !query.trim()} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50" style={{ backgroundColor: ACCENT }}>
              <Search className="h-4 w-4" />{finding ? 'Searching…' : 'Find & mark'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <button className={navBtn} disabled={pageNo <= 1} onClick={() => setPageNo((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-sm text-foreground/80">Page {pageNo} of {pdf.pages.length}</span>
            <button className={navBtn} disabled={pageNo >= pdf.pages.length} onClick={() => setPageNo((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
            <span className="text-xs text-muted-foreground">{boxes.length} box{boxes.length !== 1 ? 'es' : ''}{pagesWithBoxes.length ? ` on page${pagesWithBoxes.length > 1 ? 's' : ''} ${pagesWithBoxes.join(', ')}` : ''}</span>
            <div className="ml-auto flex gap-2">
              <button onClick={undo} disabled={!undoStack.length} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-foreground/80 border border-border disabled:opacity-40"><Undo2 className="h-3.5 w-3.5" />Undo</button>
              <button onClick={() => change((bs) => bs.filter((b) => b.page !== pageNo))} disabled={!pageBoxes.length} className="px-2.5 py-1.5 rounded-lg text-xs text-foreground/80 border border-border disabled:opacity-40">Clear page</button>
            </div>
          </div>

          <div ref={wrap} className="w-full max-w-3xl mx-auto">
            {info && (
              <div className="relative select-none touch-none bg-white shadow-lg cursor-crosshair" style={{ height: cssW ? info.h * scale : undefined, aspectRatio: cssW ? undefined : `${info.w} / ${info.h}` }}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Page — drag to draw a black box">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img && <img src={img} alt={`Page ${pageNo}`} className="absolute inset-0 w-full h-full pointer-events-none" draggable={false} />}
                {pageBoxes.map((b) => (
                  <div key={b.id} role="button" tabIndex={0} aria-label="Redaction box — press Delete to remove"
                    onPointerDown={(e) => { e.stopPropagation(); setSel(b.id); }}
                    onKeyDown={(e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); change((bs) => bs.filter((x) => x.id !== b.id)); } }}
                    onFocus={() => setSel(b.id)}
                    className={`absolute bg-black/85 outline-none ${sel === b.id ? 'ring-2 ring-red-500' : ''}`}
                    style={{ left: b.x * scale, top: b.y * scale, width: b.w * scale, height: b.h * scale }}>
                    {sel === b.id && (
                      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => change((bs) => bs.filter((x) => x.id !== b.id))} aria-label="Remove box"
                        className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-red-500 text-white flex items-center justify-center"><Trash2 className="h-3 w-3" /></button>
                    )}
                  </div>
                ))}
                {temp && <div className="absolute bg-black/60 border border-red-500" style={{ left: temp.x * scale, top: temp.y * scale, width: temp.w * scale, height: temp.h * scale }} />}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground text-center">Drag on the page to draw a box. Click a box to select it, then Delete or the red button removes it.</p>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">Quality of redacted pages</span>
            <Chips value={dpi} onChange={setDpi} color={ACCENT} options={[{ v: '150', label: '150 dpi (small)' }, { v: '200', label: '200 dpi' }, { v: '300', label: '300 dpi (sharp)' }]} />
          </div>
          <ActionButton onClick={apply} busy={!!busy} busyText={busy} disabled={!boxes.length} color={ACCENT}><Download className="h-4 w-4" />Redact & download</ActionButton>
        </>
      )}
    </div>
  );
}
