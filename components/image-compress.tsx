'use client';

import { useState } from 'react';
import { Minimize2, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = 'rgb(14,165,233)';
type Item = { file: File; out?: Blob; w?: number; h?: number };

async function compress(file: File, quality: number, maxSide: number, type: string): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = maxSide > 0 ? Math.min(1, maxSide / Math.max(bmp.width, bmp.height)) : 1;
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, quality));
  if (!blob) throw new Error('Could not encode image');
  return { blob, w, h };
}

export function ImageCompress() {
  const [items, setItems] = useState<Item[]>([]);
  const [quality, setQuality] = useState(0.75);
  const [maxSide, setMaxSide] = useState<'0' | '2560' | '1920' | '1280'>('1920');
  const [type, setType] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const out: Item[] = [];
      for (const it of items) {
        const r = await compress(it.file, quality, +maxSide, type);
        out.push({ ...it, out: r.blob, w: r.w, h: r.h });
      }
      setItems(out);
      const before = out.reduce((a, b) => a + b.file.size, 0), after = out.reduce((a, b) => a + (b.out?.size || 0), 0);
      toast.success(`Saved ${Math.max(0, Math.round((1 - after / before) * 100))}%`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const ext = type === 'image/webp' ? 'webp' : 'jpg';
  const nameOf = (f: File) => `${f.name.replace(/\.[^.]+$/, '')}_small.${ext}`;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Minimize2} color={ACCENT} title="Image Compressor" sub="Shrink photos for WhatsApp, web or email. Everything stays in your browser." />
      <DropZone accept="image/*" multiple label="Add images (you can pick many)" color={ACCENT} onFiles={(f) => setItems(f.filter((x) => x.type.startsWith('image/')).map((file) => ({ file })))} />

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Quality: {Math.round(quality * 100)}%</p>
            <input type="range" min={0.3} max={0.95} step={0.05} value={quality} onChange={(e) => setQuality(+e.target.value)} className="w-full" />
          </div>
          <div className="flex flex-wrap gap-4">
            <Chips value={maxSide} onChange={setMaxSide} color={ACCENT} options={[{ v: '0', label: 'Keep size' }, { v: '2560', label: 'Max 2560px' }, { v: '1920', label: 'Max 1920px' }, { v: '1280', label: 'Max 1280px' }]} />
            <Chips value={type} onChange={setType} color={ACCENT} options={[{ v: 'image/jpeg', label: 'JPG' }, { v: 'image/webp', label: 'WebP' }]} />
          </div>
          <ActionButton onClick={run} busy={busy} color={ACCENT}><Minimize2 className="h-4 w-4" />Compress {items.length} image{items.length > 1 ? 's' : ''}</ActionButton>

          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg bg-muted/50 border border-border px-3 py-2 text-sm">
                <span className="flex-1 truncate text-foreground/80">{it.file.name}</span>
                <span className="text-muted-foreground text-xs">{formatBytes(it.file.size)}</span>
                {it.out && <>
                  <span className="text-xs" style={{ color: ACCENT }}>→ {formatBytes(it.out.size)}</span>
                  <button onClick={() => downloadBlob(it.out!, nameOf(it.file))} className="text-foreground/80 hover:text-foreground"><Download className="h-4 w-4" /></button>
                </>}
              </div>
            ))}
          </div>
          {items.some((i) => i.out) && items.length > 1 && (
            <button onClick={() => items.forEach((it, i) => it.out && setTimeout(() => downloadBlob(it.out!, nameOf(it.file)), i * 300))} className="text-xs underline text-muted-foreground">Download all</button>
          )}
        </div>
      )}
    </div>
  );
}
