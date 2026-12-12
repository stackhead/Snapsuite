'use client';

import { useState } from 'react';
import { Blend, Copy, Download, Plus, Trash2, Shuffle } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, Chips, inputCls, downloadBlob } from './tool-ui';

const ACCENT = '#d946ef';

type Kind = 'linear' | 'radial';
type Shape = 'circle' | 'ellipse';
interface Stop { id: number; color: string; pos: number }

const POSITIONS: { v: string; label: string; x: number; y: number }[] = [
  { v: 'center', label: 'Center', x: 0.5, y: 0.5 },
  { v: 'top', label: 'Top', x: 0.5, y: 0 },
  { v: 'bottom', label: 'Bottom', x: 0.5, y: 1 },
  { v: 'left', label: 'Left', x: 0, y: 0.5 },
  { v: 'right', label: 'Right', x: 1, y: 0.5 },
  { v: 'top left', label: 'Top left', x: 0, y: 0 },
  { v: 'top right', label: 'Top right', x: 1, y: 0 },
  { v: 'bottom left', label: 'Bottom left', x: 0, y: 1 },
  { v: 'bottom right', label: 'Bottom right', x: 1, y: 1 },
];

const SIZES = [
  { label: '1920×1080', w: 1920, h: 1080 },
  { label: '1080×1080', w: 1080, h: 1080 },
  { label: '1080×1920', w: 1080, h: 1920 },
  { label: '1200×630', w: 1200, h: 630 },
  { label: '3840×2160', w: 3840, h: 2160 },
];

const PRESETS: string[][] = [
  ['#6366f1', '#ec4899'],
  ['#0ea5e9', '#22c55e'],
  ['#f97316', '#facc15'],
  ['#111827', '#4b5563'],
  ['#14b8a6', '#6366f1', '#d946ef'],
  ['#ef4444', '#f59e0b', '#84cc16', '#06b6d4'],
];

let nextId = 10;
const spread = (colors: string[]): Stop[] => colors.map((c, i) => ({ id: nextId++, color: c, pos: Math.round((i / (colors.length - 1)) * 100) }));
const randHex = () => '#' + Array.from(crypto.getRandomValues(new Uint8Array(3))).map((x) => x.toString(16).padStart(2, '0')).join('');

function HexInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  return (
    <input
      aria-label={label}
      className={`${inputCls} font-mono w-24 sm:w-28 shrink-0`}
      value={focused ? draft : value}
      onFocus={() => { setDraft(value); setFocused(true); }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setDraft(e.target.value);
        let v = e.target.value.trim().toLowerCase();
        if (!v.startsWith('#')) v = '#' + v;
        if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + v.slice(1).split('').map((c) => c + c).join('');
        if (/^#[0-9a-f]{6}$/.test(v)) onChange(v);
      }}
      spellCheck={false}
    />
  );
}

export function GradientMaker() {
  const [kind, setKind] = useState<Kind>('linear');
  const [angle, setAngle] = useState(135);
  const [shape, setShape] = useState<Shape>('circle');
  const [pos, setPos] = useState('center');
  const [stops, setStops] = useState<Stop[]>(() => spread(PRESETS[0]));
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);

  const sorted = stops.slice().sort((a, b) => a.pos - b.pos);
  const stopCss = sorted.map((s) => `${s.color} ${s.pos}%`).join(', ');
  const gradient = kind === 'linear'
    ? `linear-gradient(${angle}deg, ${stopCss})`
    : `radial-gradient(${shape} at ${pos}, ${stopCss})`;
  const css = `background: ${sorted[0]?.color};\nbackground: ${gradient};`;

  const update = (id: number, patch: Partial<Stop>) => setStops((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const addStop = () => {
    if (stops.length >= 5) return;
    // insert into the widest gap
    let best = 0, gapAt = 50;
    for (let i = 0; i < sorted.length - 1; i++) {
      const g = sorted[i + 1].pos - sorted[i].pos;
      if (g > best) { best = g; gapAt = Math.round((sorted[i].pos + sorted[i + 1].pos) / 2); }
    }
    setStops([...stops, { id: nextId++, color: randHex(), pos: gapAt }]);
  };

  const W = Math.min(8000, Math.max(16, Math.floor(w) || 16));
  const H = Math.min(8000, Math.max(16, Math.floor(h) || 16));

  const downloadPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) { toast.error('Canvas not supported'); return; }
    let g: CanvasGradient;
    let rect: [number, number, number, number] = [0, 0, W, H];
    if (kind === 'linear') {
      // Match CSS: 0deg points up, clockwise; gradient line length covers the corners.
      const a = (angle * Math.PI) / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a));
      const cx = W / 2, cy = H / 2;
      g = ctx.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
    } else {
      const p = POSITIONS.find((x) => x.v === pos) || POSITIONS[0];
      const px = p.x * W, py = p.y * H;
      const fx = Math.max(px, W - px), fy = Math.max(py, H - py); // distance to the farthest sides
      if (shape === 'circle') {
        g = ctx.createRadialGradient(px, py, 0, px, py, Math.hypot(fx, fy));
      } else {
        // CSS ellipse farthest-corner: keeps the side ratio and passes through the corner (radii = side distance × √2)
        const rx = Math.max(1, fx * Math.SQRT2), ry = Math.max(1, fy * Math.SQRT2);
        const k = ry / rx;
        ctx.translate(px, py);
        ctx.scale(1, k);
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        rect = [-px, -py / k, W, H / k];
      }
    }
    for (const s of sorted) g.addColorStop(Math.min(1, Math.max(0, s.pos / 100)), s.color);
    ctx.fillStyle = g;
    ctx.fillRect(rect[0], rect[1], rect[2], rect[3]);
    canvas.toBlob((b) => { if (b) downloadBlob(b, `gradient-${W}x${H}.png`); else toast.error('Could not create the PNG (try a smaller size)'); }, 'image/png');
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Blend} color={ACCENT} title="Gradient Maker" sub="Design a CSS gradient, copy the code or save it as a PNG wallpaper." />

      <div className="h-44 sm:h-56 rounded-xl border border-border" style={{ background: gradient }} role="img" aria-label="Gradient preview" />

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p, i) => (
          <button key={i} onClick={() => setStops(spread(p))} aria-label={`Preset ${i + 1}`} className="h-8 w-14 rounded-md border border-border" style={{ background: `linear-gradient(90deg, ${p.join(', ')})` }} />
        ))}
        <button onClick={() => setStops((s) => s.map((x) => ({ ...x, color: randHex() })))} className="flex items-center gap-1.5 px-3 h-8 rounded-md text-xs text-foreground/80 bg-muted hover:bg-muted"><Shuffle className="h-3.5 w-3.5" />Random</button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Chips<Kind> value={kind} onChange={setKind} color={ACCENT} options={[{ v: 'linear', label: 'Linear' }, { v: 'radial', label: 'Radial' }]} />
        {kind === 'linear' ? (
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <label htmlFor="gm-angle" className="text-xs text-muted-foreground shrink-0">Angle</label>
            <input id="gm-angle" type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="flex-1" style={{ accentColor: ACCENT }} />
            <span className="text-xs text-foreground/80 w-10 text-right">{angle}°</span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="gm-shape">Shape</label>
            <select id="gm-shape" className={`${inputCls} w-auto`} value={shape} onChange={(e) => setShape(e.target.value as Shape)}>
              <option value="circle">Circle</option><option value="ellipse">Ellipse</option>
            </select>
            <label className="sr-only" htmlFor="gm-pos">Centre position</label>
            <select id="gm-pos" className={`${inputCls} w-auto`} value={pos} onChange={(e) => setPos(e.target.value)}>
              {POSITIONS.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Colour stops ({stops.length}/5)</p>
        {stops.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2">
            <input type="color" aria-label={`Stop ${i + 1} colour`} value={s.color} onChange={(e) => update(s.id, { color: e.target.value })} className="h-9 w-11 shrink-0 rounded-md border border-border bg-transparent cursor-pointer" />
            <HexInput label={`Stop ${i + 1} hex`} value={s.color} onChange={(v) => update(s.id, { color: v })} />
            <input type="range" aria-label={`Stop ${i + 1} position`} min={0} max={100} value={s.pos} onChange={(e) => update(s.id, { pos: Number(e.target.value) })} className="flex-1 min-w-0" style={{ accentColor: ACCENT }} />
            <span className="text-xs text-muted-foreground w-9 text-right">{s.pos}%</span>
            <button onClick={() => setStops(stops.filter((x) => x.id !== s.id))} disabled={stops.length <= 2} aria-label={`Remove stop ${i + 1}`} className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button onClick={addStop} disabled={stops.length >= 5} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted disabled:opacity-30"><Plus className="h-3.5 w-3.5" />Add stop</button>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs text-muted-foreground">CSS</p>
          <button onClick={async () => { await navigator.clipboard.writeText(css); toast.success('CSS copied'); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}><Copy className="h-3.5 w-3.5" />Copy CSS</button>
        </div>
        <pre className="rounded-lg border border-border bg-muted p-3 text-xs text-foreground/80 font-mono whitespace-pre-wrap break-all">{css}</pre>
      </div>

      <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-3">
        <p className="text-sm text-foreground/80">Download as PNG</p>
        <div className="flex flex-wrap gap-2">
          {SIZES.map((s) => (
            <button key={s.label} onClick={() => { setW(s.w); setH(s.h); }} className={`px-2.5 py-1 rounded-md text-xs border ${W === s.w && H === s.h ? 'text-white' : 'text-muted-foreground border-border bg-muted/50'}`} style={W === s.w && H === s.h ? { backgroundColor: ACCENT, borderColor: ACCENT } : undefined}>{s.label}</button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1"><label htmlFor="gm-w" className="block text-xs text-muted-foreground mb-1">Width (px)</label><input id="gm-w" type="number" min={16} max={8000} className={inputCls} value={w} onChange={(e) => setW(Number(e.target.value))} /></div>
          <span className="pb-2 text-muted-foreground">×</span>
          <div className="flex-1"><label htmlFor="gm-h" className="block text-xs text-muted-foreground mb-1">Height (px)</label><input id="gm-h" type="number" min={16} max={8000} className={inputCls} value={h} onChange={(e) => setH(Number(e.target.value))} /></div>
        </div>
        <button onClick={downloadPng} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}><Download className="h-4 w-4" />Download {W}×{H} PNG</button>
      </div>
    </div>
  );
}
