'use client';

import { useEffect, useRef, useState } from 'react';
import { Frame, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(236,72,153)';

type Ratio = '1:1' | '4:5' | '9:16';
type Bg = 'blur' | 'color' | 'white';
type Fmt = 'png' | 'jpg';

const RATIOS: Record<Ratio, number> = { '1:1': 1, '4:5': 5 / 4, '9:16': 16 / 9 }; // height / width

/** Cheap, cross-browser blur: shrink a lot, then scale back up (twice). */
function drawBlurredCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, W: number, H: number) {
  const s = Math.max(W / img.width, H / img.height);
  const dw = img.width * s, dh = img.height * s;
  const small = document.createElement('canvas');
  const sw = Math.max(8, Math.round(W / 28)), sh = Math.max(8, Math.round(H / 28));
  small.width = sw; small.height = sh;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(img, (sw - dw / 28) / 2, (sh - dh / 28) / 2, dw / 28, dh / 28);
  const mid = document.createElement('canvas');
  mid.width = Math.max(16, Math.round(W / 8)); mid.height = Math.max(16, Math.round(H / 8));
  const mctx = mid.getContext('2d')!;
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(small, 0, 0, mid.width, mid.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mid, 0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 0, W, H);
  small.width = small.height = mid.width = mid.height = 0;
}

function render(canvas: HTMLCanvasElement, img: ImageBitmap, W: number, ratio: Ratio, bg: Bg, color: string, padPct: number) {
  const H = Math.round(W * RATIOS[ratio]);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  if (bg === 'blur') drawBlurredCover(ctx, img, W, H);
  else { ctx.fillStyle = bg === 'white' ? '#ffffff' : color; ctx.fillRect(0, 0, W, H); }
  const pad = (Math.min(W, H) * padPct) / 100;
  const s = Math.min((W - pad * 2) / img.width, (H - pad * 2) / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

export function MatteGenerator() {
  const [file, setFile] = useState<File | null>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [ratio, setRatio] = useState<Ratio>('1:1');
  const [bg, setBg] = useState<Bg>('blur');
  const [color, setColor] = useState('#111827');
  const [pad, setPad] = useState(6);
  const [width, setWidth] = useState<'1080' | '2160'>('1080');
  const [fmt, setFmt] = useState<Fmt>('jpg');
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const pick = async (f: File) => {
    try {
      const bmp = await createImageBitmap(f);
      setImg(bmp); // previous bitmap is closed by the effect cleanup below
      setFile(f);
    } catch { toast.error('Could not read that image'); }
  };

  useEffect(() => () => { img?.close(); }, [img]);

  // Live preview at a small size
  useEffect(() => {
    if (!img || !previewRef.current) return;
    render(previewRef.current, img, 540, ratio, bg, color, pad);
  }, [img, ratio, bg, color, pad]);

  const save = async () => {
    if (!img || !file) return;
    setBusy(true);
    try {
      const c = document.createElement('canvas');
      render(c, img, +width, ratio, bg, color, pad);
      const type = fmt === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92));
      c.width = c.height = 0;
      if (!blob) throw new Error('Could not encode image');
      downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, '')}_${ratio.replace(':', 'x')}.${fmt}`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Frame} color={ACCENT} title="Square Fit / Matte" sub="Post a full photo without cropping: place it on a square, 4:5 or 9:16 canvas with a blurred or solid background." />
      <DropZone accept="image/*" label="Choose an image" color={ACCENT} onFiles={(f) => pick(f[0])} />

      {img && (
        <div className="space-y-4">
          <div className="flex justify-center rounded-lg bg-muted border border-border p-3">
            <canvas ref={previewRef} className="max-w-full max-h-[420px] w-auto h-auto rounded shadow" aria-label="Preview" />
          </div>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Canvas shape</p>
            <Chips value={ratio} onChange={setRatio} color={ACCENT} options={[{ v: '1:1', label: 'Square 1:1' }, { v: '4:5', label: 'Portrait 4:5' }, { v: '9:16', label: 'Story 9:16' }]} />
          </div>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Background</p>
            <div className="flex flex-wrap items-center gap-3">
              <Chips value={bg} onChange={setBg} color={ACCENT} options={[{ v: 'blur', label: 'Blurred photo' }, { v: 'color', label: 'Solid colour' }, { v: 'white', label: 'White' }]} />
              {bg === 'color' && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Colour
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 rounded bg-transparent border border-border" />
                </label>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="matte-pad" className="text-xs text-muted-foreground">Padding: {pad}%</label>
            <input id="matte-pad" type="range" min={0} max={30} step={1} value={pad} onChange={(e) => setPad(+e.target.value)} className="w-full" />
          </div>
          <div className="flex flex-wrap gap-4">
            <Chips value={width} onChange={setWidth} color={ACCENT} options={[{ v: '1080', label: '1080 px wide' }, { v: '2160', label: '2160 px wide' }]} />
            <Chips value={fmt} onChange={setFmt} color={ACCENT} options={[{ v: 'jpg', label: 'JPG' }, { v: 'png', label: 'PNG' }]} />
          </div>
          <ActionButton onClick={save} busy={busy} color={ACCENT}><Download className="h-4 w-4" />Download {fmt.toUpperCase()}</ActionButton>
        </div>
      )}
    </div>
  );
}
