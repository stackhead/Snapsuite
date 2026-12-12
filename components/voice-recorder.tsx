'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, ActionButton, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#8b5cf6';
type State = 'idle' | 'recording' | 'paused';
type Take = { id: number; url: string; blob: Blob; ms: number; name: string };

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4'];
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function VoiceRecorder() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [state, setState] = useState<State>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timeRef = useRef({ acc: 0, since: 0 });
  const takesRef = useRef<Take[]>([]);
  const counter = useRef(0);
  takesRef.current = takes;

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined');
  }, []);

  const cleanup = () => {
    cancelAnimationFrame(rafRef.current);
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  };

  useEffect(() => () => {
    if (recRef.current && recRef.current.state !== 'inactive') {
      recRef.current.onstop = null;
      recRef.current.stop();
    }
    cleanup();
    takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
  }, []);

  const now = () => timeRef.current.acc + (timeRef.current.since ? Date.now() - timeRef.current.since : 0);

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e: any) {
      toast.error(e?.name === 'NotAllowedError' ? 'Microphone access was blocked — allow it in the address bar' : (e?.message || 'No microphone found'));
      return;
    }
    streamRef.current = stream;

    // level meter
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const loop = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      const db = 20 * Math.log10(rms || 1e-8);
      setLevel(Math.max(0, Math.min(1, (db + 60) / 60)));
      rafRef.current = requestAnimationFrame(loop);
    };
    loop();

    const mimeType = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch (e: any) {
      cleanup();
      toast.error(e?.message || 'This browser cannot record audio');
      return;
    }
    chunksRef.current = [];
    rec.ondataavailable = (ev) => { if (ev.data.size) chunksRef.current.push(ev.data); };
    rec.onstop = () => {
      const type = rec.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type });
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const ms = now();
      counter.current += 1;
      if (blob.size) {
        setTakes((prev) => [{ id: counter.current, url: URL.createObjectURL(blob), blob, ms, name: `voice-take-${counter.current}.${ext}` }, ...prev]);
      }
      cleanup();
      setState('idle');
    };
    rec.start(500);
    recRef.current = rec;
    timeRef.current = { acc: 0, since: Date.now() };
    setElapsed(0);
    tickRef.current = setInterval(() => setElapsed(now()), 200);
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

  const stop = () => {
    if (recRef.current && recRef.current.state !== 'inactive') {
      timeRef.current = { acc: now(), since: 0 };
      recRef.current.stop();
    }
  };

  const remove = (id: number) => setTakes((prev) => {
    const t = prev.find((x) => x.id === id);
    if (t) URL.revokeObjectURL(t.url);
    return prev.filter((x) => x.id !== id);
  });

  return (
    <div className="space-y-5">
      <ToolHeader icon={Mic} color={ACCENT} title="Voice Recorder" sub="Record voice notes and takes from your mic, then play them back or download. Stays in your browser." />

      {supported === false && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200" role="alert">
          This browser can’t record from the microphone. Try a recent Chrome, Edge, Firefox or Safari — and make sure the page is opened over https or localhost.
        </div>
      )}

      {supported && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
            <div className="flex items-center justify-center gap-2" aria-live="polite">
              <span className={`h-2.5 w-2.5 rounded-full ${state === 'recording' ? 'bg-red-500 animate-pulse' : 'bg-gray-600'}`} />
              <span className="font-mono text-2xl text-foreground">{clock(elapsed)}</span>
              {state !== 'idle' && <span className="text-xs text-muted-foreground">{state === 'paused' ? 'Paused' : 'Recording'}</span>}
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
              <div className="h-full rounded-full transition-[width] duration-75" style={{ width: `${level * 100}%`, background: level > 0.92 ? '#ef4444' : `linear-gradient(90deg, ${ACCENT}, #22c55e)` }} />
            </div>
          </div>

          {state === 'idle' ? (
            <ActionButton onClick={start} color={ACCENT}><Mic className="h-4 w-4" />Record</ActionButton>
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

      {takes.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Takes ({takes.length})</p>
          {takes.map((t) => (
            <div key={t.id} className="rounded-xl border border-border bg-muted/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-foreground">Take {t.id} <span className="text-xs text-muted-foreground">· {clock(t.ms)} · {formatBytes(t.blob.size)}</span></p>
                <div className="flex gap-1">
                  <button onClick={() => downloadBlob(t.blob, t.name)} className="p-2 rounded-lg bg-muted text-foreground/80 hover:bg-muted" aria-label={`Download take ${t.id}`}>
                    <Download className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(t.id)} className="p-2 rounded-lg bg-muted text-muted-foreground hover:bg-muted" aria-label={`Delete take ${t.id}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <audio src={t.url} controls className="w-full" aria-label={`Play take ${t.id}`} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
