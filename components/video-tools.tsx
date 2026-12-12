'use client';

import { useEffect, useRef, useState } from 'react';
import { Film, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = 'rgb(244,63,94)';
type Op = 'trim' | 'compress' | 'vertical' | 'thumb' | 'mute';

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export function VideoTools() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [op, setOp] = useState<Op>('trim');
  const [start, setStart] = useState('0:00');
  const [end, setEnd] = useState('');
  const [level, setLevel] = useState<'small' | 'medium' | 'high'>('medium');
  const [mode, setMode] = useState<'blur' | 'crop'>('blur');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; size: number; name: string; blob: Blob } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  const pick = (f: File) => {
    setFile(f); setResult(null);
    setSrc(URL.createObjectURL(f));
  };

  const setFromPlayer = (set: (v: string) => void) => {
    const t = videoRef.current?.currentTime ?? 0;
    set(fmt(t));
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('op', op);
      if (op === 'trim') { form.append('start', start); form.append('end', end); }
      if (op === 'compress') form.append('level', level);
      if (op === 'vertical') form.append('mode', mode);
      if (op === 'thumb') form.append('at', String(videoRef.current?.currentTime ?? 1));
      const blob = await postForBlob('/api/video', form);
      const base = file.name.replace(/\.[^.]+$/, '');
      const name = op === 'thumb' ? `${base}_thumbnail.jpg` : `${base}_${op}.mp4`;
      setResult({ url: URL.createObjectURL(blob), size: blob.size, name, blob });
      toast.success('Done');
    } catch (e: any) {
      toast.error(e.message || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Film} color={ACCENT} title="Video Tools" sub="Trim, compress, make 9:16 for reels, grab a thumbnail or remove audio. Runs on your own machine with ffmpeg." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>

      {src && <video ref={videoRef} src={src} controls className="w-full max-h-80 rounded-lg bg-black" />}

      {file && (
        <div className="space-y-4">
          <Chips value={op} onChange={(v) => { setOp(v); setResult(null); }} color={ACCENT} options={[
            { v: 'trim', label: 'Trim' }, { v: 'compress', label: 'Compress' }, { v: 'vertical', label: 'Make 9:16' },
            { v: 'thumb', label: 'Thumbnail' }, { v: 'mute', label: 'Remove audio' },
          ]} />

          {op === 'trim' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Start</label>
                <div className="flex gap-2"><input className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:05" />
                  <button onClick={() => setFromPlayer(setStart)} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap">Use now</button></div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">End</label>
                <div className="flex gap-2"><input className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} placeholder="0:30" />
                  <button onClick={() => setFromPlayer(setEnd)} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap">Use now</button></div>
              </div>
            </div>
          )}
          {op === 'compress' && (
            <Chips value={level} onChange={setLevel} color={ACCENT} options={[
              { v: 'small', label: 'Smallest file' }, { v: 'medium', label: 'Balanced' }, { v: 'high', label: 'Best quality' },
            ]} />
          )}
          {op === 'vertical' && (
            <Chips value={mode} onChange={setMode} color={ACCENT} options={[
              { v: 'blur', label: 'Fit + blurred background' }, { v: 'crop', label: 'Crop to fill' },
            ]} />
          )}
          {op === 'thumb' && <p className="text-xs text-muted-foreground">Pause the video on the frame you want, then press the button.</p>}

          <ActionButton onClick={run} busy={busy} busyText="Processing… (big videos take a while)" color={ACCENT}>
            <Film className="h-4 w-4" />Run
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          {result.name.endsWith('.jpg')
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={result.url} alt="Thumbnail" className="max-h-72 mx-auto rounded" />
            : <video src={result.url} controls className="w-full max-h-80 rounded bg-black" />}
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{formatBytes(result.size)}{file && op === 'compress' ? ` (was ${formatBytes(file.size)})` : ''}</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
