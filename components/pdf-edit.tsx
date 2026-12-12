'use client';

import { useEffect, useRef, useState } from 'react';
import { StandardFonts, rgb, BlendMode, LineCapStyle, type PDFFont, type PDFImage } from 'pdf-lib';
import {
  FilePenLine, X, ChevronLeft, ChevronRight, MousePointer2, Type, ImagePlus, Square, Minus, Highlighter, Eraser, Trash2, Download, Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, inputCls, downloadBlob } from './tool-ui';
import {
  isPdfFile, loadPdfFile, openPdfLib, usePageImage, useElementWidth, pdfBlob, baseName, placeBox, placeText, displayToUser,
  hexToRgb01, dataUrlToBytes, loadImage, type LoadedPdf,
} from '@/lib/pdf-client';

const ACCENT = '#8b5cf6';

type Tool = 'select' | 'text' | 'image' | 'rect' | 'line' | 'highlight' | 'whiteout';
type Kind = Exclude<Tool, 'select'>;
interface Obj {
  id: string; page: number; type: Kind;
  /** box (line: start point + delta) in points, display space */
  x: number; y: number; w: number; h: number;
  color: string; stroke: number; text?: string; size?: number; src?: string; ratio?: number;
}

const TOOLS: { v: Tool; label: string; icon: any }[] = [
  { v: 'select', label: 'Select / move', icon: MousePointer2 },
  { v: 'text', label: 'Text', icon: Type },
  { v: 'image', label: 'Image', icon: ImagePlus },
  { v: 'rect', label: 'Rectangle', icon: Square },
  { v: 'line', label: 'Line', icon: Minus },
  { v: 'highlight', label: 'Highlight', icon: Highlighter },
  { v: 'whiteout', label: 'White-out', icon: Eraser },
];

const FONT_CSS = 'Helvetica, Arial, sans-serif';
let measureCtx: CanvasRenderingContext2D | null = null;
function textBox(text: string, size: number) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  const lines = text.split('\n');
  measureCtx!.font = `${size}px ${FONT_CSS}`;
  const w = Math.max(size, ...lines.map((l) => measureCtx!.measureText(l).width));
  return { w, h: lines.length * size * 1.2 };
}

const norm = (o: Obj): Obj => (o.type === 'line' ? o : { ...o, x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h) });

/** Text that the PDF's built-in font can't draw (e.g. Urdu) → PNG. */
function textToPng(o: Obj): string {
  const k = 4, size = o.size || 14;
  const c = document.createElement('canvas');
  c.width = Math.ceil(o.w * k) + 4; c.height = Math.ceil(o.h * k) + 4;
  const ctx = c.getContext('2d')!;
  ctx.scale(k, k);
  ctx.font = `${size}px ${FONT_CSS}`;
  ctx.fillStyle = o.color;
  ctx.textBaseline = 'alphabetic';
  (o.text || '').split('\n').forEach((l, i) => ctx.fillText(l, 0, size * (0.95 + i * 1.2)));
  return c.toDataURL('image/png');
}

export function PdfEdit() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [tool, setTool] = useState<Tool>('select');
  const [objs, setObjs] = useState<Obj[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [color, setColor] = useState('#dc2626');
  const [stroke, setStroke] = useState(2);
  const [fontSize, setFontSize] = useState(14);
  const [busy, setBusy] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const imgInput = useRef<HTMLInputElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const cssW = useElementWidth(wrap);
  const pageImg = usePageImage(pdf?.doc ?? null, pageNo, cssW);
  const info = pdf?.pages[pageNo - 1];
  const act = useRef<{ mode: 'draw' | 'move' | 'resize' | 'end'; id: string; sx: number; sy: number; orig: Obj } | null>(null);

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      await openPdfLib(p.bytes);
      setPdf(p); setPageNo(1); setObjs([]); setSel(null);
    } catch (e: any) { toast.error(e.message); }
  };

  const selected = objs.find((o) => o.id === sel) || null;
  const update = (id: string, patch: Partial<Obj> | ((o: Obj) => Obj)) =>
    setObjs((os) => os.map((o) => (o.id === id ? (typeof patch === 'function' ? patch(o) : { ...o, ...patch }) : o)));
  const remove = (id: string) => { setObjs((os) => os.filter((o) => o.id !== id)); setSel(null); };

  const toPt = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * info!.w, y: ((e.clientY - r.top) / r.height) * info!.h };
  };

  const add = (o: Omit<Obj, 'id' | 'page'>) => {
    const n: Obj = { ...o, id: Math.random().toString(36).slice(2), page: pageNo };
    setObjs((os) => [...os, n]); setSel(n.id);
    return n;
  };

  const onBgDown = (e: React.PointerEvent) => {
    if (!info || e.button !== 0) return;
    const p = toPt(e);
    if (tool === 'select') { setSel(null); return; }
    if (tool === 'image') { imgInput.current?.click(); return; }
    if (tool === 'text') {
      const text = 'Type here';
      const b = textBox(text, fontSize);
      add({ type: 'text', x: p.x, y: p.y - fontSize * 0.6, w: b.w, h: b.h, color, stroke, text, size: fontSize });
      setTool('select');
      setTimeout(() => { textArea.current?.focus(); textArea.current?.select(); }, 30);
      return;
    }
    svg.current!.setPointerCapture(e.pointerId);
    const n = add({ type: tool, x: p.x, y: p.y, w: 0, h: 0, color: tool === 'highlight' && color === '#dc2626' ? '#facc15' : color, stroke });
    act.current = { mode: 'draw', id: n.id, sx: p.x, sy: p.y, orig: n };
  };

  const onObjDown = (e: React.PointerEvent, o: Obj, mode: 'move' | 'resize' | 'end') => {
    if (tool !== 'select' && mode === 'move') return; // let drawing tools draw over objects
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    const p = toPt(e);
    setSel(o.id);
    act.current = { mode, id: o.id, sx: p.x, sy: p.y, orig: o };
    wrap.current?.focus({ preventScroll: true });
  };

  const onMove = (e: React.PointerEvent) => {
    const a = act.current;
    if (!a || !info) return;
    const p = toPt(e);
    const dx = p.x - a.sx, dy = p.y - a.sy, o = a.orig;
    if (a.mode === 'draw') update(a.id, { w: dx, h: dy });
    else if (a.mode === 'move') update(a.id, { x: o.x + dx, y: o.y + dy });
    else if (a.mode === 'end') update(a.id, { w: o.w + dx, h: o.h + dy });
    else if (a.mode === 'resize') {
      if (o.type === 'text') {
        const size = Math.max(4, (o.size || 14) * Math.max(0.1, (o.w + dx) / o.w));
        const b = textBox(o.text || '', size);
        update(a.id, { size, w: b.w, h: b.h });
      } else if (o.type === 'image') {
        const w = Math.max(8, o.w + dx);
        update(a.id, { w, h: w * (o.ratio || 1) });
      } else update(a.id, { w: Math.max(4, o.w + dx), h: Math.max(4, o.h + dy) });
    }
  };

  const onUp = () => {
    const a = act.current;
    act.current = null;
    if (!a || a.mode !== 'draw') return;
    setObjs((os) => os.flatMap((o) => {
      if (o.id !== a.id) return [o];
      const tiny = o.type === 'line' ? Math.hypot(o.w, o.h) < 3 : Math.abs(o.w) < 3 || Math.abs(o.h) < 3;
      return tiny ? [] : [norm(o)];
    }));
    setTool('select');
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!selected || (e.target as HTMLElement).tagName === 'TEXTAREA' || (e.target as HTMLElement).tagName === 'INPUT') return;
    const step = e.shiftKey ? 10 : 1;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected.id); }
    else if (e.key === 'Escape') setSel(null);
    else if (mv[e.key]) { e.preventDefault(); update(selected.id, (o) => ({ ...o, x: o.x + mv[e.key][0], y: o.y + mv[e.key][1] })); }
  };

  const onImage = async (f: File) => {
    if (!info) return;
    try {
      const raw = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
      const img = await loadImage(raw);
      let src = raw;
      if (!/^data:image\/(png|jpeg)/.test(raw)) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 400; c.height = img.naturalHeight || 400;
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        src = c.toDataURL('image/png');
      }
      const ratio = (img.naturalHeight || 1) / (img.naturalWidth || 1);
      const w = info.w * 0.4;
      add({ type: 'image', x: (info.w - w) / 2, y: (info.h - w * ratio) / 2, w, h: w * ratio, color, stroke, src, ratio });
      setTool('select');
    } catch (e: any) { toast.error(e.message || 'Could not read that image'); }
  };

  // keep toolbar settings in sync with the selected object
  const setProp = (k: 'color' | 'stroke' | 'size', v: any) => {
    if (k === 'color') setColor(v);
    if (k === 'stroke') setStroke(v);
    if (k === 'size') setFontSize(v);
    if (!selected) return;
    if (k === 'size' && selected.type === 'text') { const b = textBox(selected.text || '', v); update(selected.id, { size: v, w: b.w, h: b.h }); }
    else if (k !== 'size') update(selected.id, { [k]: v } as Partial<Obj>);
  };

  const save = async () => {
    if (!pdf || !objs.length) return;
    setBusy(true);
    try {
      const doc = await openPdfLib(pdf.bytes);
      const helv: PDFFont = await doc.embedFont(StandardFonts.Helvetica);
      const imgs: Record<string, PDFImage> = {};
      const embed = async (src: string) => imgs[src] || (imgs[src] = /^data:image\/jpeg/.test(src) ? await doc.embedJpg(dataUrlToBytes(src)) : await doc.embedPng(dataUrlToBytes(src)));
      for (const o of objs) {
        const page = doc.getPage(o.page - 1);
        const c = hexToRgb01(o.color);
        const col = rgb(c.r, c.g, c.b);
        if (o.type === 'text') {
          const size = o.size || 14;
          let encodable = true;
          try { helv.encodeText(o.text || ''); } catch { encodable = false; }
          if (encodable) {
            (o.text || '').split('\n').forEach((l, i) => {
              if (l) page.drawText(l, { ...placeText(page, o.x, o.y + size * (0.95 + i * 1.2)), size, font: helv, color: col });
            });
          } else {
            page.drawImage(await embed(textToPng(o)), placeBox(page, o.x, o.y, o.w + 1, o.h + 1));
          }
        } else if (o.type === 'image' && o.src) {
          page.drawImage(await embed(o.src), placeBox(page, o.x, o.y, o.w, o.h));
        } else if (o.type === 'line') {
          page.drawLine({ start: displayToUser(page, o.x, o.y), end: displayToUser(page, o.x + o.w, o.y + o.h), thickness: o.stroke, color: col, lineCap: LineCapStyle.Round });
        } else if (o.type === 'rect') {
          page.drawRectangle({ ...placeBox(page, o.x, o.y, o.w, o.h), borderColor: col, borderWidth: o.stroke });
        } else if (o.type === 'highlight') {
          page.drawRectangle({ ...placeBox(page, o.x, o.y, o.w, o.h), color: col, opacity: 0.4, blendMode: BlendMode.Multiply });
        } else if (o.type === 'whiteout') {
          page.drawRectangle({ ...placeBox(page, o.x, o.y, o.w, o.h), color: rgb(1, 1, 1) });
        }
      }
      const bytes = await doc.save();
      downloadBlob(pdfBlob(bytes), `${baseName(pdf.name)}-edited.pdf`);
      toast.success('Edited PDF downloaded');
    } catch (e: any) { toast.error(e.message || 'Could not save'); } finally { setBusy(false); }
  };

  const pageObjs = objs.filter((o) => o.page === pageNo);
  const navBtn = 'p-2 rounded-lg border border-border text-foreground/80 hover:bg-muted/50 disabled:opacity-30';
  const hs = info ? info.w / 90 : 4; // handle radius in points

  return (
    <div className="space-y-5">
      <ToolHeader icon={FilePenLine} color={ACCENT} title="Edit PDF" sub="Add text, images, shapes, highlights and white-out boxes on top of your PDF pages." />
      <p className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
        <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        This adds new things on top of the page; it can’t change the PDF’s original text. To replace a word, cover it with White-out and type the new text over it
        (the old text is still inside the file — use Redact PDF to remove it for real).
      </p>

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF to edit" />
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
            <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages · {objs.length} added</span>
            <button onClick={() => setPdf(null)} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
          </div>

          <div className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-card/95 backdrop-blur space-y-2">
            <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Tools">
              {TOOLS.map((t) => {
                const I = t.icon;
                return (
                  <button key={t.v} onClick={() => { setTool(t.v); if (t.v === 'image') imgInput.current?.click(); }} aria-pressed={tool === t.v} title={t.label}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors"
                    style={tool === t.v ? { backgroundColor: ACCENT, borderColor: ACCENT, color: '#fff' } : { borderColor: 'hsl(var(--border))', color: '#9CA3AF' }}>
                    <I className="h-3.5 w-3.5" /><span className="hidden sm:inline">{t.label}</span><span className="sr-only sm:hidden">{t.label}</span>
                  </button>
                );
              })}
              <input ref={imgInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ''; }} />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <label className="flex items-center gap-1.5">Colour
                <input type="color" value={selected?.color ?? color} onChange={(e) => setProp('color', e.target.value)} className="h-7 w-9 rounded bg-transparent" />
              </label>
              <label className="flex items-center gap-1.5">Line
                <input type="number" min={0.5} max={20} step={0.5} value={selected?.stroke ?? stroke} onChange={(e) => setProp('stroke', Math.max(0.5, +e.target.value || 1))} className={`${inputCls} !w-16 !py-1`} />
              </label>
              <label className="flex items-center gap-1.5">Text size
                <input type="number" min={4} max={144} value={Math.round(selected?.type === 'text' ? selected.size || fontSize : fontSize)} onChange={(e) => setProp('size', Math.max(4, +e.target.value || 12))} className={`${inputCls} !w-16 !py-1`} />
              </label>
              {selected && <button onClick={() => remove(selected.id)} className="ml-auto flex items-center gap-1 text-red-600 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" />Delete selected</button>}
            </div>
            {selected?.type === 'text' && (
              <label className="block text-xs text-muted-foreground space-y-1">
                <span>Text</span>
                <textarea ref={textArea} rows={2} className={inputCls} value={selected.text} onChange={(e) => { const b = textBox(e.target.value, selected.size || 14); update(selected.id, { text: e.target.value, w: b.w, h: b.h }); }} />
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button className={navBtn} disabled={pageNo <= 1} onClick={() => { setPageNo((p) => p - 1); setSel(null); }} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-sm text-foreground/80">Page {pageNo} of {pdf.pages.length}</span>
            <button className={navBtn} disabled={pageNo >= pdf.pages.length} onClick={() => { setPageNo((p) => p + 1); setSel(null); }} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
          </div>

          <div ref={wrap} tabIndex={0} onKeyDown={onKey} className="w-full max-w-3xl mx-auto outline-none focus-visible:ring-2 focus-visible:ring-violet-400 rounded" aria-label="Page editor — select an object, then arrow keys move it and Delete removes it">
            {info && (
              <div className="relative bg-white shadow-lg select-none" style={{ aspectRatio: `${info.w} / ${info.h}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pageImg && <img src={pageImg} alt={`Page ${pageNo}`} className="absolute inset-0 w-full h-full" draggable={false} />}
                <svg ref={svg} viewBox={`0 0 ${info.w} ${info.h}`} className={`absolute inset-0 w-full h-full touch-none ${tool === 'select' ? '' : 'cursor-crosshair'}`}
                  onPointerDown={onBgDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                  {pageObjs.map((o) => {
                    const common = { onPointerDown: (e: React.PointerEvent) => onObjDown(e, o, 'move'), style: { cursor: tool === 'select' ? 'move' : undefined } };
                    const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h), w = Math.abs(o.w), h = Math.abs(o.h);
                    switch (o.type) {
                      case 'rect': return <rect key={o.id} {...common} x={x} y={y} width={w} height={h} fill="transparent" stroke={o.color} strokeWidth={o.stroke} />;
                      case 'highlight': return <rect key={o.id} {...common} x={x} y={y} width={w} height={h} fill={o.color} fillOpacity={0.4} style={{ ...common.style, mixBlendMode: 'multiply' }} />;
                      case 'whiteout': return <rect key={o.id} {...common} x={x} y={y} width={w} height={h} fill="#fff" stroke={sel === o.id ? 'none' : '#d1d5db'} strokeDasharray="3 3" strokeWidth={0.5} />;
                      case 'line': return (
                        <g key={o.id} {...common}>
                          <line x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke="transparent" strokeWidth={Math.max(10, o.stroke + 8)} />
                          <line x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke={o.color} strokeWidth={o.stroke} strokeLinecap="round" />
                        </g>
                      );
                      case 'image': return <image key={o.id} {...common} href={o.src} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio="none" />;
                      case 'text': return (
                        <g key={o.id} {...common}>
                          <rect x={o.x} y={o.y} width={o.w} height={o.h} fill="transparent" />
                          <text x={o.x} y={o.y} fill={o.color} fontSize={o.size} fontFamily={FONT_CSS} style={{ whiteSpace: 'pre' }}>
                            {(o.text || '').split('\n').map((l, i) => <tspan key={i} x={o.x} y={o.y + (o.size || 14) * (0.95 + i * 1.2)}>{l || ' '}</tspan>)}
                          </text>
                        </g>
                      );
                    }
                    return null;
                  })}
                  {selected && selected.page === pageNo && (selected.type === 'line' ? (
                    <>
                      <circle cx={selected.x} cy={selected.y} r={hs} fill={ACCENT} stroke="#fff" strokeWidth={hs / 3} onPointerDown={(e) => {
                        // move the start point: swap so the dragged end is the "end"
                        const o = selected; const flipped = { ...o, x: o.x + o.w, y: o.y + o.h, w: -o.w, h: -o.h };
                        update(o.id, flipped); onObjDown(e, flipped, 'end');
                      }} style={{ cursor: 'grab' }} />
                      <circle cx={selected.x + selected.w} cy={selected.y + selected.h} r={hs} fill={ACCENT} stroke="#fff" strokeWidth={hs / 3} onPointerDown={(e) => onObjDown(e, selected, 'end')} style={{ cursor: 'grab' }} />
                    </>
                  ) : (
                    <>
                      <rect x={selected.x - 2} y={selected.y - 2} width={selected.w + 4} height={selected.h + 4} fill="none" stroke={ACCENT} strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                      <circle cx={selected.x + selected.w + 2} cy={selected.y + selected.h + 2} r={hs} fill={ACCENT} stroke="#fff" strokeWidth={hs / 3} onPointerDown={(e) => onObjDown(e, selected, 'resize')} style={{ cursor: 'nwse-resize' }} />
                    </>
                  ))}
                </svg>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground text-center">Pick a tool, then click or drag on the page. Use Select to move things; drag the round handle to resize.</p>

          <ActionButton onClick={save} busy={busy} busyText="Saving…" disabled={!objs.length} color={ACCENT}><Download className="h-4 w-4" />Download edited PDF</ActionButton>
        </>
      )}
    </div>
  );
}
