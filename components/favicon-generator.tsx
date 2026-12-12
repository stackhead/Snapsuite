'use client';

import { useEffect, useState } from 'react';
import { AppWindow, Download, Copy, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = 'rgb(99,102,241)';

const SIZES = [
  { size: 16, name: 'favicon-16x16.png' },
  { size: 32, name: 'favicon-32x32.png' },
  { size: 48, name: 'favicon-48x48.png' },
  { size: 180, name: 'apple-touch-icon.png' },
  { size: 192, name: 'android-chrome-192x192.png' },
  { size: 512, name: 'android-chrome-512x512.png' },
];
const ICO_SIZES = [16, 32, 48];

type Out = { size: number; name: string; blob: Blob; url: string };

/** Square 512px master: the image fitted or cropped, with optional background and rounded corners. */
function master(img: ImageBitmap, fit: 'contain' | 'cover', pad: number, bg: string | null, radius: number) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  if (radius > 0) {
    const r = (radius / 100) * S;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.arcTo(S, 0, S, S, r); ctx.arcTo(S, S, 0, S, r); ctx.arcTo(0, S, 0, 0, r); ctx.arcTo(0, 0, S, 0, r);
    ctx.closePath();
    ctx.clip();
  }
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S); }
  const inner = S * (1 - (2 * pad) / 100);
  const s = fit === 'contain' ? Math.min(inner / img.width, inner / img.height) : Math.max(inner / img.width, inner / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.save();
  if (fit === 'cover') { ctx.beginPath(); ctx.rect((S - inner) / 2, (S - inner) / 2, inner, inner); ctx.clip(); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  ctx.restore();
  return c;
}

/** Halve repeatedly for crisp tiny icons, then draw at the exact size. */
function resize(src: HTMLCanvasElement, size: number) {
  let cur = src;
  while (cur.width / 2 >= size * 2) {
    const n = document.createElement('canvas');
    n.width = n.height = Math.round(cur.width / 2);
    const nctx = n.getContext('2d')!;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, size, size);
  return out;
}

/** Builds a .ico file whose entries are PNG images (supported by all modern browsers and Windows Vista+). */
async function buildIco(pngs: { size: number; blob: Blob }[]) {
  const datas = await Promise.all(pngs.map(async (p) => new Uint8Array(await p.blob.arrayBuffer())));
  const headerSize = 6 + 16 * pngs.length;
  const total = headerSize + datas.reduce((a, d) => a + d.length, 0);
  const buf = new ArrayBuffer(total);
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  v.setUint16(0, 0, true); // reserved
  v.setUint16(2, 1, true); // type 1 = icon
  v.setUint16(4, pngs.length, true);
  let offset = headerSize;
  pngs.forEach((p, i) => {
    const e = 6 + i * 16;
    v.setUint8(e, p.size >= 256 ? 0 : p.size); // width (0 = 256)
    v.setUint8(e + 1, p.size >= 256 ? 0 : p.size); // height
    v.setUint8(e + 2, 0); // palette colours
    v.setUint8(e + 3, 0); // reserved
    v.setUint16(e + 4, 1, true); // colour planes
    v.setUint16(e + 6, 32, true); // bits per pixel
    v.setUint32(e + 8, datas[i].length, true);
    v.setUint32(e + 12, offset, true);
    bytes.set(datas[i], offset);
    offset += datas[i].length;
  });
  return new Blob([buf], { type: 'image/x-icon' });
}

/** SVGs can't go straight into createImageBitmap everywhere, so rasterise via an <img> at 1024px. */
async function svgToBitmap(f: File) {
  const url = URL.createObjectURL(f);
  try {
    const el = new Image();
    el.src = url;
    await el.decode();
    const w = el.naturalWidth || 512, h = el.naturalHeight || 512;
    const s = 1024 / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
    const bmp = await createImageBitmap(c);
    c.width = c.height = 0;
    return bmp;
  } finally { URL.revokeObjectURL(url); }
}

const toPng = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode PNG'))), 'image/png'));

export function FaviconGenerator() {
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [fit, setFit] = useState<'contain' | 'cover'>('contain');
  const [pad, setPad] = useState(0);
  const [bgMode, setBgMode] = useState<'none' | 'color'>('none');
  const [bg, setBg] = useState('#ffffff');
  const [radius, setRadius] = useState(0);
  const [appName, setAppName] = useState('My Site');
  const [outs, setOuts] = useState<Out[]>([]);
  const [ico, setIco] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { img?.close(); }, [img]);
  useEffect(() => () => { outs.forEach((o) => URL.revokeObjectURL(o.url)); }, [outs]);
  useEffect(() => { setOuts((o) => (o.length ? [] : o)); setIco(null); }, [img, fit, pad, bgMode, bg, radius]);

  const pick = async (f: File) => {
    try {
      if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) setImg(await svgToBitmap(f));
      else setImg(await createImageBitmap(f));
    } catch { toast.error('Could not read that image'); }
  };

  const generate = async () => {
    if (!img) return;
    setBusy(true);
    try {
      const m = master(img, fit, pad, bgMode === 'color' ? bg : null, radius);
      const out: Out[] = [];
      for (const s of SIZES) {
        const c = resize(m, s.size);
        const blob = await toPng(c);
        out.push({ ...s, blob, url: URL.createObjectURL(blob) });
      }
      setIco(await buildIco(out.filter((o) => ICO_SIZES.indexOf(o.size) >= 0)));
      setOuts(out);
      toast.success('Favicons ready');
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const manifest = JSON.stringify({
    name: appName, short_name: appName,
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    theme_color: bgMode === 'color' ? bg : '#ffffff', background_color: bgMode === 'color' ? bg : '#ffffff', display: 'standalone',
  }, null, 2);

  const tags = [
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ].join('\n');

  const downloadAll = () => {
    const list: [Blob, string][] = outs.map((o) => [o.blob, o.name]);
    if (ico) list.unshift([ico, 'favicon.ico']);
    list.push([new Blob([manifest], { type: 'application/manifest+json' }), 'site.webmanifest']);
    list.forEach(([b, n], i) => setTimeout(() => downloadBlob(b, n), i * 300));
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={AppWindow} color={ACCENT} title="Favicon Generator" sub="Turn a logo into favicon.ico, Apple touch icon and Android icons, plus the HTML to paste." />
      <DropZone accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" label="Choose a logo (square PNG works best)" color={ACCENT} onFiles={(f) => pick(f[0])} />

      {img && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4">
            <Chips value={fit} onChange={setFit} color={ACCENT} options={[{ v: 'contain', label: 'Fit whole logo' }, { v: 'cover', label: 'Crop to square' }]} />
            <Chips value={bgMode} onChange={setBgMode} color={ACCENT} options={[{ v: 'none', label: 'Transparent' }, { v: 'color', label: 'Background colour' }]} />
            {bgMode === 'color' && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Colour
                <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-12 rounded bg-transparent border border-border" />
              </label>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="fv-pad" className="text-xs text-muted-foreground">Padding: {pad}%</label>
              <input id="fv-pad" type="range" min={0} max={25} value={pad} onChange={(e) => setPad(+e.target.value)} className="w-full" />
            </div>
            <div className="space-y-1">
              <label htmlFor="fv-rad" className="text-xs text-muted-foreground">Rounded corners: {radius}%</label>
              <input id="fv-rad" type="range" min={0} max={50} value={radius} onChange={(e) => setRadius(+e.target.value)} className="w-full" />
            </div>
          </div>
          <ActionButton onClick={generate} busy={busy} color={ACCENT}><Sparkles className="h-4 w-4" />Generate favicons</ActionButton>

          {outs.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-4 rounded-lg p-3 border border-border" style={{ backgroundImage: 'repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%)', backgroundSize: '16px 16px' }}>
                {outs.map((o) => (
                  <button key={o.name} onClick={() => downloadBlob(o.blob, o.name)} className="flex flex-col items-center gap-1 text-[10px] text-foreground/80 hover:text-foreground" aria-label={`Download ${o.name}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={o.url} alt="" style={{ width: Math.min(o.size, 96), height: Math.min(o.size, 96), imageRendering: o.size < 64 ? 'pixelated' : 'auto' }} />
                    {o.size}px
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                {ico && (
                  <div className="flex items-center gap-3 rounded-lg bg-muted/50 border border-border px-3 py-2 text-sm">
                    <span className="flex-1 text-foreground/80">favicon.ico <span className="text-muted-foreground text-xs">(16, 32, 48)</span></span>
                    <span className="text-xs text-muted-foreground">{formatBytes(ico.size)}</span>
                    <button onClick={() => downloadBlob(ico, 'favicon.ico')} className="text-foreground/80 hover:text-foreground" aria-label="Download favicon.ico"><Download className="h-4 w-4" /></button>
                  </div>
                )}
                {outs.map((o) => (
                  <div key={o.name} className="flex items-center gap-3 rounded-lg bg-muted/50 border border-border px-3 py-2 text-sm">
                    <span className="flex-1 truncate text-foreground/80">{o.name}</span>
                    <span className="text-xs text-muted-foreground">{formatBytes(o.blob.size)}</span>
                    <button onClick={() => downloadBlob(o.blob, o.name)} className="text-foreground/80 hover:text-foreground" aria-label={`Download ${o.name}`}><Download className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
              <button onClick={downloadAll} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
                <Download className="h-4 w-4" />Download all files
              </button>

              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">Site name (for site.webmanifest)</span>
                  <input className={inputCls} value={appName} onChange={(e) => setAppName(e.target.value)} />
                </label>
                <p className="text-xs text-muted-foreground">Put the files in your site root, then paste this in your &lt;head&gt;:</p>
                <pre className="rounded-lg bg-black/40 border border-border p-3 text-xs text-foreground/80 overflow-x-auto"><code>{tags}</code></pre>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => { navigator.clipboard.writeText(tags); toast.success('Tags copied'); }} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground/80 bg-muted hover:bg-muted"><Copy className="h-3.5 w-3.5" />Copy tags</button>
                  <button onClick={() => downloadBlob(new Blob([manifest], { type: 'application/manifest+json' }), 'site.webmanifest')} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground/80 bg-muted hover:bg-muted"><Download className="h-3.5 w-3.5" />site.webmanifest</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
