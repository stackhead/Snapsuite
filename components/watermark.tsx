'use client';

import { useEffect, useRef, useState } from 'react';
import { Stamp, Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = 'rgb(56,189,248)';

type Pos = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br' | 'tile';
type Item = { file: File; out?: Blob };
type Opts = {
  mode: 'text' | 'logo'; text: string; color: string; font: string; pos: Pos;
  opacity: number; size: number; shadow: boolean; logo: ImageBitmap | null;
};

const GRID: { v: Pos; label: string }[] = [
  { v: 'tl', label: 'Top left' }, { v: 'tc', label: 'Top centre' }, { v: 'tr', label: 'Top right' },
  { v: 'ml', label: 'Middle left' }, { v: 'mc', label: 'Centre' }, { v: 'mr', label: 'Middle right' },
  { v: 'bl', label: 'Bottom left' }, { v: 'bc', label: 'Bottom centre' }, { v: 'br', label: 'Bottom right' },
];

/** Draws the watermark on a canvas that already contains the photo. Sizes are relative to the image width. */
function drawMark(ctx: CanvasRenderingContext2D, W: number, H: number, o: Opts) {
  const markW = (o.size / 100) * W;
  let markH = 0, fontPx = 0;
  if (o.mode === 'text') {
    if (!o.text.trim()) return;
    ctx.font = `bold 100px ${o.font}`;
    const tw = ctx.measureText(o.text).width || 1;
    fontPx = (100 * markW) / tw;
    markH = fontPx * 1.2;
  } else {
    if (!o.logo) return;
    markH = markW * (o.logo.height / o.logo.width);
  }

  const one = (x: number, y: number) => {
    if (o.mode === 'text') {
      ctx.font = `bold ${fontPx}px ${o.font}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = o.color;
      ctx.fillText(o.text, x, y + markH / 2);
    } else if (o.logo) {
      ctx.drawImage(o.logo, x, y, markW, markH);
    }
  };

  ctx.save();
  ctx.globalAlpha = o.opacity;
  ctx.imageSmoothingQuality = 'high';
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.max(2, markH * 0.08);
    ctx.shadowOffsetY = Math.max(1, markH * 0.03);
  }
  if (o.pos === 'tile') {
    ctx.translate(W / 2, H / 2);
    ctx.rotate((-30 * Math.PI) / 180);
    const diag = Math.sqrt(W * W + H * H);
    const sx = markW * 1.6, sy = markH * (o.mode === 'text' ? 3 : 1.8);
    let row = 0;
    for (let y = -diag / 2; y < diag / 2; y += sy, row++) {
      const off = row % 2 ? sx / 2 : 0;
      for (let x = -diag / 2 - off; x < diag / 2; x += sx) one(x, y);
    }
  } else {
    const m = 0.03 * Math.min(W, H);
    const col = o.pos[1], r = o.pos[0];
    const x = col === 'l' ? m : col === 'c' ? (W - markW) / 2 : W - m - markW;
    const y = r === 't' ? m : r === 'm' ? (H - markH) / 2 : H - m - markH;
    one(x, y);
  }
  ctx.restore();
}

function outType(f: File) {
  return f.type === 'image/jpeg' || f.type === 'image/webp' ? f.type : 'image/png';
}
const extOf = (t: string) => (t === 'image/jpeg' ? 'jpg' : t === 'image/webp' ? 'webp' : 'png');

export function Watermark() {
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [mode, setMode] = useState<'text' | 'logo'>('text');
  const [text, setText] = useState('© My Brand');
  const [color, setColor] = useState('#ffffff');
  const [font, setFont] = useState('system-ui, sans-serif');
  const [pos, setPos] = useState<Pos>('br');
  const [opacity, setOpacity] = useState(0.6);
  const [size, setSize] = useState(25);
  const [shadow, setShadow] = useState(true);
  const [logo, setLogo] = useState<ImageBitmap | null>(null);
  const [preview, setPreview] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const opts: Opts = { mode, text, color, font, pos, opacity, size, shadow, logo };

  useEffect(() => () => { logo?.close(); }, [logo]);
  useEffect(() => () => { preview?.close(); }, [preview]);

  // Small bitmap of the selected photo for the live preview
  const selFile = items[sel]?.file;
  useEffect(() => {
    if (!selFile) { setPreview(null); return; }
    let cancelled = false;
    createImageBitmap(selFile)
      .then(async (full) => {
        const s = Math.min(1, 900 / Math.max(full.width, full.height));
        const small = await createImageBitmap(full, { resizeWidth: Math.max(1, Math.round(full.width * s)), resizeHeight: Math.max(1, Math.round(full.height * s)), resizeQuality: 'high' });
        full.close();
        if (cancelled) small.close(); else setPreview(small);
      })
      .catch(() => { if (!cancelled) toast.error(`Could not read ${selFile.name}`); });
    return () => { cancelled = true; };
  }, [selFile]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !preview) return;
    c.width = preview.width; c.height = preview.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(preview, 0, 0);
    drawMark(ctx, c.width, c.height, opts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, mode, text, color, font, pos, opacity, size, shadow, logo]);

  // Changing a setting makes earlier results stale
  useEffect(() => {
    setItems((old) => (old.some((i) => i.out) ? old.map((i) => ({ file: i.file })) : old));
  }, [mode, text, color, font, pos, opacity, size, shadow, logo]);

  const addFiles = (f: File[]) => {
    const imgs = f.filter((x) => x.type.startsWith('image/'));
    if (!imgs.length) { toast.error('Please choose images'); return; }
    setItems((old) => old.concat(imgs.map((file) => ({ file }))));
  };

  const pickLogo = async (f: File) => {
    try { setLogo(await createImageBitmap(f)); setMode('logo'); } catch { toast.error('Could not read that logo'); }
  };

  const run = async () => {
    if (mode === 'logo' && !logo) { toast.error('Choose a logo image first'); return; }
    if (mode === 'text' && !text.trim()) { toast.error('Type some watermark text'); return; }
    setBusy(true);
    try {
      const out: Item[] = [];
      for (const it of items) {
        const bmp = await createImageBitmap(it.file);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        const ctx = c.getContext('2d')!;
        const type = outType(it.file);
        if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        drawMark(ctx, c.width, c.height, opts);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.92));
        c.width = c.height = 0;
        if (!blob) throw new Error(`Could not encode ${it.file.name}`);
        out.push({ file: it.file, out: blob });
      }
      setItems(out);
      toast.success(`Watermarked ${out.length} image${out.length > 1 ? 's' : ''}`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const nameOf = (it: Item) => `${it.file.name.replace(/\.[^.]+$/, '')}_wm.${extOf(it.out?.type || outType(it.file))}`;
  const remove = (i: number) => { setItems((old) => old.filter((_, j) => j !== i)); setSel(0); };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Stamp} color={ACCENT} title="Watermark" sub="Stamp your name or logo on one or many photos. Nothing leaves your browser." />
      <DropZone accept="image/*" multiple label="Add photos (you can pick many)" color={ACCENT} onFiles={addFiles} />

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex justify-center rounded-lg bg-muted border border-border p-2">
            <canvas ref={canvasRef} className="max-w-full max-h-[420px] w-auto h-auto rounded" aria-label="Watermark preview" />
          </div>

          <Chips value={mode} onChange={setMode} color={ACCENT} options={[{ v: 'text', label: 'Text' }, { v: 'logo', label: 'Logo image' }]} />

          {mode === 'text' ? (
            <div className="grid sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
              <label className="space-y-1 block">
                <span className="text-xs text-muted-foreground">Watermark text</span>
                <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="© Your name" />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs text-muted-foreground">Font</span>
                <select className={inputCls} value={font} onChange={(e) => setFont(e.target.value)}>
                  <option value="system-ui, sans-serif">Sans</option>
                  <option value="Georgia, serif">Serif</option>
                  <option value="ui-monospace, monospace">Mono</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground pb-2">
                Colour
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 rounded bg-transparent border border-border" />
              </label>
            </div>
          ) : (
            <DropZone accept="image/*" label={logo ? 'Logo loaded. Click to change it' : 'Choose a logo (transparent PNG works best)'} color={ACCENT} onFiles={(f) => pickLogo(f[0])} />
          )}

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Position</p>
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid grid-cols-3 gap-1 w-28" role="group" aria-label="Watermark position">
                {GRID.map((g) => (
                  <button
                    key={g.v} onClick={() => setPos(g.v)} aria-label={g.label} aria-pressed={pos === g.v} title={g.label}
                    className="h-8 rounded border border-border flex items-center justify-center"
                    style={{ backgroundColor: pos === g.v ? ACCENT : 'hsl(var(--muted) / 0.5)' }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-white/70" />
                  </button>
                ))}
              </div>
              <button
                onClick={() => setPos('tile')} aria-pressed={pos === 'tile'}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                style={pos === 'tile' ? { backgroundColor: ACCENT, borderColor: ACCENT, color: '#fff' } : { backgroundColor: 'hsl(var(--muted) / 0.5)', borderColor: 'hsl(var(--border))', color: '#9CA3AF' }}
              >
                Tiled (repeat diagonally)
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="wm-op" className="text-xs text-muted-foreground">Opacity: {Math.round(opacity * 100)}%</label>
              <input id="wm-op" type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} className="w-full" />
            </div>
            <div className="space-y-1">
              <label htmlFor="wm-size" className="text-xs text-muted-foreground">Size: {size}% of image width</label>
              <input id="wm-size" type="range" min={5} max={80} step={1} value={size} onChange={(e) => setSize(+e.target.value)} className="w-full" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground/80">
            <input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} />
            Soft shadow (easier to read on bright photos)
          </label>

          <ActionButton onClick={run} busy={busy} busyText="Stamping…" color={ACCENT}><Stamp className="h-4 w-4" />Watermark {items.length} image{items.length > 1 ? 's' : ''}</ActionButton>

          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={i} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${i === sel ? 'bg-muted border-input' : 'bg-muted/50 border-border'}`}>
                <button onClick={() => setSel(i)} className="flex-1 truncate text-left text-foreground/80 hover:text-foreground" aria-label={`Preview ${it.file.name}`}>{it.file.name}</button>
                <span className="text-muted-foreground text-xs">{formatBytes(it.file.size)}</span>
                {it.out && (
                  <button onClick={() => downloadBlob(it.out!, nameOf(it))} className="text-foreground/80 hover:text-foreground" aria-label={`Download ${it.file.name}`}><Download className="h-4 w-4" /></button>
                )}
                <button onClick={() => remove(i)} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${it.file.name}`}><X className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          {items.filter((i) => i.out).length > 1 && (
            <button onClick={() => items.forEach((it, i) => it.out && setTimeout(() => downloadBlob(it.out!, nameOf(it)), i * 350))} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted">
              <Download className="h-4 w-4" />Download all
            </button>
          )}
        </div>
      )}
    </div>
  );
}
