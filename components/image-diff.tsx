'use client';

import { useEffect, useRef, useState } from 'react';
import { Diff, Download, ArrowLeftRight } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(244,63,94)';
const WORK_MAX = 1600;

type Pic = { file: File; url: string; bmp: ImageBitmap };
type Mode = 'slider' | 'diff' | 'side';

function pixels(bmp: ImageBitmap, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  c.width = c.height = 0;
  return d;
}

export function ImageDiff() {
  const [a, setA] = useState<Pic | null>(null);
  const [b, setB] = useState<Pic | null>(null);
  const [mode, setMode] = useState<Mode>('slider');
  const [pos, setPos] = useState(50);
  const [threshold, setThreshold] = useState(16);
  const [pct, setPct] = useState<number | null>(null);
  const diffRef = useRef<HTMLCanvasElement>(null);
  const data = useRef<{ a: ImageData; b: ImageData } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // Free pictures that are no longer A or B (swapping keeps both alive)
  const owned = useRef<Pic[]>([]);
  useEffect(() => {
    const keep = [a, b].filter((p): p is Pic => !!p);
    owned.current.forEach((p) => { if (keep.indexOf(p) < 0) { p.bmp.close(); URL.revokeObjectURL(p.url); } });
    owned.current = keep;
  }, [a, b]);
  useEffect(() => () => { owned.current.forEach((p) => { p.bmp.close(); URL.revokeObjectURL(p.url); }); owned.current = []; }, []);

  const load = async (f: File, set: (p: Pic) => void) => {
    if (!f.type.startsWith('image/')) { toast.error('Please choose an image'); return; }
    try { set({ file: f, url: URL.createObjectURL(f), bmp: await createImageBitmap(f) }); }
    catch { toast.error(`Could not read ${f.name}`); }
  };

  // Read both images at the same working size (B is scaled to A's size)
  useEffect(() => {
    data.current = null;
    setPct(null);
    if (!a || !b) return;
    const s = Math.min(1, WORK_MAX / Math.max(a.bmp.width, a.bmp.height));
    const w = Math.max(1, Math.round(a.bmp.width * s)), h = Math.max(1, Math.round(a.bmp.height * s));
    data.current = { a: pixels(a.bmp, w, h), b: pixels(b.bmp, w, h) };
  }, [a, b]);

  // Build the difference picture
  useEffect(() => {
    const t = setTimeout(() => {
      const d = data.current, c = diffRef.current;
      if (!d || !c) return;
      const { width: w, height: h } = d.a;
      c.width = w; c.height = h;
      const out = new ImageData(w, h);
      const A = d.a.data, B = d.b.data, O = out.data;
      let changed = 0;
      for (let i = 0; i < A.length; i += 4) {
        const diff = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]), Math.abs(A[i + 3] - B[i + 3]));
        if (diff > threshold) {
          changed++;
          const k = 0.55 + 0.45 * (diff / 255);
          O[i] = 255 * k; O[i + 1] = 30 * k; O[i + 2] = 90 * k; O[i + 3] = 255;
        } else {
          const g = (A[i] * 0.299 + A[i + 1] * 0.587 + A[i + 2] * 0.114) * 0.35;
          O[i] = O[i + 1] = O[i + 2] = g; O[i + 3] = 255;
        }
      }
      c.getContext('2d')!.putImageData(out, 0, 0);
      setPct((changed / (w * h)) * 100);
    }, 120);
    return () => clearTimeout(t);
  }, [a, b, threshold]);

  const setFromPointer = (clientX: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  const swap = () => { const t = a; setA(b); setB(t); };
  const sizeNote = a && b && (a.bmp.width !== b.bmp.width || a.bmp.height !== b.bmp.height);

  const saveDiff = () => diffRef.current?.toBlob((bl) => bl && downloadBlob(bl, 'difference.png'), 'image/png');

  const slot = (label: string, p: Pic | null, set: (p: Pic) => void) => (
    <DropZone accept="image/*" label={label} color={ACCENT} onFiles={(f) => load(f[0], set)}>
      {p ? (
        <div className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={label} className="max-h-28 mx-auto rounded" />
          <p className="text-xs text-muted-foreground truncate">{p.file.name} · {p.bmp.width}×{p.bmp.height}</p>
        </div>
      ) : undefined}
    </DropZone>
  );

  return (
    <div className="space-y-5">
      <ToolHeader icon={Diff} color={ACCENT} title="Image Compare" sub="Spot what changed between two images: slide between them or see a pixel-difference map." />
      <div className="grid sm:grid-cols-2 gap-3">
        {slot('Image A (before)', a, setA)}
        {slot('Image B (after)', b, setB)}
      </div>

      {a && b && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Chips value={mode} onChange={setMode} color={ACCENT} options={[{ v: 'slider', label: 'Slider' }, { v: 'side', label: 'Side by side' }, { v: 'diff', label: 'Difference' }]} />
            <button onClick={swap} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted"><ArrowLeftRight className="h-3.5 w-3.5" />Swap A/B</button>
          </div>
          {sizeNote && <p className="text-xs text-amber-600">The images are different sizes, so B is stretched to A&apos;s size for comparing.</p>}

          {mode === 'slider' && (
            <div className="space-y-2">
              <div
                ref={wrapRef}
                className="relative mx-auto max-w-full overflow-hidden rounded-lg border border-border select-none touch-none cursor-ew-resize"
                style={{ aspectRatio: `${a.bmp.width} / ${a.bmp.height}`, maxHeight: 480, width: `min(100%, ${Math.round((480 * a.bmp.width) / a.bmp.height)}px)` }}
                onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); setFromPointer(e.clientX); }}
                onPointerMove={(e) => dragging.current && setFromPointer(e.clientX)}
                onPointerUp={() => { dragging.current = false; }}
                onPointerCancel={() => { dragging.current = false; }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt="Image A" draggable={false} className="absolute inset-0 w-full h-full object-fill" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.url} alt="Image B" draggable={false} className="absolute inset-0 w-full h-full object-fill" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
                <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
                <span className="absolute top-2 left-2 text-[10px] font-semibold bg-black/60 text-white rounded px-1.5 py-0.5">A</span>
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-black/60 text-white rounded px-1.5 py-0.5">B</span>
              </div>
              <label htmlFor="diff-pos" className="sr-only">Slider position</label>
              <input id="diff-pos" type="range" min={0} max={100} step={0.5} value={pos} onChange={(e) => setPos(+e.target.value)} className="w-full" />
            </div>
          )}

          {mode === 'side' && (
            <div className="grid grid-cols-2 gap-2">
              {[a, b].map((p, i) => (
                <figure key={i} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={i ? 'Image B' : 'Image A'} className="w-full rounded border border-border" />
                  <figcaption className="text-xs text-muted-foreground text-center">{i ? 'B' : 'A'}</figcaption>
                </figure>
              ))}
            </div>
          )}

          <div className={mode === 'diff' ? 'space-y-3' : 'hidden'}>
            <div className="flex justify-center rounded-lg bg-muted border border-border p-2">
              <canvas ref={diffRef} className="max-w-full max-h-[480px] w-auto h-auto" aria-label="Difference map: changed pixels are pink" />
            </div>
            <div className="space-y-1">
              <label htmlFor="diff-th" className="text-xs text-muted-foreground">Ignore small changes up to: {threshold} (of 255)</label>
              <input id="diff-th" type="range" min={0} max={128} value={threshold} onChange={(e) => setThreshold(+e.target.value)} className="w-full" />
            </div>
            <button onClick={saveDiff} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted"><Download className="h-3.5 w-3.5" />Save difference PNG</button>
          </div>

          {pct !== null && (
            <div className="rounded-lg bg-muted/50 border border-border p-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold" style={{ color: ACCENT }}>{pct < 0.01 && pct > 0 ? '<0.01' : pct.toFixed(2)}%</span>
              <span className="text-sm text-muted-foreground">of pixels changed{pct === 0 ? ' (identical at this tolerance)' : ''}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
