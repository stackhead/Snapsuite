'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlay, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#ec4899';
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const parse = (v: string) => {
  const s = v.trim();
  if (!s || !/^[0-9:.]+$/.test(s)) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + (parseFloat(p || '0') || 0), 0);
};

export function VideoToGif() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [start, setStart] = useState('0:00.0');
  const [duration, setDuration] = useState(3);
  const [width, setWidth] = useState<'320' | '480' | '640'>('480');
  const [fps, setFps] = useState<'10' | '15'>('10');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const pick = (f: File) => {
    setFile(f); setResult(null); setStart('0:00.0');
    setSrc(URL.createObjectURL(f));
  };

  const s = parse(start);

  const run = async () => {
    if (!file) return;
    if (isNaN(s)) { toast.error('Start time looks wrong — use m:ss'); return; }
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('op', 'gif');
      form.append('start', String(Math.max(0, s)));
      form.append('duration', String(Math.min(15, Math.max(0.5, duration))));
      form.append('width', width);
      form.append('fps', fps);
      const blob = await postForBlob('/api/media', form);
      const name = `${file.name.replace(/\.[^.]+$/, '')}.gif`;
      setResult({ url: URL.createObjectURL(blob), blob, name });
      toast.success('GIF ready');
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={ImagePlay} color={ACCENT} title="Video to GIF" sub="Turn up to 15 seconds of a video into a sharp, small looping GIF." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>

      {src && <video ref={videoRef} src={src} controls playsInline className="w-full max-h-80 rounded-lg bg-black" aria-label="Video preview" />}

      {file && (
        <div className="space-y-4">
          <div className="space-y-1">
            <label htmlFor={`${id}-start`} className="text-xs text-muted-foreground">Start (m:ss)</label>
            <div className="flex gap-2">
              <input id={`${id}-start`} className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:05" inputMode="decimal" />
              <button type="button" onClick={() => setStart(fmt(videoRef.current?.currentTime ?? 0))} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap hover:bg-muted">Use current time</button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${id}-dur`} className="text-xs text-muted-foreground">Length: <span className="text-foreground">{duration.toFixed(1)} s</span> (max 15)</label>
            <input id={`${id}-dur`} type="range" min={0.5} max={15} step={0.5} value={duration} onChange={(e) => setDuration(parseFloat(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Width</p>
              <Chips value={width} onChange={setWidth} color={ACCENT} options={[
                { v: '320', label: '320 px' }, { v: '480', label: '480 px' }, { v: '640', label: '640 px' },
              ]} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Frame rate</p>
              <Chips value={fps} onChange={setFps} color={ACCENT} options={[
                { v: '10', label: '10 fps (smaller)' }, { v: '15', label: '15 fps (smoother)' },
              ]} />
            </div>
          </div>

          <ActionButton onClick={run} busy={busy} busyText="Making GIF…" color={ACCENT}>
            <ImagePlay className="h-4 w-4" />Make GIF
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result.url} alt="Generated GIF" className="max-h-80 mx-auto rounded" />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)}</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
