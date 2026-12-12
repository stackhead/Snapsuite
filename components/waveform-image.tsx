'use client';

import { useEffect, useId, useState } from 'react';
import { AudioWaveform, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#06b6d4';
type Size = '1080x1080' | '1920x400' | '1280x720' | '1080x1920' | '1200x300';
type Bg = 'transparent' | 'dark' | 'black' | 'white';
type Scale = 'lin' | 'sqrt' | 'log';

const SWATCHES = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399', '#ffffff', '#111827'];

export function WaveformImage() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [size, setSize] = useState<Size>('1920x400');
  const [color, setColor] = useState('#22d3ee');
  const [bg, setBg] = useState<Bg>('transparent');
  const [scale, setScale] = useState<Scale>('sqrt');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const validColor = /^#[0-9a-fA-F]{6}$/.test(color);

  const run = async () => {
    if (!file) return;
    if (!validColor) { toast.error('Colour must look like #22d3ee'); return; }
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('op', 'waveform');
      form.append('size', size);
      form.append('color', color);
      form.append('bg', bg);
      form.append('scale', scale);
      const blob = await postForBlob('/api/media', form);
      setResult({ url: URL.createObjectURL(blob), blob, name: `${file.name.replace(/\.[^.]+$/, '')}_waveform.png` });
      toast.success('Waveform ready');
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={AudioWaveform} color={ACCENT} title="Waveform Image" sub="Turn a song, podcast or voice note into a waveform picture for posts and covers." />

      <DropZone accept="audio/*,video/*" label="Upload audio (or a video)" color={ACCENT} onFiles={(f) => { setFile(f[0]); setResult(null); }}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>

      {file && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Size</p>
            <Chips value={size} onChange={setSize} color={ACCENT} options={[
              { v: '1080x1080', label: 'Square 1080' }, { v: '1920x400', label: 'Banner 1920×400' },
              { v: '1280x720', label: 'Wide 1280×720' }, { v: '1080x1920', label: 'Story 1080×1920' },
              { v: '1200x300', label: 'Strip 1200×300' },
            ]} />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${id}-color`} className="text-xs text-muted-foreground">Wave colour</label>
            <div className="flex flex-wrap items-center gap-2">
              <input id={`${id}-color`} type="color" value={validColor ? color : '#22d3ee'} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 rounded border border-border bg-transparent cursor-pointer" aria-label="Pick wave colour" />
              <input className={`${inputCls} !w-28`} value={color} onChange={(e) => setColor(e.target.value.trim())} aria-label="Wave colour hex" maxLength={7} />
              {SWATCHES.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} className="h-7 w-7 rounded-full border border-input" style={{ backgroundColor: c }} aria-label={`Use colour ${c}`} />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Background</p>
              <Chips value={bg} onChange={setBg} color={ACCENT} options={[
                { v: 'transparent', label: 'Transparent' }, { v: 'dark', label: 'Dark' }, { v: 'black', label: 'Black' }, { v: 'white', label: 'White' },
              ]} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Wave shape</p>
              <Chips value={scale} onChange={setScale} color={ACCENT} options={[
                { v: 'lin', label: 'Natural' }, { v: 'sqrt', label: 'Fuller' }, { v: 'log', label: 'Loudest' },
              ]} />
            </div>
          </div>

          <ActionButton onClick={run} busy={busy} busyText="Drawing waveform…" disabled={!validColor} color={ACCENT}>
            <AudioWaveform className="h-4 w-4" />Make waveform
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <div className="rounded" style={{ backgroundImage: 'repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%)', backgroundSize: '20px 20px' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result.url} alt="Waveform" className="w-full max-h-96 object-contain" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{size.replace('x', ' × ')} PNG · {formatBytes(result.blob.size)}</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
