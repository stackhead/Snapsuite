'use client';

import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, Camera, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#6366f1';
type Mode = 'single' | 'contact';
type Frame = { url: string; blob: Blob; at: number };

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

/** Resolve when `target` fires `ok` (or reject on `error` / after timeout). */
function once(target: HTMLVideoElement, ok: string, ms = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => { clearTimeout(t); target.removeEventListener(ok, onOk); target.removeEventListener('error', onErr); fn(); };
    const onOk = () => done(resolve);
    const onErr = () => done(() => reject(new Error('This browser cannot read that video. Try an MP4 (H.264) or WebM file.')));
    const t = setTimeout(() => done(() => reject(new Error('Timed out reading the video'))), ms);
    target.addEventListener(ok, onOk);
    target.addEventListener('error', onErr);
  });
}

/** Contact sheet drawn on a canvas: one frame from the middle of each of cols*rows equal slices. */
async function buildSheet(url: string, cols: number, rows: number, onStep: (i: number, n: number) => void): Promise<Blob> {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.playsInline = true;
  const meta = once(v, 'loadedmetadata');
  v.src = url;
  try {
    await meta;
    const dur = v.duration;
    if (!Number.isFinite(dur) || dur <= 0 || !v.videoWidth) throw new Error('Could not read the video length');
    const n = cols * rows;
    const tileW = Math.max(160, Math.floor(1920 / cols / 2) * 2);
    const tileH = Math.max(2, Math.round((tileW * v.videoHeight) / v.videoWidth / 2) * 2);
    const pad = 6;
    const canvas = document.createElement('canvas');
    canvas.width = pad + cols * (tileW + pad);
    canvas.height = pad + rows * (tileH + pad);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser');
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n; i++) {
      onStep(i, n);
      const seeked = once(v, 'seeked');
      v.currentTime = Math.min(dur - 0.05, ((i + 0.5) * dur) / n);
      await seeked;
      const x = pad + (i % cols) * (tileW + pad), y = pad + Math.floor(i / cols) * (tileH + pad);
      ctx.drawImage(v, x, y, tileW, tileH);
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/jpeg', 0.9));
    canvas.width = canvas.height = 0;
    return blob;
  } finally {
    v.removeAttribute('src'); v.load();
  }
}

const COLS = ['2', '3', '4', '5', '6'] as const;
const ROWS = ['2', '3', '4', '5', '6'] as const;

export function FrameExtractorWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [mode, setMode] = useState<Mode>('single');
  const [imgFormat, setImgFormat] = useState<'jpg' | 'png'>('jpg');
  const [frames, setFrames] = useState<Frame[]>([]);
  const [cols, setCols] = useState<(typeof COLS)[number]>('4');
  const [rows, setRows] = useState<(typeof ROWS)[number]>('3');
  const [busy, setBusy] = useState(false);
  const [step_, setStep_] = useState('');
  const [sheet, setSheet] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const framesRef = useRef<Frame[]>([]);
  framesRef.current = frames;

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (sheet) URL.revokeObjectURL(sheet.url); }, [sheet]);
  useEffect(() => () => { framesRef.current.forEach((f) => URL.revokeObjectURL(f.url)); }, []);

  const base = file ? file.name.replace(/\.[^.]+$/, '') : 'video';

  const pick = (f: File) => {
    setFile(f); setSheet(null);
    frames.forEach((fr) => URL.revokeObjectURL(fr.url));
    setFrames([]);
    setSrc(URL.createObjectURL(f));
  };

  const grab = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) { toast.error('Wait for the video to load'); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const at = v.currentTime;
    c.toBlob((blob) => {
      if (!blob) { toast.error('Could not capture this frame'); return; }
      setFrames((prev) => [{ url: URL.createObjectURL(blob), blob, at }, ...prev]);
    }, imgFormat === 'png' ? 'image/png' : 'image/jpeg', 0.92);
  };

  const step = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
  };

  const removeFrame = (i: number) => setFrames((prev) => {
    URL.revokeObjectURL(prev[i].url);
    return prev.filter((_, j) => j !== i);
  });

  const makeSheet = async () => {
    if (!file) return;
    setBusy(true); setSheet(null);
    try {
      const blob = await buildSheet(src, Number(cols), Number(rows), (i, n) => setStep_(`Frame ${i + 1} of ${n}…`));
      setSheet({ url: URL.createObjectURL(blob), blob, name: `${base}_contact_sheet.jpg` });
      toast.success('Contact sheet ready');
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    } finally {
      setBusy(false); setStep_('');
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={LayoutGrid} color={ACCENT} title="Frame Extractor" sub="Save any single frame as an image, or get a contact sheet of evenly spaced frames. Runs entirely in your browser." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>

      {file && (
        <Chips value={mode} onChange={setMode} color={ACCENT} options={[
          { v: 'single', label: 'Single frames' }, { v: 'contact', label: 'Contact sheet' },
        ]} />
      )}

      {src && mode === 'single' && (
        <div className="space-y-3">
          <video ref={videoRef} src={src} controls playsInline className="w-full max-h-80 rounded-lg bg-black" aria-label="Video preview" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => step(-1 / 25)} className="px-3 py-1.5 text-xs rounded-lg bg-muted text-foreground/80 hover:bg-muted" aria-label="Back one frame">◀ Frame</button>
            <button type="button" onClick={() => step(1 / 25)} className="px-3 py-1.5 text-xs rounded-lg bg-muted text-foreground/80 hover:bg-muted" aria-label="Forward one frame">Frame ▶</button>
            <div className="ml-auto">
              <Chips value={imgFormat} onChange={setImgFormat} color={ACCENT} options={[{ v: 'jpg', label: 'JPG' }, { v: 'png', label: 'PNG' }]} />
            </div>
          </div>
          <ActionButton onClick={grab} color={ACCENT}><Camera className="h-4 w-4" />Grab this frame</ActionButton>

          {frames.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {frames.map((f, i) => (
                <div key={f.url} className="rounded-lg border border-border bg-muted/50 p-2 space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={`Frame at ${fmt(f.at)}`} className="w-full rounded" />
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs text-muted-foreground">{fmt(f.at)}</span>
                    <div className="flex gap-1">
                      <button onClick={() => downloadBlob(f.blob, `${base}_${f.at.toFixed(2).replace('.', '-')}s.${f.blob.type === 'image/png' ? 'png' : 'jpg'}`)} className="p-1.5 rounded bg-muted text-foreground/80 hover:bg-muted" aria-label={`Download frame at ${fmt(f.at)}`}>
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => removeFrame(i)} className="p-1.5 rounded bg-muted text-muted-foreground hover:bg-muted" aria-label={`Remove frame at ${fmt(f.at)}`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {file && mode === 'contact' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Columns</p>
              <Chips value={cols} onChange={setCols} color={ACCENT} options={COLS.map((v) => ({ v, label: v }))} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Rows</p>
              <Chips value={rows} onChange={setRows} color={ACCENT} options={ROWS.map((v) => ({ v, label: v }))} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{Number(cols) * Number(rows)} frames, evenly spaced through the whole video.</p>
          <ActionButton onClick={makeSheet} busy={busy} busyText={step_ || 'Building contact sheet…'} color={ACCENT}>
            <LayoutGrid className="h-4 w-4" />Make contact sheet
          </ActionButton>
          {sheet && (
            <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sheet.url} alt="Contact sheet" className="w-full rounded" />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">{formatBytes(sheet.blob.size)}</p>
                <button onClick={() => downloadBlob(sheet.blob, sheet.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
                  <Download className="h-4 w-4" />Download
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
