'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Scissors, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import { ffArgs, withFiles, isCancelled, useFfmpegJob, JobStatus, SizeWarning, type AudioFormat } from '@/lib/ffmpeg-web';

const ACCENT = '#10b981';

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
/** "1:05.5" or "65" → seconds */
const parse = (v: string) => {
  const s = v.trim();
  if (!s || !/^[0-9:.]+$/.test(s)) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + (parseFloat(p || '0') || 0), 0);
};

export function AudioTrimmerWeb() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState('0:00.0');
  const [end, setEnd] = useState('');
  const [fadeIn, setFadeIn] = useState('0');
  const [fadeOut, setFadeOut] = useState('0');
  const [format, setFormat] = useState<AudioFormat>('mp3');
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const playerRef = useRef<HTMLAudioElement>(null);
  const job = useFfmpegJob();

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const pick = (f: File) => {
    setFile(f); setResult(null); setDuration(0);
    setStart('0:00.0'); setEnd('');
    setSrc(URL.createObjectURL(f));
  };

  const takeNow = (set: (v: string) => void) => set(fmt(playerRef.current?.currentTime ?? 0));

  const s = parse(start), e = parse(end || (duration ? String(duration) : ''));
  const valid = !isNaN(s) && !isNaN(e) && e > s;
  const clipLen = valid ? e - s : 0;

  const run = async () => {
    if (!file) return;
    if (!valid) { toast.error('Set an end time after the start time'); return; }
    setResult(null);
    const fi = Math.min(30, Math.max(0, parseFloat(fadeIn) || 0));
    const fo = Math.min(30, Math.max(0, parseFloat(fadeOut) || 0));
    const end_ = duration > 0 ? Math.min(e, duration) : e;
    const start_ = duration > 0 ? Math.min(s, duration) : s;
    if (!(end_ > start_)) { toast.error('Set an end time after the start time'); return; }
    try {
      const blob = await job.start(() => withFiles([file], async (ctx) => {
        const o = ctx.out(format);
        await ctx.must(ffArgs.audioTrim(ctx.inputs[0], o, start_, end_, fi, fo, format));
        return ctx.take(o);
      }));
      if (!blob) return;
      const name = `${file.name.replace(/\.[^.]+$/, '')}_trimmed.${format}`;
      setResult({ url: URL.createObjectURL(blob), blob, name });
      toast.success('Trimmed');
    } catch (err: any) {
      if (isCancelled(err)) toast('Cancelled'); else toast.error(err.message || 'Failed');
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Scissors} color={ACCENT} title="Audio Trimmer" sub="Cut a piece out of any audio or video file, add fades and save it as MP3, M4A or WAV. Runs entirely in your browser." />

      <DropZone accept="audio/*,video/*" label="Upload audio or video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>
      <SizeWarning file={file} />

      {src && (
        <audio
          ref={playerRef} src={src} controls className="w-full" aria-label="Preview player"
          onLoadedMetadata={(ev) => {
            const d = ev.currentTarget.duration;
            if (Number.isFinite(d)) { setDuration(d); setEnd(fmt(d)); }
          }}
        />
      )}

      {file && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([['Start', start, setStart], ['End', end, setEnd]] as const).map(([label, val, set]) => (
              <div key={label} className="space-y-1">
                <label htmlFor={`${id}-${label}`} className="text-xs text-muted-foreground">{label} (m:ss)</label>
                <div className="flex gap-2">
                  <input id={`${id}-${label}`} className={inputCls} value={val} onChange={(ev) => set(ev.target.value)} placeholder={label === 'Start' ? '0:05' : '0:30'} inputMode="decimal" />
                  <button type="button" onClick={() => takeNow(set)} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap hover:bg-muted">Use current time</button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${id}-fi`} className="text-xs text-muted-foreground">Fade in (seconds)</label>
              <input id={`${id}-fi`} type="number" min={0} max={30} step={0.5} className={inputCls} value={fadeIn} onChange={(ev) => setFadeIn(ev.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${id}-fo`} className="text-xs text-muted-foreground">Fade out (seconds)</label>
              <input id={`${id}-fo`} type="number" min={0} max={30} step={0.5} className={inputCls} value={fadeOut} onChange={(ev) => setFadeOut(ev.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Output format</p>
            <Chips value={format} onChange={setFormat} color={ACCENT} options={[
              { v: 'mp3', label: 'MP3 (small)' }, { v: 'm4a', label: 'M4A / AAC' }, { v: 'wav', label: 'WAV (lossless)' },
            ]} />
          </div>

          <p className="text-xs text-muted-foreground">
            {valid ? <>Clip length: <span className="text-foreground">{fmt(clipLen)}</span></> : 'End must be after start.'}
            {duration > 0 && <> · file is {fmt(duration)}</>}
          </p>

          <ActionButton onClick={run} busy={job.busy} busyText="Trimming…" disabled={!valid} color={ACCENT}>
            <Scissors className="h-4 w-4" />Trim audio
          </ActionButton>
          <JobStatus busy={job.busy} info={job.info} onCancel={job.cancel} />
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <audio src={result.url} controls className="w-full" aria-label="Trimmed result" />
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
