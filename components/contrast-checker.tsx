'use client';

import { useMemo, useState } from 'react';
import { Contrast, ArrowLeftRight, Check, X } from 'lucide-react';
import { ToolHeader, Chips, inputCls } from './tool-ui';

const ACCENT = '#a3e635';

type RGB = [number, number, number];

function parseColor(input: string): RGB | null {
  const s = input.trim().toLowerCase();
  let m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+[\d.]+%?)?\s*\)$/);
  if (m) {
    const v = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (v.every((x) => x <= 255)) return v as RGB;
  }
  return null;
}

const toHex = (c: RGB) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');

function luminance([r, g, b]: RGB) {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function ratio(a: RGB, b: RGB) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}

/** Nearest shade of `c` (same hue/saturation, changed lightness) that reaches `target` against `other`. */
function nearestPassing(c: RGB, other: RGB, target: number): string | null {
  const [h, s, l] = rgbToHsl(c);
  for (let step = 0; step <= 1000; step++) {
    const d = step / 1000;
    for (const nl of [l - d, l + d]) {
      if (nl < 0 || nl > 1) continue;
      const cand = hslToRgb(h, s, nl).map((x) => Math.round(x)) as RGB;
      if (ratio(cand, other) >= target) return toHex(cand);
    }
  }
  return null;
}

type Level = 'AA' | 'AAA';

function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const parsed = parseColor(value);
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-muted-foreground mb-1">{label}</label>
      <div className="flex gap-2">
        <input type="color" aria-label={`${label} picker`} value={parsed ? toHex(parsed) : '#000000'} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 shrink-0 rounded-lg border border-border bg-transparent cursor-pointer" />
        <input id={id} className={`${inputCls} font-mono ${parsed ? '' : 'border-red-400/50'}`} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      </div>
      {!parsed && <p className="text-[11px] text-red-600 mt-1">Use #RGB, #RRGGBB or rgb(r, g, b)</p>}
    </div>
  );
}

function Badge({ ok, label, need }: { ok: boolean; label: string; need: number }) {
  return (
    <div className={`rounded-lg border p-3 ${ok ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-foreground/80">{label}</span>
        {ok ? <Check className="h-4 w-4 text-green-600" aria-label="pass" /> : <X className="h-4 w-4 text-red-600" aria-label="fail" />}
      </div>
      <p className={`text-sm font-semibold ${ok ? 'text-green-700' : 'text-red-700'}`}>{ok ? 'Pass' : 'Fail'} <span className="text-[11px] font-normal text-muted-foreground">needs {need}:1</span></p>
    </div>
  );
}

export function ContrastChecker() {
  const [fg, setFg] = useState('#9ca3af');
  const [bg, setBg] = useState('#ffffff');
  const [level, setLevel] = useState<Level>('AA');

  const f = parseColor(fg), b = parseColor(bg);
  const r = f && b ? ratio(f, b) : null;
  const target = level === 'AA' ? 4.5 : 7;

  const suggestions = useMemo(() => {
    if (!f || !b || (r !== null && r >= target)) return null;
    return { fg: nearestPassing(f, b, target), bg: nearestPassing(b, f, target) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fg, bg, target]);

  const shown = r === null ? '—' : (Math.floor(r * 100) / 100).toFixed(2);

  return (
    <div className="space-y-5">
      <ToolHeader icon={Contrast} color={ACCENT} title="Contrast Checker" sub="Check text and background colours against WCAG 2 contrast rules." />

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] items-end">
        <ColorField id="cc-fg" label="Text colour" value={fg} onChange={setFg} />
        <button onClick={() => { setFg(bg); setBg(fg); }} aria-label="Swap colours" className="justify-self-center flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted"><ArrowLeftRight className="h-4 w-4" />Swap</button>
        <ColorField id="cc-bg" label="Background colour" value={bg} onChange={setBg} />
      </div>

      {f && b && r !== null && (
        <>
          <div className="rounded-xl border border-border p-5 space-y-2" style={{ backgroundColor: toHex(b), color: toHex(f) }}>
            <p className="text-2xl font-bold">Large text sample (24px bold)</p>
            <p className="text-base">Normal body text sample. The quick brown fox jumps over the lazy dog. 0123456789</p>
            <p className="text-xs">Small print looks like this.</p>
            <button className="mt-1 px-3 py-1.5 rounded-md border text-sm" style={{ borderColor: toHex(f) }}>Button</button>
          </div>

          <div className="flex items-baseline gap-3">
            <p className="text-4xl font-bold text-foreground">{shown}<span className="text-xl text-muted-foreground">:1</span></p>
            <p className="text-sm text-muted-foreground">{r >= 7 ? 'Excellent' : r >= 4.5 ? 'Good' : r >= 3 ? 'Only for large text' : 'Too low'}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Badge ok={r >= 4.5} label="AA normal text" need={4.5} />
            <Badge ok={r >= 3} label="AA large text" need={3} />
            <Badge ok={r >= 7} label="AAA normal text" need={7} />
            <Badge ok={r >= 4.5} label="AAA large text" need={4.5} />
          </div>
          <p className="text-[11px] text-muted-foreground">Large text = 24px+ regular or 18.66px+ bold. Icons and input borders need at least 3:1.</p>

          <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-foreground/80">Nearest passing shade</p>
              <Chips<Level> value={level} onChange={setLevel} color={ACCENT} options={[{ v: 'AA', label: 'AA (4.5:1)' }, { v: 'AAA', label: 'AAA (7:1)' }]} />
            </div>
            {!suggestions ? (
              <p className="text-xs text-green-600">These colours already pass {level} for normal text.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {([['fg', 'Change text to', suggestions.fg, setFg, b], ['bg', 'Change background to', suggestions.bg, setBg, f]] as const).map(([k, label, hex, set, other]) => (
                  <div key={k} className="flex items-center gap-2 rounded-lg border border-border p-2">
                    {hex ? (
                      <>
                        <span className="h-8 w-8 rounded-md border border-input shrink-0 flex items-center justify-center text-xs font-bold" style={k === 'fg' ? { backgroundColor: toHex(other), color: hex } : { backgroundColor: hex, color: toHex(other) }}>Aa</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] text-muted-foreground">{label}</p>
                          <p className="text-sm font-mono text-foreground">{hex} <span className="text-xs text-muted-foreground">{(Math.floor(ratio(parseColor(hex)!, other) * 100) / 100).toFixed(2)}:1</span></p>
                        </div>
                        <button onClick={() => set(hex)} className="px-2.5 py-1 rounded-md text-xs font-medium text-black" style={{ backgroundColor: ACCENT }}>Use</button>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">{label}: no shade of this hue reaches {target}:1 — try black or white.</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
