'use client';

import { useEffect, useRef, useState } from 'react';
import { Film, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import { ffArgs, withFiles, fmtTime, parseTime, isCancelled, useFfmpegJob, JobStatus, SizeWarning } from '@/lib/ffmpeg-web';

const ACCENT = 'rgb(244,63,94)';
type Op = 'trim' | 'compress' | 'vertical' | 'thumb' | 'mute';
type Result = { url: string; size: number; name: string; blob: Blob };

export function VideoToolsWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [duration, setDuration] = useState(0);
  const [op, setOp] = useState<Op>('trim');
  const [start, setStart] = useState('0:00');
  const [end, setEnd] = useState('');
  const [level, setLevel] = useState<'small' | 'medium' | 'high'>('medium');
  const [mode, setMode] = useState<'blur' | 'crop'>('blur');
  const [result, setResult] = useState<Result | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const job = useFfmpegJob();

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const pick = (f: File) => {
    setFile(f); setResult(null); setDuration(0); setStart('0:00'); setEnd('');
    setSrc(URL.createObjectURL(f));
  };

  const setFromPlayer = (set: (v: string) => void) => set(fmtTime(videoRef.current?.currentTime ?? 0));

  const base = file ? file.name.replace(/\.[^.]+$/, '').slice(0, 50) || 'video' : 'video';

  const thumbnail = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) { toast.error('Wait for the video to load'); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) { toast.error('Canvas is not available in this browser'); return; }
    ctx.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) { toast.error('Could not capture this frame'); return; }
      setResult({ url: URL.createObjectURL(blob), size: blob.size, name: `${base}_thumbnail.jpg`, blob });
      toast.success('Done');
    }, 'image/jpeg', 0.92);
  };

  const run = async () => {
    if (!file) return;
    setResult(null);
    if (op === 'thumb') { thumbnail(); return; }

    let s = 0, e = 0;
    if (op === 'trim') {
      s = parseTime(start);
      e = parseTime(end || (duration ? String(duration) : ''));
      if (isNaN(s) || isNaN(e) || e <= s) { toast.error('Set a start time and an end time after it'); return; }
    }

    try {
      const blob = await job.start(() => withFiles([file], async (ctx) => {
        const o = ctx.out('mp4');
        const i = ctx.inputs[0];
        if (op === 'trim') await ctx.must(ffArgs.trim(i, o, s, e));
        else if (op === 'compress') await ctx.must(ffArgs.compress(i, o, level));
        else if (op === 'vertical') await ctx.must(ffArgs.vertical(i, o, mode));
        else { // mute: copy the picture; re-encode if the codec can't go into mp4
          const r = await ctx.exec(ffArgs.mute(i, o));
          if (r.code !== 0) await ctx.must(ffArgs.muteReencode(i, o));
        }
        return ctx.take(o);
      }));
      if (!blob) return;
      setResult({ url: URL.createObjectURL(blob), size: blob.size, name: `${base}_${op}.mp4`, blob });
      toast.success('Done');
    } catch (err: any) {
      if (isCancelled(err)) toast('Cancelled'); else toast.error(err.message || 'Failed');
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Film} color={ACCENT} title="Video Tools" sub="Trim, compress, make 9:16 for reels, grab a thumbnail or remove audio. Runs entirely in your browser." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>
      <SizeWarning file={file} />

      {src && (
        <video
          ref={videoRef} src={src} controls playsInline className="w-full max-h-80 rounded-lg bg-black" aria-label="Video preview"
          onLoadedMetadata={(ev) => { const d = ev.currentTarget.duration; if (Number.isFinite(d)) setDuration(d); }}
        />
      )}

      {file && (
        <div className="space-y-4">
          <Chips value={op} onChange={(v) => { setOp(v); setResult(null); }} color={ACCENT} options={[
            { v: 'trim', label: 'Trim' }, { v: 'compress', label: 'Compress' }, { v: 'vertical', label: 'Make 9:16' },
            { v: 'thumb', label: 'Thumbnail' }, { v: 'mute', label: 'Remove audio' },
          ]} />

          {op === 'trim' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Start</label>
                <div className="flex gap-2"><input className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:05" inputMode="decimal" />
                  <button type="button" onClick={() => setFromPlayer(setStart)} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap hover:bg-muted">Use now</button></div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">End {duration > 0 && <span className="text-muted-foreground/80">(empty = end of video)</span>}</label>
                <div className="flex gap-2"><input className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} placeholder="0:30" inputMode="decimal" />
                  <button type="button" onClick={() => setFromPlayer(setEnd)} className="px-2 text-xs rounded-lg bg-muted text-foreground/80 whitespace-nowrap hover:bg-muted">Use now</button></div>
              </div>
            </div>
          )}
          {op === 'compress' && (
            <Chips value={level} onChange={setLevel} color={ACCENT} options={[
              { v: 'small', label: 'Smallest file' }, { v: 'medium', label: 'Balanced' }, { v: 'high', label: 'Best quality' },
            ]} />
          )}
          {op === 'vertical' && (
            <div className="space-y-2">
              <Chips value={mode} onChange={setMode} color={ACCENT} options={[
                { v: 'blur', label: 'Fit + blurred background' }, { v: 'crop', label: 'Crop to fill' },
              ]} />
              <p className="text-xs text-muted-foreground">1080×1920 is heavy for an in-browser encoder: expect roughly 3–10× the video length, longer for the blurred background.</p>
            </div>
          )}
          {op === 'thumb' && <p className="text-xs text-muted-foreground">Pause the video on the frame you want, then press the button.</p>}
          {op === 'compress' && <p className="text-xs text-muted-foreground">Re-encodes in your browser (H.264), so long videos take a while. Keep this tab open.</p>}

          <ActionButton onClick={run} busy={job.busy} busyText="Processing… keep this tab open" color={ACCENT}>
            <Film className="h-4 w-4" />{op === 'thumb' ? 'Grab thumbnail' : 'Run'}
          </ActionButton>
          {op !== 'thumb' && <JobStatus busy={job.busy} info={job.info} onCancel={job.cancel} />}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          {result.name.endsWith('.jpg')
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={result.url} alt="Thumbnail" className="max-h-72 mx-auto rounded" />
            : <video src={result.url} controls className="w-full max-h-80 rounded bg-black" />}
          <div className="flex items-center justify-between gap-3">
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
