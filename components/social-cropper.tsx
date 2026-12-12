'use client';

import { useEffect, useRef, useState } from 'react';
import { Crop, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(249,115,22)';

const PRESETS = {
  'ig-post': { label: 'IG post 1:1', w: 1080, h: 1080 },
  'ig-portrait': { label: 'IG portrait 4:5', w: 1080, h: 1350 },
  story: { label: 'Story / Reel 9:16', w: 1080, h: 1920 },
  youtube: { label: 'YouTube thumb 16:9', w: 1280, h: 720 },
  linkedin: { label: 'LinkedIn 1.91:1', w: 1200, h: 627 },
  'x-header': { label: 'X header 3:1', w: 1500, h: 500 },
} as const;
type PresetKey = keyof typeof PRESETS;

export function SocialCropper() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [preset, setPreset] = useState<PresetKey>('ig-post');
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ x: 0, y: 0 });
  const [fmt, setFmt] = useState<'jpg' | 'png'>('jpg');
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; id: number } | null>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pick = (f: File) => {
    if (!f.type.startsWith('image/')) { toast.error('Please choose an image'); return; }
    setFile(f); setNat(null); setZoom(1);
    setUrl(URL.createObjectURL(f));
  };

  const P = PRESETS[preset];
  const ratio = P.w / P.h;

  // Crop box size in image pixels
  let bw = 0, bh = 0;
  if (nat) {
    if (nat.w / nat.h > ratio) { bh = nat.h; bw = nat.h * ratio; } else { bw = nat.w; bh = nat.w / ratio; }
    bw /= zoom; bh /= zoom;
  }
  const clamp = (c: { x: number; y: number }) => nat ? ({
    x: Math.min(nat.w - bw / 2, Math.max(bw / 2, c.x)),
    y: Math.min(nat.h - bh / 2, Math.max(bh / 2, c.y)),
  }) : c;
  const cc = clamp(center);

  const onLoad = () => {
    const el = imgRef.current;
    if (!el) return;
    setNat({ w: el.naturalWidth, h: el.naturalHeight });
    setCenter({ x: el.naturalWidth / 2, y: el.naturalHeight / 2 });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: cc.x, cy: cc.y, id: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = imgRef.current;
    if (!d || d.id !== e.pointerId || !el || !nat) return;
    const k = nat.w / el.clientWidth;
    setCenter(clamp({ x: d.cx + (e.clientX - d.x) * k, y: d.cy + (e.clientY - d.y) * k }));
  };
  const endDrag = () => { drag.current = null; };

  const onKey = (e: React.KeyboardEvent) => {
    if (!nat) return;
    const step = (e.shiftKey ? 0.1 : 0.02) * Math.max(nat.w, nat.h);
    const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    setCenter(clamp({ x: cc.x + v[0], y: cc.y + v[1] }));
  };

  const save = async () => {
    const el = imgRef.current;
    if (!el || !nat || !file) return;
    setBusy(true);
    try {
      const c = document.createElement('canvas');
      c.width = P.w; c.height = P.h;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, P.w, P.h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(el, cc.x - bw / 2, cc.y - bh / 2, bw, bh, 0, 0, P.w, P.h);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92));
      c.width = c.height = 0;
      if (!blob) throw new Error('Could not encode image');
      downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, '')}_${preset}_${P.w}x${P.h}.${fmt}`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const lowRes = nat && bw < P.w;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Crop} color={ACCENT} title="Social Media Cropper" sub="Crop to the exact size each platform wants. Drag the box to move it, zoom to tighten." />
      <DropZone accept="image/*" label="Choose an image" color={ACCENT} onFiles={(f) => pick(f[0])} />

      {url && (
        <div className="space-y-4">
          <Chips value={preset} onChange={setPreset} color={ACCENT} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ v: k, label: PRESETS[k].label }))} />

          <div
            className="relative overflow-hidden rounded-lg border border-border select-none touch-none mx-auto max-w-full w-fit"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={imgRef} src={url} alt="Image being cropped" onLoad={onLoad} draggable={false} className="block max-w-full max-h-[460px] w-auto h-auto" />
            {nat && (
              <div
                tabIndex={0}
                role="slider"
                aria-label="Crop area. Use arrow keys to move it."
                aria-valuetext={`Crop at ${Math.round(cc.x - bw / 2)}, ${Math.round(cc.y - bh / 2)}`}
                onKeyDown={onKey}
                className="absolute cursor-move border-2 border-white focus:outline-none focus:ring-2 focus:ring-orange-400"
                style={{
                  left: pct(cc.x - bw / 2, nat.w), top: pct(cc.y - bh / 2, nat.h), width: pct(bw, nat.w), height: pct(bh, nat.h),
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
                }}
              >
                <div className="absolute inset-0 pointer-events-none" style={{
                  backgroundImage: 'linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)',
                  backgroundSize: '33.333% 33.333%', backgroundPosition: '-1px -1px',
                }} />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="sc-zoom" className="text-xs text-muted-foreground">Zoom: {zoom.toFixed(1)}×</label>
            <input id="sc-zoom" type="range" min={1} max={5} step={0.1} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Chips value={fmt} onChange={setFmt} color={ACCENT} options={[{ v: 'jpg', label: 'JPG' }, { v: 'png', label: 'PNG' }]} />
            <span className="text-xs text-muted-foreground">Output {P.w}×{P.h}px</span>
          </div>
          {lowRes && <p className="text-xs text-amber-600">Heads up: the crop is only {Math.round(bw)}px wide, so it will be upscaled to {P.w}px and may look soft.</p>}
          <ActionButton onClick={save} busy={busy} disabled={!nat} color={ACCENT}><Download className="h-4 w-4" />Download {P.w}×{P.h}</ActionButton>
        </div>
      )}
    </div>
  );
}
