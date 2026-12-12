'use client';

import { useEffect, useState } from 'react';
import { Palette, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone } from './tool-ui';

const ACCENT = 'rgb(234,179,8)';

type Swatch = { r: number; g: number; b: number; share: number };

/** Small seeded RNG so the same image always gives the same palette. */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** k-means (k-means++ start) on the opaque pixels of a downscaled copy. */
function kmeans(px: Float32Array, n: number, k: number): Swatch[] {
  if (!n) return [];
  k = Math.min(k, n);
  const rand = rng(n * 31 + k);
  const cent = new Float32Array(k * 3);
  const dist = new Float32Array(n).fill(Infinity);
  let pick = Math.floor(rand() * n);
  for (let c = 0; c < k; c++) {
    cent[c * 3] = px[pick * 3]; cent[c * 3 + 1] = px[pick * 3 + 1]; cent[c * 3 + 2] = px[pick * 3 + 2];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const dr = px[i * 3] - cent[c * 3], dg = px[i * 3 + 1] - cent[c * 3 + 1], db = px[i * 3 + 2] - cent[c * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < dist[i]) dist[i] = d;
      sum += dist[i];
    }
    if (!sum) { k = c + 1; break; } // fewer distinct colours than asked
    let target = rand() * sum;
    for (let i = 0; i < n; i++) { target -= dist[i]; if (target <= 0) { pick = i; break; } }
  }

  const assign = new Int32Array(n);
  const counts = new Int32Array(k);
  for (let iter = 0; iter < 24; iter++) {
    let moved = 0;
    const sums = new Float64Array(k * 3);
    counts.fill(0);
    for (let i = 0; i < n; i++) {
      let best = 0, bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = px[i * 3] - cent[c * 3], dg = px[i * 3 + 1] - cent[c * 3 + 1], db = px[i * 3 + 2] - cent[c * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) { bestD = d; best = c; }
      }
      if (assign[i] !== best) { assign[i] = best; moved++; }
      counts[best]++;
      sums[best * 3] += px[i * 3]; sums[best * 3 + 1] += px[i * 3 + 1]; sums[best * 3 + 2] += px[i * 3 + 2];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c]) { cent[c * 3] = sums[c * 3] / counts[c]; cent[c * 3 + 1] = sums[c * 3 + 1] / counts[c]; cent[c * 3 + 2] = sums[c * 3 + 2] / counts[c]; }
    }
    if (iter > 0 && moved < n * 0.001) break;
  }

  const out: Swatch[] = [];
  for (let c = 0; c < k; c++) {
    if (counts[c]) out.push({ r: Math.round(cent[c * 3]), g: Math.round(cent[c * 3 + 1]), b: Math.round(cent[c * 3 + 2]), share: counts[c] / n });
  }
  return out.sort((x, y) => y.share - x.share);
}

const hex = (s: Swatch) => '#' + [s.r, s.g, s.b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
function hsl({ r, g, b }: Swatch) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}
const textOn = ({ r, g, b }: Swatch) => (r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#111827' : '#ffffff');

export function PaletteExtractor() {
  const [url, setUrl] = useState('');
  const [px, setPx] = useState<{ data: Float32Array; n: number } | null>(null);
  const [count, setCount] = useState(6);
  const [palette, setPalette] = useState<Swatch[]>([]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pick = async (f: File) => {
    try {
      const bmp = await createImageBitmap(f);
      const s = Math.min(1, 120 / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      const d = ctx.getImageData(0, 0, w, h).data;
      c.width = c.height = 0;
      const data = new Float32Array(w * h * 3);
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue; // skip transparent pixels
        data[n * 3] = d[i]; data[n * 3 + 1] = d[i + 1]; data[n * 3 + 2] = d[i + 2];
        n++;
      }
      if (!n) { toast.error('The image is fully transparent'); return; }
      setPx({ data, n });
      setUrl(URL.createObjectURL(f));
    } catch { toast.error('Could not read that image'); }
  };

  useEffect(() => { setPalette(px ? kmeans(px.data, px.n, count) : []); }, [px, count]);

  const copy = (text: string, msg = `Copied ${text}`) => { navigator.clipboard.writeText(text).then(() => toast.success(msg), () => toast.error('Copy failed')); };
  const css = palette.map((s, i) => `  --color-${i + 1}: ${hex(s)};`).join('\n');

  return (
    <div className="space-y-5">
      <ToolHeader icon={Palette} color={ACCENT} title="Colour Palette from Image" sub="Pull the main colours out of a photo or logo. Tap a colour to copy its HEX code." />
      <DropZone accept="image/*" label="Choose an image" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="Source" className="max-h-56 mx-auto rounded" /> : undefined}
      </DropZone>

      {palette.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="pe-count" className="text-xs text-muted-foreground">Number of colours: {count}</label>
            <input id="pe-count" type="range" min={5} max={10} value={count} onChange={(e) => setCount(+e.target.value)} className="w-full" />
          </div>

          <div className="flex h-10 w-full overflow-hidden rounded-lg border border-border" aria-hidden>
            {palette.map((s, i) => <div key={i} style={{ backgroundColor: hex(s), width: `${s.share * 100}%` }} />)}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {palette.map((s, i) => {
              const h = hex(s);
              return (
                <button
                  key={i} onClick={() => copy(h)} aria-label={`Copy ${h}`}
                  className="text-left rounded-lg overflow-hidden border border-border bg-muted/50 hover:border-primary/40 transition-colors"
                >
                  <div className="h-16 flex items-end justify-between px-2 py-1" style={{ backgroundColor: h, color: textOn(s) }}>
                    <span className="text-sm font-semibold font-mono">{h}</span>
                    <Copy className="h-3.5 w-3.5 opacity-70" />
                  </div>
                  <div className="px-2 py-1.5 text-[11px] text-muted-foreground font-mono leading-relaxed">
                    <div>rgb({s.r}, {s.g}, {s.b})</div>
                    <div>{hsl(s)}</div>
                    <div className="text-muted-foreground font-sans">{(s.share * 100).toFixed(1)}% of image</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => copy(palette.map(hex).join(', '), 'All HEX codes copied')} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground/80 bg-muted hover:bg-muted"><Copy className="h-3.5 w-3.5" />Copy all HEX</button>
            <button onClick={() => copy(`:root {\n${css}\n}`, 'CSS variables copied')} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground/80 bg-muted hover:bg-muted"><Copy className="h-3.5 w-3.5" />Copy as CSS</button>
          </div>
        </div>
      )}
    </div>
  );
}
