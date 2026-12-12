'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AudioWaveform, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#06b6d4';
type Size = '1080x1080' | '1920x400' | '1280x720' | '1080x1920' | '1200x300';
type Bg = 'transparent' | 'dark' | 'black' | 'white';
type Scale = 'lin' | 'sqrt' | 'log';

const BG_FILL: Record<Bg, string | null> = { transparent: null, dark: '#111827', black: '#000000', white: '#ffffff' };
const PEAK_RES = 4096; // columns kept after decoding; enough for every output width

/** Decode with WebAudio and reduce to PEAK_RES peak values (max |sample| over all channels). The decoded audio is then freed. */
async function decodePeaks(file: File): Promise<Float32Array> {
  const Ctx: typeof OfflineAudioContext | undefined = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Ctx) throw new Error('This browser cannot decode audio (no WebAudio support)');
  let decoded: AudioBuffer;
  try {
    const ctx = new Ctx(1, 1, 44100);
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch (e: any) {
    if (e?.name === 'EncodingError' || /decode|unable/i.test(String(e?.message))) {
      throw new Error('This browser could not read the audio in that file. Try an MP3, WAV, M4A or MP4.');
    }
    throw new Error('Not enough memory to decode this file. Try a shorter one.');
  }
  const n = decoded.length;
  const peaks = new Float32Array(PEAK_RES);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const v = Math.abs(data[i]);
      const k = Math.floor((i * PEAK_RES) / n);
      if (v > peaks[k]) peaks[k] = v;
    }
  }
  return peaks;
}

const shape = (v: number, scale: Scale) => scale === 'lin' ? v : scale === 'sqrt' ? Math.sqrt(v) : Math.log10(1 + 99 * v) / 2;

function draw(peaks: Float32Array, w: number, h: number, color: string, bg: Bg, scale: Scale): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser');
  const fill = BG_FILL[bg];
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
  let max = 0;
  for (let i = 0; i < peaks.length; i++) if (peaks[i] > max) max = peaks[i];
  if (max <= 0) max = 1; // silent file: draws a flat line
  const mid = h / 2;
  ctx.fillStyle = color;
  for (let x = 0; x < w; x++) {
    const a = Math.floor((x * peaks.length) / w);
    const b = Math.max(a + 1, Math.floor(((x + 1) * peaks.length) / w));
    let v = 0;
    for (let k = a; k < b && k < peaks.length; k++) if (peaks[k] > v) v = peaks[k];
    const amp = Math.max(1, shape(v / max, scale) * mid * 0.96);
    ctx.fillRect(x, mid - amp, 1, amp * 2);
  }
  return canvas;
}

const SWATCHES = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399', '#ffffff', '#111827'];

export function WaveformImageWeb() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [size, setSize] = useState<Size>('1920x400');
  const [color, setColor] = useState('#22d3ee');
  const [bg, setBg] = useState<Bg>('transparent');
  const [scale, setScale] = useState<Scale>('sqrt');
  const [busy, setBusy] = useState(false);
  const peaksRef = useRef<{ file: File; peaks: Float32Array } | null>(null);
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const validColor = /^#[0-9a-fA-F]{6}$/.test(color);

  const run = async () => {
    if (!file) return;
    if (!validColor) { toast.error('Colour must look like #22d3ee'); return; }
    setBusy(true); setResult(null);
    try {
      if (peaksRef.current?.file !== file) peaksRef.current = { file, peaks: await decodePeaks(file) };
      const [w, h] = size.split('x').map(Number);
      const canvas = draw(peaksRef.current.peaks, w, h, color, bg, scale);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the PNG'))), 'image/png'));
      canvas.width = canvas.height = 0; // release the pixel memory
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
      <ToolHeader icon={AudioWaveform} color={ACCENT} title="Waveform Image" sub="Turn a song, podcast or voice note into a waveform picture for posts and covers. Runs entirely in your browser, nothing is uploaded." />

      <DropZone accept="audio/*,video/*" label="Upload audio (or a video)" color={ACCENT} onFiles={(f) => { setFile(f[0]); peaksRef.current = null; setResult(null); }}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>
      {file && file.size > 300 * 1024 * 1024 && (
        <p className="text-xs rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-200 px-3 py-2" role="alert">
          This is a big file: decoding it needs a lot of memory and may fail. Long recordings work best as MP3 or M4A.
        </p>
      )}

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
