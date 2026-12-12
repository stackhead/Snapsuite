'use client';

import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ScanLine, Camera, ImagePlus, X, RotateCw, ArrowLeft, ArrowRight, Trash2, Download, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';
import { loadImage, canvasToBytes, pdfBlob } from '@/lib/pdf-client';

const ACCENT = '#22c55e';
const MAX_SRC = 2400; // stored source size (long edge)
const PREVIEW = 520;

type Filter = 'original' | 'gray' | 'doc';
type Pt = [number, number];
interface Page { id: string; w: number; h: number; corners: Pt[]; filter: Filter; rot: number; thumb: string }

const FULL: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]];

/* ───────────── pure image helpers ───────────── */

/** Homography mapping (0,0),(W,0),(W,H),(0,H) to the 4 source points. Returns [a..h]. */
function homography(W: number, H: number, q: Pt[]): number[] {
  const src: Pt[] = [[0, 0], [W, 0], [W, H], [0, H]];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c] || 1e-12;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / d;
      if (!f) continue;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return b.map((v, i) => v / A[i][i]);
}

/** Perspective-warp the quad `q` (pixel coords in src) into a W×H image (bilinear). */
function warp(src: ImageData, q: Pt[], W: number, H: number): ImageData {
  const [a, b, c, d, e, f, g, h] = homography(W, H, q);
  const out = new ImageData(W, H);
  const s = src.data, o = out.data, sw = src.width, sh = src.height;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = g * x + h * y + 1;
      let u = (a * x + b * y + c) / den, v = (d * x + e * y + f) / den;
      u = Math.min(sw - 1.001, Math.max(0, u)); v = Math.min(sh - 1.001, Math.max(0, v));
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const oi = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = s[i00 + k] + (s[i10 + k] - s[i00 + k]) * fx;
        const bot = s[i01 + k] + (s[i11 + k] - s[i01 + k]) * fx;
        o[oi + k] = top + (bot - top) * fy;
      }
      o[oi + 3] = 255;
    }
  }
  return out;
}

function toGray(img: ImageData): Uint8ClampedArray {
  const d = img.data, n = img.width * img.height, g = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) g[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  return g;
}

/** "Document" filter: remove uneven lighting (divide by a blurred background), then boost contrast. */
function docFilter(img: ImageData) {
  const { width: w, height: h } = img;
  const g = toGray(img);
  // integral image for a fast box blur
  const I = new Uint32Array((w + 1) * (h + 1));
  for (let y = 1; y <= h; y++) {
    let row = 0;
    for (let x = 1; x <= w; x++) { row += g[(y - 1) * w + x - 1]; I[y * (w + 1) + x] = I[(y - 1) * (w + 1) + x] + row; }
  }
  const R = Math.max(8, Math.round(Math.max(w, h) / 40));
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
      const sum = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const bg = Math.max(1, sum / ((x1 - x0) * (y1 - y0)));
      const ratio = g[y * w + x] / bg;
      let t = (ratio - 0.6) / 0.32;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const v = 255 * Math.pow(t, 1.5);
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }
}

function grayFilter(img: ImageData) {
  const g = toGray(img), d = img.data;
  for (let i = 0; i < g.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i];
}

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const isFull = (c: Pt[]) => c.every((p, i) => Math.abs(p[0] - FULL[i][0]) < 1e-3 && Math.abs(p[1] - FULL[i][1]) < 1e-3);

/** Crop/warp, rotate and filter a source canvas → new canvas. `maxOut` limits the output long edge. */
function processPage(src: HTMLCanvasElement, p: Page, maxOut: number): HTMLCanvasElement {
  const sw = src.width, sh = src.height;
  const q = p.corners.map(([x, y]) => [x * sw, y * sh] as Pt);
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const k = Math.min(1, maxOut / Math.max(W, H));
  W = Math.max(1, Math.round(W * k)); H = Math.max(1, Math.round(H * k));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  let data: ImageData;
  if (isFull(p.corners)) {
    ctx.drawImage(src, 0, 0, W, H);
    data = ctx.getImageData(0, 0, W, H);
  } else {
    data = warp(src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, sw, sh), q, W, H);
  }
  if (p.filter === 'gray') grayFilter(data);
  if (p.filter === 'doc') docFilter(data);
  ctx.putImageData(data, 0, 0);
  if (!p.rot) return c;
  const r = document.createElement('canvas');
  const swap = p.rot % 180 !== 0;
  r.width = swap ? H : W; r.height = swap ? W : H;
  const rc = r.getContext('2d')!;
  rc.translate(r.width / 2, r.height / 2);
  rc.rotate((p.rot * Math.PI) / 180);
  rc.drawImage(c, -W / 2, -H / 2);
  return r;
}

function scaledCanvas(img: CanvasImageSource, w: number, h: number, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/* ───────────── component ───────────── */

export function ScanToPdf() {
  const [pages, setPages] = useState<Page[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [size, setSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [quality, setQuality] = useState<'small' | 'good' | 'best'>('good');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const srcs = useRef<Record<string, { full: HTMLCanvasElement; small: HTMLCanvasElement; url: string }>>({});
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const dragCorner = useRef<number | null>(null);

  const stopCam = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setCamOn(false); };
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const startCam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { toast.error('Camera not available here — use “Take / choose photos” instead'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
      stream.current = s;
      setCamOn(true);
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } });
    } catch (e: any) {
      toast.error(e?.name === 'NotAllowedError' ? 'Camera permission was denied — use “Take / choose photos” instead' : 'Could not open the camera — use “Take / choose photos” instead');
    }
  };

  const addSource = (img: CanvasImageSource, w: number, h: number) => {
    const id = Math.random().toString(36).slice(2);
    const full = scaledCanvas(img, w, h, MAX_SRC);
    const small = scaledCanvas(full, full.width, full.height, PREVIEW);
    srcs.current[id] = { full, small, url: small.toDataURL('image/jpeg', 0.8) };
    const p: Page = { id, w: full.width, h: full.height, corners: FULL.map((c) => [c[0], c[1]] as Pt), filter: 'doc', rot: 0, thumb: '' };
    p.thumb = processPage(small, p, 240).toDataURL('image/jpeg', 0.7);
    setPages((ps) => [...ps, p]);
    setActive(id);
    setResult('');
  };

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    addSource(v, v.videoWidth, v.videoHeight);
    toast.success('Page captured');
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(f);
      try { const img = await loadImage(url); addSource(img, img.naturalWidth, img.naturalHeight); }
      catch (e: any) { toast.error(`${f.name}: ${e.message}`); }
      finally { URL.revokeObjectURL(url); }
    }
  };

  const update = (id: string, patch: Partial<Page>) => setPages((ps) => ps.map((p) => {
    if (p.id !== id) return p;
    const n = { ...p, ...patch };
    const s = srcs.current[id];
    if (s) n.thumb = processPage(s.small, n, 240).toDataURL('image/jpeg', 0.7);
    return n;
  }));

  const remove = (id: string) => {
    delete srcs.current[id];
    setPages((ps) => ps.filter((p) => p.id !== id));
    if (active === id) setActive(null);
  };
  const move = (i: number, j: number) => setPages((ps) => {
    if (j < 0 || j >= ps.length) return ps;
    const n = ps.slice(); const [m] = n.splice(i, 1); n.splice(j, 0, m); return n;
  });

  const cur = pages.find((p) => p.id === active) || null;

  // corner dragging (live corners kept locally to avoid reprocessing on every move)
  const [liveCorners, setLiveCorners] = useState<Pt[] | null>(null);
  const corners = liveCorners || cur?.corners || FULL;
  const ptFromEvent = (e: React.PointerEvent): Pt => {
    const r = editor.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const onCornerDown = (e: React.PointerEvent, i: number) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragCorner.current = i;
    setLiveCorners(corners.map((c) => [c[0], c[1]] as Pt));
  };
  const onCornerMove = (e: React.PointerEvent) => {
    const i = dragCorner.current;
    if (i === null || !liveCorners) return;
    const n = liveCorners.slice(); n[i] = ptFromEvent(e); setLiveCorners(n);
  };
  const onCornerUp = () => {
    if (dragCorner.current !== null && cur && liveCorners) update(cur.id, { corners: liveCorners });
    dragCorner.current = null; setLiveCorners(null);
  };
  const onCornerKey = (e: React.KeyboardEvent, i: number) => {
    if (!cur) return;
    const step = e.shiftKey ? 0.02 : 0.005;
    const mv: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!mv[e.key]) return;
    e.preventDefault();
    const n = cur.corners.slice();
    n[i] = [Math.min(1, Math.max(0, n[i][0] + mv[e.key][0])), Math.min(1, Math.max(0, n[i][1] + mv[e.key][1]))];
    update(cur.id, { corners: n });
  };

  const build = async () => {
    if (!pages.length) return;
    setBusy(true); setResult('');
    try {
      const doc = await PDFDocument.create();
      const maxOut = quality === 'small' ? 1400 : quality === 'good' ? 2000 : 2400;
      const q = quality === 'small' ? 0.6 : quality === 'good' ? 0.75 : 0.88;
      for (const p of pages) {
        const s = srcs.current[p.id];
        const c = processPage(s.full, p, maxOut);
        const jpg = await doc.embedJpg(await canvasToBytes(c, 'image/jpeg', q));
        let pw: number, ph: number;
        if (size === 'fit') { pw = c.width * (72 / 200); ph = c.height * (72 / 200); }
        else {
          [pw, ph] = size === 'a4' ? [595.28, 841.89] : [612, 792];
          if (c.width > c.height) [pw, ph] = [ph, pw];
        }
        const page = doc.addPage([pw, ph]);
        const r = Math.min(pw / c.width, ph / c.height);
        const dw = c.width * r, dh = c.height * r;
        page.drawImage(jpg, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
        c.width = c.height = 0;
      }
      const bytes = await doc.save();
      downloadBlob(pdfBlob(bytes), `scan-${new Date().toISOString().slice(0, 10)}.pdf`);
      setResult(`${pages.length} page${pages.length > 1 ? 's' : ''} · ${formatBytes(bytes.length)}`);
    } catch (e: any) { toast.error(e.message || 'Could not create the PDF'); } finally { setBusy(false); }
  };

  const smallBtn = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 border border-border hover:bg-muted/50 disabled:opacity-40';
  const CORNER_NAMES = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

  return (
    <div className="space-y-5">
      <ToolHeader icon={ScanLine} color={ACCENT} title="Scan to PDF" sub="Photograph paper pages with your camera, crop to the paper, clean them up and save as one PDF." />

      <div className="flex flex-wrap gap-2">
        {!camOn ? (
          <button onClick={startCam} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}><Camera className="h-4 w-4" />Open camera</button>
        ) : (
          <button onClick={stopCam} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-foreground/80 border border-input"><X className="h-4 w-4" />Close camera</button>
        )}
        <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-foreground/80 border border-input hover:bg-muted/50"><ImagePlus className="h-4 w-4" />Take / choose photos</button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>

      {camOn && (
        <div className="space-y-2">
          <video ref={video} playsInline muted className="w-full max-h-[60vh] rounded-lg bg-black object-contain" aria-label="Camera preview" />
          <button onClick={capture} className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-white font-medium" style={{ backgroundColor: ACCENT }}><Camera className="h-5 w-5" />Capture page</button>
          <p className="text-xs text-muted-foreground text-center">Tip: lay the page on a dark surface with even light.</p>
        </div>
      )}

      {pages.length > 0 && (
        <>
          <ul className="flex gap-2 overflow-x-auto pb-2" aria-label="Scanned pages">
            {pages.map((p, i) => (
              <li key={p.id} className={`shrink-0 w-24 rounded-lg border overflow-hidden ${active === p.id ? 'border-green-500' : 'border-border'}`}>
                <button onClick={() => setActive(p.id)} className="block w-full aspect-[3/4] bg-muted/50" aria-label={`Edit page ${i + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumb} alt="" className="w-full h-full object-contain" />
                </button>
                <div className="flex justify-between bg-card border-t border-border text-muted-foreground">
                  <button className="p-1 hover:text-foreground disabled:opacity-30" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move page ${i + 1} earlier`}><ArrowLeft className="h-3.5 w-3.5" /></button>
                  <span className="text-[11px] py-1">{i + 1}</span>
                  <button className="p-1 hover:text-foreground disabled:opacity-30" disabled={i === pages.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move page ${i + 1} later`}><ArrowRight className="h-3.5 w-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>

          {cur && srcs.current[cur.id] && (
            <section className="rounded-xl border border-border p-3 space-y-3" aria-label="Edit page">
              <div className="flex flex-wrap items-center gap-2">
                <Chips value={cur.filter} onChange={(v) => update(cur.id, { filter: v })} color={ACCENT}
                  options={[{ v: 'original', label: 'Original' }, { v: 'gray', label: 'Grayscale' }, { v: 'doc', label: 'B&W document' }]} />
                <div className="ml-auto flex gap-2">
                  <button className={smallBtn} onClick={() => update(cur.id, { corners: FULL.map((c) => [c[0], c[1]] as Pt) })}><Maximize2 className="h-3.5 w-3.5" />Full image</button>
                  <button className={smallBtn} onClick={() => update(cur.id, { rot: (cur.rot + 90) % 360 })}><RotateCw className="h-3.5 w-3.5" />Rotate</button>
                  <button className={`${smallBtn} hover:!text-red-600`} onClick={() => remove(cur.id)}><Trash2 className="h-3.5 w-3.5" />Delete</button>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Drag the 4 corners onto the paper’s corners</p>
                  <div ref={editor} className="relative select-none touch-none mx-auto" style={{ aspectRatio: `${cur.w} / ${cur.h}`, width: `min(100%, calc(60vh * ${cur.w / cur.h}))` }}
                    onPointerMove={onCornerMove} onPointerUp={onCornerUp} onPointerCancel={onCornerUp}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={srcs.current[cur.id].url} alt="Original photo" className="absolute inset-0 w-full h-full rounded" draggable={false} />
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
                      <polygon points={corners.map((c) => `${c[0] * 100},${c[1] * 100}`).join(' ')} fill="rgba(34,197,94,0.15)" stroke="#22c55e" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    </svg>
                    {corners.map((c, i) => (
                      <button key={i} onPointerDown={(e) => onCornerDown(e, i)} onKeyDown={(e) => onCornerKey(e, i)}
                        aria-label={`Move ${CORNER_NAMES[i]} corner (arrow keys)`}
                        className="absolute h-7 w-7 -ml-3.5 -mt-3.5 rounded-full border-2 border-white bg-green-500/80 shadow touch-none focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
                        style={{ left: `${c[0] * 100}%`, top: `${c[1] * 100}%` }} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Result</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cur.thumb} alt="Processed page" className="mx-auto max-h-[60vh] rounded bg-white" />
                </div>
              </div>
            </section>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Page size</p>
              <Chips value={size} onChange={setSize} color={ACCENT} options={[{ v: 'a4', label: 'A4' }, { v: 'letter', label: 'Letter' }, { v: 'fit', label: 'Fit photo' }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">File size / quality</p>
              <Chips value={quality} onChange={setQuality} color={ACCENT} options={[{ v: 'small', label: 'Small' }, { v: 'good', label: 'Good' }, { v: 'best', label: 'Best' }]} />
            </div>
          </div>
          <ActionButton onClick={build} busy={busy} busyText="Creating PDF…" color={ACCENT}><Download className="h-4 w-4" />Save PDF ({pages.length} page{pages.length > 1 ? 's' : ''})</ActionButton>
          {result && <p className="text-sm text-muted-foreground text-center">Done: {result}</p>}
        </>
      )}
    </div>
  );
}
