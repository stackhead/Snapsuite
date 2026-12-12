'use client';

import { useEffect, useRef, useState } from 'react';
import { GalleryHorizontal, Download, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(217,70,239)';

type Size = '1080x1350' | '1080x1080';
type Slide = { blob: Blob; url: string };

/** Where the image sits on the full panorama (cover-fit, positioned by posX/posY 0..100). */
function layout(img: ImageBitmap, totalW: number, H: number, posX: number, posY: number) {
  const s = Math.max(totalW / img.width, H / img.height);
  const dw = img.width * s, dh = img.height * s;
  return { dx: (totalW - dw) * (posX / 100), dy: (H - dh) * (posY / 100), dw, dh };
}

export function CarouselSplitter() {
  const [file, setFile] = useState<File | null>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [n, setN] = useState(3);
  const [size, setSize] = useState<Size>('1080x1350');
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const [W, H] = size.split('x').map(Number);

  const clearSlides = () => setSlides((old) => (old.length ? [] : old)); // URLs revoked by the effect cleanup

  const pick = async (f: File) => {
    try {
      const bmp = await createImageBitmap(f);
      setImg(bmp);
      setFile(f);
      clearSlides();
      // Suggest a slide count from the image's shape
      const guess = Math.round((bmp.width / bmp.height) / (1080 / 1350));
      setN(Math.min(10, Math.max(2, guess)));
    } catch { toast.error('Could not read that image'); }
  };

  useEffect(() => () => { img?.close(); }, [img]);
  useEffect(() => () => { slides.forEach((s) => URL.revokeObjectURL(s.url)); }, [slides]);

  // Live preview of the whole panorama with slide cut lines
  useEffect(() => {
    const c = previewRef.current;
    if (!img || !c) return;
    const totalW = W * n;
    const scale = Math.min(1, 1200 / totalW);
    c.width = Math.round(totalW * scale); c.height = Math.round(H * scale);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
    const l = layout(img, totalW, H, posX, posY);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, l.dx * scale, l.dy * scale, l.dw * scale, l.dh * scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    for (let i = 1; i < n; i++) {
      const x = Math.round(i * W * scale) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke();
    }
  }, [img, n, W, H, posX, posY]);

  // Any setting change makes old slides stale
  useEffect(() => { clearSlides(); }, [n, size, posX, posY]);

  const split = async () => {
    if (!img) return;
    setBusy(true);
    try {
      const totalW = W * n;
      const l = layout(img, totalW, H, posX, posY);
      const out: Slide[] = [];
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, l.dx - i * W, l.dy, l.dw, l.dh);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.93));
        if (!blob) throw new Error('Could not encode slide');
        out.push({ blob, url: URL.createObjectURL(blob) });
      }
      c.width = c.height = 0;
      setSlides(out);
      toast.success(`${n} slides ready`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const base = file ? file.name.replace(/\.[^.]+$/, '') : 'carousel';
  const nameOf = (i: number) => `${base}_slide${String(i + 1).padStart(2, '0')}.jpg`;
  const tooShort = img ? img.width / img.height < (W * n) / H * 0.5 : false;

  return (
    <div className="space-y-5">
      <ToolHeader icon={GalleryHorizontal} color={ACCENT} title="Carousel Splitter" sub="Cut one wide image into 2–10 slides for a seamless swipe on Instagram." />
      <DropZone accept="image/*" label="Choose a wide / panorama image" color={ACCENT} onFiles={(f) => pick(f[0])} />

      {img && (
        <div className="space-y-4">
          <div className="rounded-lg bg-muted border border-border p-2 overflow-x-auto">
            <canvas ref={previewRef} className="max-w-full h-auto mx-auto block" aria-label="Panorama preview with slide cut lines" />
          </div>
          {tooShort && <p className="text-xs text-amber-600">This image is narrow for {n} slides, so a lot of the top and bottom will be cut. Try fewer slides.</p>}

          <div className="space-y-1">
            <label htmlFor="cs-n" className="text-xs text-muted-foreground">Number of slides: {n}</label>
            <input id="cs-n" type="range" min={2} max={10} step={1} value={n} onChange={(e) => setN(+e.target.value)} className="w-full" />
          </div>
          <Chips value={size} onChange={setSize} color={ACCENT} options={[{ v: '1080x1350', label: 'Portrait 1080×1350' }, { v: '1080x1080', label: 'Square 1080×1080' }]} />
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="cs-x" className="text-xs text-muted-foreground">Horizontal position: {posX}%</label>
              <input id="cs-x" type="range" min={0} max={100} value={posX} onChange={(e) => setPosX(+e.target.value)} className="w-full" />
            </div>
            <div className="space-y-1">
              <label htmlFor="cs-y" className="text-xs text-muted-foreground">Vertical position: {posY}%</label>
              <input id="cs-y" type="range" min={0} max={100} value={posY} onChange={(e) => setPosY(+e.target.value)} className="w-full" />
            </div>
          </div>
          <ActionButton onClick={split} busy={busy} busyText="Cutting slides…" color={ACCENT}><Scissors className="h-4 w-4" />Make {n} slides</ActionButton>

          {slides.length > 0 && (
            <div className="space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-2">
                {slides.map((s, i) => (
                  <div key={s.url} className="shrink-0 w-28 space-y-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.url} alt={`Slide ${i + 1}`} className="w-full rounded border border-border" />
                    <button onClick={() => downloadBlob(s.blob, nameOf(i))} className="w-full flex items-center justify-center gap-1 text-xs text-foreground/80 hover:text-foreground bg-muted/50 rounded py-1">
                      <Download className="h-3 w-3" />Slide {i + 1}
                    </button>
                  </div>
                ))}
              </div>
              <button
                onClick={() => slides.forEach((s, i) => setTimeout(() => downloadBlob(s.blob, nameOf(i)), i * 350))}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted"
              >
                <Download className="h-4 w-4" />Download all {slides.length}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
