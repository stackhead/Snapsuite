'use client';

import { useEffect, useRef, useState } from 'react';
import { ScanBarcode, Download, TriangleAlert } from 'lucide-react';
import { ToolHeader, Chips, inputCls, downloadBlob } from './tool-ui';

const ACCENT = '#f97316';

type Bcid = 'code128' | 'ean13' | 'upca' | 'code39' | 'datamatrix' | 'pdf417' | 'azteccode';

const TYPES: { v: Bcid; label: string; sample: string; hint: string; twoD: boolean }[] = [
  { v: 'code128', label: 'Code 128', sample: 'SNAP-12345', hint: 'Any letters, numbers and symbols (ASCII). Common on shipping labels.', twoD: false },
  { v: 'ean13', label: 'EAN-13', sample: '590123412345', hint: '12 digits (check digit is added) or 13 digits with a correct check digit. Used on retail products.', twoD: false },
  { v: 'upca', label: 'UPC-A', sample: '03600029145', hint: '11 digits (check digit is added) or 12 digits. Used on US/Canada retail products.', twoD: false },
  { v: 'code39', label: 'Code 39', sample: 'CODE39-ABC', hint: 'Uppercase A–Z, 0–9 and - . space $ / + %.', twoD: false },
  { v: 'datamatrix', label: 'Data Matrix', sample: 'https://example.com', hint: 'Small square 2D code. Any text.', twoD: true },
  { v: 'pdf417', label: 'PDF417', sample: 'Snapsuite PDF417 sample', hint: 'Stacked 2D code used on IDs and boarding passes. Any text.', twoD: true },
  { v: 'azteccode', label: 'Aztec', sample: 'Snapsuite Aztec sample', hint: '2D code used on tickets. Any text.', twoD: true },
];

type Bwip = typeof import('bwip-js/browser');
let bwipPromise: Promise<Bwip> | null = null;
function loadBwip(): Promise<Bwip> {
  if (!bwipPromise) {
    bwipPromise = import('bwip-js/browser').then((m) => ((m as unknown as { default?: Bwip }).default ?? (m as unknown as Bwip)));
  }
  return bwipPromise;
}

function friendlyError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  // bwip-js errors look like "bwipp.ean13badLength#4204: EAN-13 must be 12 or 13 digits"
  const clean = msg.replace(/^bwip(p|-js)\.[\w#]+:\s*/i, '').trim();
  return clean || 'This text can’t be turned into that barcode type.';
}

export function BarcodeGenerator() {
  const [bcid, setBcid] = useState<Bcid>('code128');
  const [text, setText] = useState(TYPES[0].sample);
  const [scale, setScale] = useState(3);
  const [height, setHeight] = useState(15);
  const [showText, setShowText] = useState(true);
  const [fg, setFg] = useState('#000000');
  const [bg, setBg] = useState('#ffffff');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const type = TYPES.find((t) => t.v === bcid)!;

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!text) { setError('Type something to encode.'); setReady(false); return; }
      try {
        const bwip = await loadBwip();
        if (cancelled) return;
        bwip.toCanvas(canvas, {
          bcid,
          text,
          scale,
          ...(type.twoD ? {} : { height, includetext: showText, textxalign: 'center' as const }),
          barcolor: fg.slice(1),
          backgroundcolor: bg.slice(1),
          padding: 10,
        });
        setError('');
        setReady(true);
      } catch (e) {
        if (cancelled) return;
        setError(friendlyError(e));
        setReady(false);
      }
    }, 120);
    return () => { cancelled = true; clearTimeout(t); };
  }, [bcid, text, scale, height, showText, fg, bg, type.twoD]);

  const choose = (v: Bcid) => {
    const prev = TYPES.find((t) => t.v === bcid)!;
    setBcid(v);
    if (!text || text === prev.sample) setText(TYPES.find((t) => t.v === v)!.sample);
  };

  const downloadPng = () => canvasRef.current?.toBlob((b) => b && downloadBlob(b, `${bcid}-${text.replace(/[^\w-]+/g, '_').slice(0, 40)}.png`), 'image/png');
  const downloadSvg = async () => {
    try {
      const bwip = await loadBwip();
      const svg = bwip.toSVG({ bcid, text, ...(type.twoD ? {} : { height, includetext: showText, textxalign: 'center' as const }), barcolor: fg.slice(1), backgroundcolor: bg.slice(1), padding: 10 });
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${bcid}-${text.replace(/[^\w-]+/g, '_').slice(0, 40)}.svg`);
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={ScanBarcode} color={ACCENT} title="Barcode Generator" sub="Code 128, EAN-13, UPC-A, Code 39, Data Matrix, PDF417 and Aztec — download as PNG or SVG." />

      <Chips<Bcid> value={bcid} onChange={choose} color={ACCENT} options={TYPES.map((t) => ({ v: t.v, label: t.label }))} />

      <div>
        <label htmlFor="bc-text" className="block text-xs text-muted-foreground mb-1">Content</label>
        <input id="bc-text" className={`${inputCls} font-mono`} value={text} onChange={(e) => setText(e.target.value)} inputMode={bcid === 'ean13' || bcid === 'upca' ? 'numeric' : 'text'} spellCheck={false} />
        <p className="text-[11px] text-muted-foreground mt-1">{type.hint}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="bc-scale" className="block text-xs text-muted-foreground mb-1">Size ×{scale}</label>
          <input id="bc-scale" type="range" min={1} max={8} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
        </div>
        {!type.twoD && (
          <div>
            <label htmlFor="bc-height" className="block text-xs text-muted-foreground mb-1">Bar height {height} mm</label>
            <input id="bc-height" type="range" min={5} max={40} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
          </div>
        )}
        <div className="flex gap-3 items-end">
          <label className="flex flex-col text-xs text-muted-foreground gap-1">Bars<input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-8 w-12 rounded border border-border bg-transparent" /></label>
          <label className="flex flex-col text-xs text-muted-foreground gap-1">Background<input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-8 w-12 rounded border border-border bg-transparent" /></label>
        </div>
        {!type.twoD && (
          <label className="flex items-center gap-2 text-sm text-foreground/80 self-end pb-1"><input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} />Show text</label>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-red-700 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2" role="alert">
          <TriangleAlert className="h-4 w-4 shrink-0" /><span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-border bg-muted/50 p-4 flex justify-center overflow-auto">
        <canvas ref={canvasRef} className={`max-w-full h-auto ${ready && !error ? '' : 'opacity-20'}`} aria-label={`${type.label} barcode for ${text}`} role="img" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={downloadPng} disabled={!ready || !!error} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40" style={{ backgroundColor: ACCENT }}><Download className="h-4 w-4" />PNG</button>
        <button onClick={downloadSvg} disabled={!ready || !!error} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted disabled:opacity-40"><Download className="h-4 w-4" />SVG</button>
      </div>
    </div>
  );
}
