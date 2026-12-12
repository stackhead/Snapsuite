'use client';

import { useEffect, useRef, useState } from 'react';
import { Combine, Download, ArrowUp, ArrowDown, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(20,184,166)';

type Item = { id: number; name: string; bmp: ImageBitmap; url: string };
type Layout = 'h' | 'v' | 'grid';
type Fit = 'contain' | 'cover';
type Rect = { x: number; y: number; w: number; h: number; sx: number; sy: number; sw: number; sh: number };

const MAX_SIDE = 16000, MAX_AREA = 100e6;

/** Plans where each image goes, in output pixels. */
function plan(items: Item[], layout: Layout, gap: number, outer: boolean, cols: number, fit: Fit) {
  const m = outer ? gap : 0;
  const rects: Rect[] = [];
  let W = 0, H = 0;
  const full = (b: ImageBitmap) => ({ sx: 0, sy: 0, sw: b.width, sh: b.height });
  if (layout === 'h') {
    const th = Math.min(4000, Math.min.apply(null, items.map((i) => i.bmp.height)));
    let x = m;
    items.forEach((i) => {
      const w = Math.round((i.bmp.width * th) / i.bmp.height);
      rects.push({ x, y: m, w, h: th, ...full(i.bmp) });
      x += w + gap;
    });
    W = x - gap + m; H = th + 2 * m;
  } else if (layout === 'v') {
    const tw = Math.min(4000, Math.min.apply(null, items.map((i) => i.bmp.width)));
    let y = m;
    items.forEach((i) => {
      const h = Math.round((i.bmp.height * tw) / i.bmp.width);
      rects.push({ x: m, y, w: tw, h, ...full(i.bmp) });
      y += h + gap;
    });
    W = tw + 2 * m; H = y - gap + m;
  } else {
    const c = Math.max(1, Math.min(cols, items.length));
    const r = Math.ceil(items.length / c);
    const cw = Math.min(2000, Math.min.apply(null, items.map((i) => i.bmp.width)));
    const first = items[0].bmp;
    const ch = Math.round((cw * first.height) / first.width);
    items.forEach((i, k) => {
      const cx = m + (k % c) * (cw + gap), cy = m + Math.floor(k / c) * (ch + gap);
      const b = i.bmp;
      if (fit === 'cover') {
        const s = Math.max(cw / b.width, ch / b.height);
        const sw = cw / s, sh = ch / s;
        rects.push({ x: cx, y: cy, w: cw, h: ch, sx: (b.width - sw) / 2, sy: (b.height - sh) / 2, sw, sh });
      } else {
        const s = Math.min(cw / b.width, ch / b.height);
        const w = b.width * s, h = b.height * s;
        rects.push({ x: cx + (cw - w) / 2, y: cy + (ch - h) / 2, w, h, ...full(b) });
      }
    });
    W = c * cw + (c - 1) * gap + 2 * m; H = r * ch + (r - 1) * gap + 2 * m;
  }
  const limit = Math.min(1, MAX_SIDE / Math.max(W, H), Math.sqrt(MAX_AREA / (W * H)));
  return { W, H, rects, limit };
}

function draw(canvas: HTMLCanvasElement, items: Item[], p: ReturnType<typeof plan>, scale: number, bg: string | null) {
  canvas.width = Math.max(1, Math.round(p.W * scale));
  canvas.height = Math.max(1, Math.round(p.H * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.imageSmoothingQuality = 'high';
  p.rects.forEach((r, k) => {
    ctx.drawImage(items[k].bmp, r.sx, r.sy, r.sw, r.sh, r.x * scale, r.y * scale, r.w * scale, r.h * scale);
  });
}

let nextId = 1;

export function ImageStitcher() {
  const [items, setItems] = useState<Item[]>([]);
  const [layout, setLayout] = useState<Layout>('h');
  const [cols, setCols] = useState(2);
  const [fit, setFit] = useState<Fit>('cover');
  const [gap, setGap] = useState(0);
  const [outer, setOuter] = useState(false);
  const [bg, setBg] = useState('#ffffff');
  const [transparent, setTransparent] = useState(false);
  const [fmt, setFmt] = useState<'png' | 'jpg'>('jpg');
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Item[]>([]);
  live.current = items;

  // Free everything on unmount
  useEffect(() => () => { live.current.forEach((i) => { i.bmp.close(); URL.revokeObjectURL(i.url); }); }, []);

  const add = async (files: File[]) => {
    const out: Item[] = [];
    for (const f of files.filter((x) => x.type.startsWith('image/'))) {
      try { out.push({ id: nextId++, name: f.name, bmp: await createImageBitmap(f), url: URL.createObjectURL(f) }); }
      catch { toast.error(`Could not read ${f.name}`); }
    }
    if (out.length) setItems((old) => old.concat(out));
  };
  const remove = (id: number) => setItems((old) => {
    const it = old.find((i) => i.id === id);
    if (it) { it.bmp.close(); URL.revokeObjectURL(it.url); }
    return old.filter((i) => i.id !== id);
  });
  const move = (k: number, d: number) => setItems((old) => {
    const j = k + d;
    if (j < 0 || j >= old.length) return old;
    const a = old.slice();
    const t = a[k]; a[k] = a[j]; a[j] = t;
    return a;
  });

  const fill = transparent && fmt === 'png' ? null : bg;

  useEffect(() => {
    const c = previewRef.current;
    if (!c || !items.length) return;
    const p = plan(items, layout, gap, outer, cols, fit);
    draw(c, items, p, Math.min(1, 900 / Math.max(p.W, p.H)), fill);
  }, [items, layout, gap, outer, cols, fit, fill]);

  const save = async () => {
    if (!items.length) return;
    setBusy(true);
    try {
      const p = plan(items, layout, gap, outer, cols, fit);
      const c = document.createElement('canvas');
      draw(c, items, p, p.limit, fill ?? (fmt === 'jpg' ? '#ffffff' : null));
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92));
      c.width = c.height = 0;
      if (!blob) throw new Error('Image too large for this browser. Try fewer or smaller images.');
      downloadBlob(blob, `stitched_${items.length}.${fmt}`);
      if (p.limit < 1) toast.info('Result was scaled down to stay within browser limits');
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const p = items.length ? plan(items, layout, gap, outer, cols, fit) : null;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Combine} color={ACCENT} title="Image Stitcher" sub="Join photos side by side, stacked, or as a grid, with an optional gap and background." />
      <DropZone accept="image/*" multiple label="Add images (pick several)" color={ACCENT} onFiles={add} />

      {items.length > 0 && (
        <div className="space-y-4">
          <ul className="space-y-1.5" aria-label="Image order">
            {items.map((it, k) => (
              <li key={it.id} className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border px-2 py-1.5 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.url} alt="" className="h-9 w-9 object-cover rounded" />
                <span className="flex-1 truncate text-foreground/80">{k + 1}. {it.name}</span>
                <button onClick={() => move(k, -1)} disabled={k === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label={`Move ${it.name} up`}><ArrowUp className="h-4 w-4" /></button>
                <button onClick={() => move(k, 1)} disabled={k === items.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label={`Move ${it.name} down`}><ArrowDown className="h-4 w-4" /></button>
                <button onClick={() => remove(it.id)} className="p-1 text-muted-foreground hover:text-foreground" aria-label={`Remove ${it.name}`}><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Layout</p>
            <Chips value={layout} onChange={setLayout} color={ACCENT} options={[{ v: 'h', label: 'Side by side' }, { v: 'v', label: 'Stacked' }, { v: 'grid', label: 'Grid' }]} />
          </div>
          {layout === 'grid' && (
            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <label htmlFor="st-cols" className="text-xs text-muted-foreground">Columns: {cols}</label>
                <input id="st-cols" type="range" min={1} max={Math.max(2, Math.min(8, items.length))} value={cols} onChange={(e) => setCols(+e.target.value)} className="w-full" />
              </div>
              <Chips value={fit} onChange={setFit} color={ACCENT} options={[{ v: 'cover', label: 'Fill cells (crop)' }, { v: 'contain', label: 'Fit whole image' }]} />
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="st-gap" className="text-xs text-muted-foreground">Gap: {gap}px</label>
              <input id="st-gap" type="range" min={0} max={120} step={2} value={gap} onChange={(e) => setGap(+e.target.value)} className="w-full" />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <label className="flex items-center gap-2">
                Background
                <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-12 rounded bg-transparent border border-border" disabled={transparent && fmt === 'png'} />
              </label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={outer} onChange={(e) => setOuter(e.target.checked)} />Border around</label>
              {fmt === 'png' && <label className="flex items-center gap-2"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />Transparent</label>}
            </div>
          </div>

          <div className="flex justify-center rounded-lg bg-muted border border-border p-2">
            <canvas ref={previewRef} className="max-w-full max-h-[420px] w-auto h-auto" aria-label="Stitched preview" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Chips value={fmt} onChange={setFmt} color={ACCENT} options={[{ v: 'jpg', label: 'JPG' }, { v: 'png', label: 'PNG' }]} />
            {p && <span className="text-xs text-muted-foreground">{Math.round(p.W * p.limit)}×{Math.round(p.H * p.limit)}px</span>}
          </div>
          <ActionButton onClick={save} busy={busy} color={ACCENT}><Download className="h-4 w-4" />Download {fmt.toUpperCase()}</ActionButton>
        </div>
      )}
    </div>
  );
}
