'use client';

import { useEffect, useRef, useState } from 'react';
import { ScreenShare, Square, Pause, Play, Download, Circle } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, ActionButton, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#f97316';
type State = 'idle' | 'recording' | 'paused';

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function pickMime(): string {
  const options = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function ScreenRecorder() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [withMic, setWithMic] = useState(true);
  const [withSystem, setWithSystem] = useState(true);
  const [state, setState] = useState<State>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string } | null>(null);

  const previewRef = useRef<HTMLVideoElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const ctxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeRef = useRef({ acc: 0, since: 0 });
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSupported(
      typeof window !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== 'undefined',
    );
  }, []);

  const cleanup = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streamsRef.current = [];
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    if (previewRef.current) previewRef.current.srcObject = null;
  };

  useEffect(() => () => {
    if (recRef.current && recRef.current.state !== 'inactive') {
      recRef.current.onstop = null;
      recRef.current.stop();
    }
    cleanup();
  }, []);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const now = () => timeRef.current.acc + (timeRef.current.since ? Date.now() - timeRef.current.since : 0);

  const start = async () => {
    setResult(null);
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: withSystem });
    } catch (e: any) {
      if (e?.name !== 'NotAllowedError') toast.error(e?.message || 'Could not start screen capture');
      return;
    }
    streamsRef.current = [display];

    let mic: MediaStream | null = null;
    if (withMic) {
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        streamsRef.current.push(mic);
      } catch {
        toast.warning('Microphone blocked — recording without it');
      }
    }

    const tracks: MediaStreamTrack[] = [...display.getVideoTracks()];
    const audioSources = [display, mic].filter((s): s is MediaStream => !!s && s.getAudioTracks().length > 0);
    if (audioSources.length) {
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const dest = ctx.createMediaStreamDestination();
      audioSources.forEach((s) => ctx.createMediaStreamSource(s).connect(dest));
      tracks.push(...dest.stream.getAudioTracks());
    }

    const mixed = new MediaStream(tracks);
    const mimeType = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(mixed, mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : undefined);
    } catch (e: any) {
      cleanup();
      toast.error(e?.message || 'This browser cannot record the screen');
      return;
    }
    chunksRef.current = [];
    rec.ondataavailable = (ev) => { if (ev.data.size) chunksRef.current.push(ev.data); };
    rec.onstop = () => {
      const type = rec.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      if (blob.size) setResult({ url: URL.createObjectURL(blob), blob, name: `screen-recording-${stamp}.${ext}` });
      cleanup();
      setState('idle');
    };
    // user pressed the browser's own "Stop sharing" button
    display.getVideoTracks()[0]?.addEventListener('ended', () => { if (rec.state !== 'inactive') rec.stop(); });

    if (previewRef.current) previewRef.current.srcObject = display;
    rec.start(1000);
    recRef.current = rec;
    timeRef.current = { acc: 0, since: Date.now() };
    setElapsed(0);
    tickRef.current = setInterval(() => setElapsed(now()), 250);
    setState('recording');
  };

  const pause = () => {
    const rec = recRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      timeRef.current = { acc: now(), since: 0 };
      setState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      timeRef.current.since = Date.now();
      setState('recording');
    }
  };

  const stop = () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); };

  return (
    <div className="space-y-5">
      <ToolHeader icon={ScreenShare} color={ACCENT} title="Screen Recorder" sub="Record your screen, a window or a tab — with your mic — straight from the browser. Nothing is uploaded." />

      {supported === false && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200" role="alert">
          This browser can’t record the screen. Use a recent Chrome, Edge or Firefox on a computer — phones and tablets don’t allow screen recording from web pages.
        </div>
      )}

      {supported && (
        <div className="space-y-4">
          {state === 'idle' && (
            <div className="space-y-2">
              <label className="flex items-center gap-3 text-sm text-foreground/80 cursor-pointer">
                <input type="checkbox" checked={withMic} onChange={(e) => setWithMic(e.target.checked)} className="h-4 w-4" style={{ accentColor: ACCENT }} />
                Record my microphone
              </label>
              <label className="flex items-center gap-3 text-sm text-foreground/80 cursor-pointer">
                <input type="checkbox" checked={withSystem} onChange={(e) => setWithSystem(e.target.checked)} className="h-4 w-4" style={{ accentColor: ACCENT }} />
                Record tab / system sound (when the browser offers it)
              </label>
            </div>
          )}

          <div className={state === 'idle' ? 'hidden' : 'space-y-3'}>
            <video ref={previewRef} autoPlay muted playsInline className="w-full max-h-80 rounded-lg bg-black" aria-label="Live preview" />
            <div className="flex items-center justify-center gap-2 text-foreground" aria-live="polite">
              <Circle className={`h-3 w-3 ${state === 'recording' ? 'animate-pulse' : ''}`} fill={state === 'recording' ? '#ef4444' : '#6b7280'} stroke="none" />
              <span className="font-mono text-lg">{clock(elapsed)}</span>
              <span className="text-xs text-muted-foreground">{state === 'paused' ? 'Paused' : 'Recording'}</span>
            </div>
          </div>

          {state === 'idle' ? (
            <ActionButton onClick={start} color={ACCENT}><ScreenShare className="h-4 w-4" />Choose what to record</ActionButton>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button onClick={pause} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium bg-muted text-foreground hover:bg-muted">
                {state === 'paused' ? <><Play className="h-4 w-4" />Resume</> : <><Pause className="h-4 w-4" />Pause</>}
              </button>
              <button onClick={stop} className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-500">
                <Square className="h-4 w-4" />Stop
              </button>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <video src={result.url} controls playsInline className="w-full max-h-80 rounded bg-black" aria-label="Recording" />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · {result.name.endsWith('mp4') ? 'MP4' : 'WebM'}</p>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
