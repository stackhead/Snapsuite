'use client';

import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { FileText, ArrowUp, ArrowDown, X, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import { loadImage, canvasToBytes, pdfBlob } from '@/lib/pdf-client';

const ACCENT = '#eab308';
const MM = 72 / 25.4; // points per mm

type Size = 'a4' | 'letter' | 'fit';
type Orient = 'auto' | 'portrait' | 'landscape';
type Fit = 'contain' | 'cover';
type MaxRes = '0' | '2400' | '1600';

const SIZES: Record<'a4' | 'letter', [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };

interface Img { id: string; file: File; url: string; w: number; h: number }

export function ImageToPdf() {
  const [images, setImages] = useState<Img[]>([]);
  const [size, setSize] = useState<Size>('a4');
  const [orient, setOrient] = useState<Orient>('auto');
  const [margin, setMargin] = useState('10');
  const [fit, setFit] = useState<Fit>('contain');
  const [quality, setQuality] = useState(80);
  const [maxRes, setMaxRes] = useState<MaxRes>('2400');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = async (files: File[]) => {
    const list = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
    if (!list.length) { toast.error('Please choose image files'); return; }
    const items: Img[] = [];
    for (const f of list) {
      const url = URL.createObjectURL(f);
      try {
        const img = await loadImage(url);
        urls.current.push(url);
        items.push({ id: Math.random().toString(36).slice(2), file: f, url, w: img.naturalWidth, h: img.naturalHeight });
      } catch {
        URL.revokeObjectURL(url);
        toast.error(`${f.name}: can’t read this image (HEIC/RAW aren’t supported — convert to JPG first)`);
      }
    }
    setImages((p) => [...p, ...items]);
    setResult('');
  };

  const remove = (id: string) => setImages((p) => {
    const it = p.find((i) => i.id === id);
    if (it) { URL.revokeObjectURL(it.url); urls.current = urls.current.filter((u) => u !== it.url); }
    return p.filter((i) => i.id !== id);
  });
  const move = (from: number, to: number) => setImages((p) => {
    if (to < 0 || to >= p.length) return p;
    const n = p.slice(); const [m] = n.splice(from, 1); n.splice(to, 0, m); return n;
  });

  /** Page size (points) for one image. */
  const pageFor = (img: Img): [number, number] => {
    const m = Math.max(0, parseFloat(margin) || 0) * MM;
    if (size === 'fit') {
      // 1 image pixel ≈ 1 point at 96 dpi → scale so the long side is at most ~A4-ish at 150 dpi
      const s = 72 / 150;
      return [img.w * s + 2 * m, img.h * s + 2 * m];
    }
    let [w, h] = SIZES[size];
    const landscape = orient === 'landscape' || (orient === 'auto' && img.w > img.h);
    if (landscape) [w, h] = [h, w];
    return [w, h];
  };

  const build = async () => {
    if (!images.length) return;
    setBusy(true);
    setResult('');
    try {
      const doc = await PDFDocument.create();
      const q = quality / 100;
      const cap = parseInt(maxRes, 10);
      for (const it of images) {
        const img = await loadImage(it.url);
        const [pw, ph] = pageFor(it);
        const m = Math.max(0, parseFloat(margin) || 0) * MM;
        const bw = Math.max(10, pw - 2 * m), bh = Math.max(10, ph - 2 * m);

        // source rectangle: whole image (contain) or centre crop to the box ratio (cover)
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (fit === 'cover' && size !== 'fit') {
          const boxR = bw / bh, imgR = sw / sh;
          if (imgR > boxR) { const nw = sh * boxR; sx = (sw - nw) / 2; sw = nw; } else { const nh = sw / boxR; sy = (sh - nh) / 2; sh = nh; }
        }
        // re-encode as JPEG (white background for transparency), optionally downscaled
        let ow = sw, oh = sh;
        if (cap && Math.max(ow, oh) > cap) { const r = cap / Math.max(ow, oh); ow *= r; oh *= r; }
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(ow)); c.height = Math.max(1, Math.round(oh));
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const jpg = await doc.embedJpg(await canvasToBytes(c, 'image/jpeg', q));
        c.width = c.height = 0;

        const page = doc.addPage([pw, ph]);
        let dw = bw, dh = bh;
        if (fit === 'contain' || size === 'fit') {
          const r = Math.min(bw / sw, bh / sh);
          dw = sw * r; dh = sh * r;
        }
        page.drawImage(jpg, { x: m + (bw - dw) / 2, y: m + (bh - dh) / 2, width: dw, height: dh });
      }
      const bytes = await doc.save();
      const name = images.length === 1 ? images[0].file.name.replace(/\.[^.]+$/, '') : 'images';
      downloadBlob(pdfBlob(bytes), `${name}.pdf`);
      setResult(`${images.length} page${images.length > 1 ? 's' : ''} · ${formatBytes(bytes.length)}`);
      toast.success('PDF downloaded');
    } catch (e: any) {
      toast.error(e.message || 'Could not create the PDF');
    } finally {
      setBusy(false);
    }
  };

  const iconBtn = 'p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileText} color={ACCENT} title="Images → PDF" sub="Turn photos and screenshots into one PDF. Choose page size, margins and quality — all on your device." />

      <DropZone accept="image/*" multiple onFiles={add} color={ACCENT} label={images.length ? 'Add more images' : 'Choose images (JPG, PNG, WebP…)'} />

      {images.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">Drag to reorder or use the arrows. Each image becomes one page.</p>
          <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2" aria-label="Images">
            {images.map((img, i) => (
              <li key={img.id} draggable
                onDragStart={() => setDragId(img.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (dragId) { move(images.findIndex((x) => x.id === dragId), i); setDragId(null); } }}
                onDragEnd={() => setDragId(null)}
                className={`rounded-lg border border-border bg-muted/50 overflow-hidden ${dragId === img.id ? 'opacity-40' : ''}`}>
                <div className="relative aspect-square cursor-grab">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.file.name} draggable={false} className="absolute inset-0 w-full h-full object-contain p-1" />
                  <span className="absolute top-1 left-1 text-[10px] bg-black/60 text-white rounded px-1">{i + 1}</span>
                </div>
                <div className="flex justify-between border-t border-border bg-card">
                  <button className={iconBtn} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move image ${i + 1} earlier`}><ArrowUp className="h-3.5 w-3.5 -rotate-90" /></button>
                  <button className={iconBtn} disabled={i === images.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move image ${i + 1} later`}><ArrowDown className="h-3.5 w-3.5 -rotate-90" /></button>
                  <button className={`${iconBtn} hover:!text-red-600`} onClick={() => remove(img.id)} aria-label={`Remove image ${i + 1}`}><X className="h-3.5 w-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Page size</p>
              <Chips value={size} onChange={setSize} color={ACCENT} options={[{ v: 'a4', label: 'A4' }, { v: 'letter', label: 'Letter' }, { v: 'fit', label: 'Fit image' }]} />
            </div>
            {size !== 'fit' && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Orientation</p>
                <Chips value={orient} onChange={setOrient} color={ACCENT} options={[{ v: 'auto', label: 'Auto' }, { v: 'portrait', label: 'Portrait' }, { v: 'landscape', label: 'Landscape' }]} />
              </div>
            )}
            {size !== 'fit' && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Image fit</p>
                <Chips value={fit} onChange={setFit} color={ACCENT} options={[{ v: 'contain', label: 'Whole image' }, { v: 'cover', label: 'Fill page (crop)' }]} />
              </div>
            )}
            <label className="space-y-1.5 text-xs text-muted-foreground block">
              <span>Margin (mm)</span>
              <input type="number" min={0} max={50} inputMode="decimal" className={inputCls} value={margin} onChange={(e) => setMargin(e.target.value)} />
            </label>
            <label className="space-y-1.5 text-xs text-muted-foreground block">
              <span>JPEG quality: {quality}% {quality < 60 ? '(small file)' : quality > 88 ? '(best quality)' : ''}</span>
              <input type="range" min={40} max={95} step={5} value={quality} onChange={(e) => setQuality(+e.target.value)} className="w-full accent-yellow-500" />
            </label>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Max image size</p>
              <Chips value={maxRes} onChange={setMaxRes} color={ACCENT} options={[{ v: '0', label: 'Original' }, { v: '2400', label: '2400 px' }, { v: '1600', label: '1600 px (smallest)' }]} />
            </div>
          </div>

          <ActionButton onClick={build} busy={busy} busyText="Creating PDF…" color={ACCENT}>
            <Download className="h-4 w-4" />Create PDF ({images.length} page{images.length > 1 ? 's' : ''})
          </ActionButton>
          {result && <p className="text-sm text-muted-foreground text-center">Done: {result}</p>}
        </>
      )}
    </div>
  );
}
