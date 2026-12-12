'use client';

import { useEffect, useState } from 'react';
import { Grid3x3, Download, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(168,85,247)';

type Tile = { blob: Blob; url: string; r: number; c: number };

export function ImageSplitter() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [fmt, setFmt] = useState<'png' | 'jpg'>('png');
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { tiles.forEach((t) => URL.revokeObjectURL(t.url)); }, [tiles]);
  useEffect(() => { setTiles((old) => (old.length ? [] : old)); }, [rows, cols, fmt, file]);

  const pick = (f: File) => {
    if (!f.type.startsWith('image/')) { toast.error('Please choose an image'); return; }
    setFile(f); setDims(null);
    setSrc(URL.createObjectURL(f));
  };

  const split = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const type = fmt === 'png' ? 'image/png' : 'image/jpeg';
      const out: Tile[] = [];
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d')!;
      for (let r = 0; r < rows; r++) {
        const y0 = Math.round((r * bmp.height) / rows), y1 = Math.round(((r + 1) * bmp.height) / rows);
        for (let k = 0; k < cols; k++) {
          const x0 = Math.round((k * bmp.width) / cols), x1 = Math.round(((k + 1) * bmp.width) / cols);
          c.width = x1 - x0; c.height = y1 - y0;
          if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(bmp, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
          const blob = await new Promise<Blob | null>((res) => c.toBlob(res, type, 0.92));
          if (!blob) throw new Error('Could not encode tile');
          out.push({ blob, url: URL.createObjectURL(blob), r, c: k });
        }
      }
      bmp.close();
      c.width = c.height = 0;
      setTiles(out);
      toast.success(`${out.length} tiles ready`);
    } catch (e: any) { toast.error(e.message || 'Could not split image'); } finally { setBusy(false); }
  };

  const base = file ? file.name.replace(/\.[^.]+$/, '') : 'tile';
  const nameOf = (t: Tile) => `${base}_r${t.r + 1}_c${t.c + 1}.${fmt}`;
  const tw = dims ? Math.round(dims.w / cols) : 0, th = dims ? Math.round(dims.h / rows) : 0;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Grid3x3} color={ACCENT} title="Image Grid Splitter" sub="Cut an image into a grid of tiles, e.g. a 3×3 Instagram profile grid." />
      <DropZone accept="image/*" label="Choose an image" color={ACCENT} onFiles={(f) => pick(f[0])} />

      {src && (
        <div className="space-y-4">
          <div className="relative mx-auto w-fit max-w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="Image to split" className="block max-w-full max-h-[420px] w-auto h-auto rounded" onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
            <div
              className="absolute inset-0 pointer-events-none grid"
              style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
              aria-hidden
            >
              {Array.from({ length: rows * cols }).map((_, i) => (
                <div key={i} className="border border-white/80" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.35)' }} />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="is-rows" className="text-xs text-muted-foreground">Rows: {rows}</label>
              <input id="is-rows" type="range" min={1} max={10} value={rows} onChange={(e) => setRows(+e.target.value)} className="w-full" />
            </div>
            <div className="space-y-1">
              <label htmlFor="is-cols" className="text-xs text-muted-foreground">Columns: {cols}</label>
              <input id="is-cols" type="range" min={1} max={10} value={cols} onChange={(e) => setCols(+e.target.value)} className="w-full" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Chips value={fmt} onChange={setFmt} color={ACCENT} options={[{ v: 'png', label: 'PNG' }, { v: 'jpg', label: 'JPG' }]} />
            {dims && <span className="text-xs text-muted-foreground">{rows * cols} tiles, about {tw}×{th}px each</span>}
          </div>
          <ActionButton onClick={split} busy={busy} disabled={rows * cols < 2} busyText="Cutting…" color={ACCENT}><Scissors className="h-4 w-4" />Split into {rows * cols} tiles</ActionButton>

          {tiles.length > 0 && (
            <div className="space-y-3">
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {tiles.map((t) => (
                  <button key={t.url} onClick={() => downloadBlob(t.blob, nameOf(t))} className="group relative rounded overflow-hidden border border-border" aria-label={`Download tile row ${t.r + 1} column ${t.c + 1}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.url} alt="" className="w-full h-auto block" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity">
                      <Download className="h-4 w-4 text-foreground" />
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Tap a tile to download it. For an Instagram grid, post the last tile first.</p>
              <button
                onClick={() => tiles.forEach((t, i) => setTimeout(() => downloadBlob(t.blob, nameOf(t)), i * 300))}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted"
              >
                <Download className="h-4 w-4" />Download all {tiles.length}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
