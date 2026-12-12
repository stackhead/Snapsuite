'use client';

import { useEffect, useState } from 'react';
import { Gauge, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#f59e0b';
type Target = '-14' | '-16' | '-23';

const TARGETS: { v: Target; label: string; hint: string }[] = [
  { v: '-14', label: 'Social · -14 LUFS', hint: 'YouTube, Instagram, TikTok, Spotify' },
  { v: '-16', label: 'Podcast · -16 LUFS', hint: 'Apple Podcasts and most podcast apps' },
  { v: '-23', label: 'Broadcast · -23 LUFS', hint: 'TV / EBU R128 delivery' },
];

export function AudioNormalizer() {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<Target>('-14');
  const [format, setFormat] = useState<'mp3' | 'wav'>('mp3');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const isVideo = !!file && (file.type.startsWith('video/') || /\.(mp4|mov|m4v|mkv|webm|avi)$/i.test(file.name));

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('op', 'normalize');
      form.append('target', target);
      form.append('format', format);
      const blob = await postForBlob('/api/media', form);
      const ext = blob.type.includes('webm') ? 'webm' : blob.type.includes('mp4') ? 'mp4' : blob.type.includes('wav') ? 'wav' : 'mp3';
      const name = `${file.name.replace(/\.[^.]+$/, '')}_normalized.${ext}`;
      setResult({ url: URL.createObjectURL(blob), blob, name });
      toast.success(`Normalised to ${target} LUFS`);
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const isVideoResult = !!result && result.blob.type.startsWith('video/');

  return (
    <div className="space-y-5">
      <ToolHeader icon={Gauge} color={ACCENT} title="Audio Normalizer" sub="Make audio the right loudness for social, podcasts or broadcast. Videos keep their picture untouched." />

      <DropZone accept="audio/*,video/*" label="Upload audio or video" color={ACCENT} onFiles={(f) => { setFile(f[0]); setResult(null); }}>
        {file ? <p className="text-sm text-foreground/80 break-all">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>

      {file && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Loudness target</p>
            <Chips value={target} onChange={setTarget} color={ACCENT} options={TARGETS.map(({ v, label }) => ({ v, label }))} />
            <p className="text-xs text-muted-foreground">{TARGETS.find((t) => t.v === target)?.hint}</p>
          </div>

          {isVideo ? (
            <p className="text-xs text-muted-foreground">Video detected: the picture is copied as-is, only the sound is adjusted.</p>
          ) : (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Output format</p>
              <Chips value={format} onChange={setFormat} color={ACCENT} options={[
                { v: 'mp3', label: 'MP3' }, { v: 'wav', label: 'WAV' },
              ]} />
            </div>
          )}

          <ActionButton onClick={run} busy={busy} busyText="Measuring and normalising…" color={ACCENT}>
            <Gauge className="h-4 w-4" />Normalise
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          {isVideoResult
            ? <video src={result.url} controls className="w-full max-h-80 rounded bg-black" aria-label="Normalised video" />
            : <audio src={result.url} controls className="w-full" aria-label="Normalised audio" />}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · {target} LUFS, peaks under -1.5 dBTP</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white shrink-0" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
