/**
 * Browser-side ffmpeg (ffmpeg.wasm), shared by the *-web tool components.
 *
 * - Single-thread core (@ffmpeg/core 0.12.10): no SharedArrayBuffer, so no COOP/COEP headers are needed.
 * - Core JS + wasm (~30 MB) are fetched lazily from jsDelivr on first use and cached by the browser.
 * - One singleton instance, one job at a time. Every job gets fresh virtual-FS names and removes
 *   every file it created when it finishes (or fails / is cancelled).
 * - The pure argument builders (`ffArgs`) are kept free of browser APIs so they can be tested in node.
 */
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import type { FFmpeg } from '@ffmpeg/ffmpeg';

export const CORE_VERSION = '0.12.10';
const CORE_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist`;

export const ENGINE_NOTE =
  'The first run downloads the ~30 MB video engine (ffmpeg, cached by your browser afterwards). Everything is processed on your device; your files are never uploaded.';

/** Files above this are risky: browser memory (wasm is 32-bit, ~2 GB) holds the input AND the output. */
export const SOFT_LIMIT = 500 * 1024 * 1024;
export const WARN_LIMIT = 1.5 * 1024 * 1024 * 1024;
export const HARD_LIMIT = 1.9 * 1024 * 1024 * 1024;

/** Message to show right after a file is picked (null = fine). */
export function sizeWarning(file: { size: number }): string | null {
  if (file.size > WARN_LIMIT) {
    return 'This file is over 1.5 GB. Your browser will probably run out of memory while processing it. Try a smaller or shorter file, or compress it first.';
  }
  if (file.size > SOFT_LIMIT) {
    return 'This is a big file. Processing happens in your browser memory, so it can be slow and may fail on phones or low-memory computers.';
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Pure helpers / argument builders (no browser APIs)
// ---------------------------------------------------------------------------------------------

/** "1:05", "00:01:05.5" or "65" -> seconds (NaN when unparsable) */
export function parseTime(v: string): number {
  const s = v.trim();
  if (!s || !/^[0-9:.]+$/.test(s)) return NaN;
  const parts = s.split(':');
  if (parts.length > 3) return NaN;
  return parts.reduce((acc, p) => acc * 60 + (parseFloat(p || '0') || 0), 0);
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Fixed-precision number string for filter args (never exponent notation). */
export const f3 = (n: number) => (Math.round(n * 1000) / 1000).toFixed(3);

const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'];

export type AudioFormat = 'mp3' | 'wav' | 'm4a';

const audioCodec = (format: AudioFormat, mp3Args: string[]) =>
  format === 'mp3' ? mp3Args : format === 'm4a' ? ['-c:a', 'aac', '-b:a', '192k'] : ['-c:a', 'pcm_s16le'];

export const ffArgs = {
  trim(i: string, o: string, start: number, end: number): string[] {
    return ['-ss', f3(start), '-t', f3(end - start), '-i', i, ...ENC, '-crf', '20', o];
  },
  compress(i: string, o: string, level: 'small' | 'medium' | 'high', maxSide = 1080): string[] {
    const crf = level === 'small' ? '32' : level === 'high' ? '23' : '27';
    return ['-i', i, '-vf', `scale='if(gt(iw,ih),min(${maxSide},iw),-2)':'if(gt(iw,ih),-2,min(${maxSide},ih))'`,
      ...ENC, '-crf', crf, '-b:a', '96k', o];
  },
  vertical(i: string, o: string, mode: 'blur' | 'crop'): string[] {
    const vf = mode === 'crop'
      ? 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1'
      : '[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1';
    return ['-i', i, mode === 'crop' ? '-vf' : '-filter_complex', vf, ...ENC, '-crf', '20', o];
  },
  mute(i: string, o: string): string[] {
    return ['-i', i, '-c:v', 'copy', '-an', o];
  },
  muteReencode(i: string, o: string): string[] {
    return ['-i', i, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', '20', '-an', '-movflags', '+faststart', o];
  },
  audioTrim(i: string, o: string, start: number, end: number, fadeIn: number, fadeOut: number, format: AudioFormat): string[] {
    const clip = end - start;
    if (fadeIn + fadeOut > clip) { const k = clip / (fadeIn + fadeOut); fadeIn *= k; fadeOut *= k; }
    const filters: string[] = [];
    if (fadeIn > 0.01) filters.push(`afade=t=in:st=0:d=${f3(fadeIn)}`);
    if (fadeOut > 0.01) filters.push(`afade=t=out:st=${f3(clip - fadeOut)}:d=${f3(fadeOut)}`);
    return ['-ss', f3(start), '-t', f3(clip), '-i', i, '-map', '0:a:0', '-vn',
      ...(filters.length ? ['-af', filters.join(',')] : []), ...audioCodec(format, ['-c:a', 'libmp3lame', '-q:a', '2']), o];
  },
  loudMeasure(i: string, target: number): string[] {
    return ['-hide_banner', '-i', i, '-map', '0:a:0', '-vn',
      '-af', `loudnorm=I=${target}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-'];
  },
  /** The filter string for the second (or only) loudnorm pass. */
  loudFilter(target: number, m: Record<string, number> | null): string {
    return m
      ? `loudnorm=I=${target}:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
      : `loudnorm=I=${target}:TP=-1.5:LRA=11`;
  },
  normalizeAudio(i: string, o: string, loud: string, format: AudioFormat): string[] {
    return ['-i', i, '-map', '0:a:0', '-vn', '-af', loud, '-ar', '48000',
      ...audioCodec(format, ['-c:a', 'libmp3lame', '-b:a', '192k']), o];
  },
  /** Video: picture copied untouched, audio normalised. */
  normalizeVideoCopy(i: string, o: string, loud: string, webm: boolean): string[] {
    const audio = webm ? ['-c:a', 'libopus', '-b:a', '160k'] : ['-c:a', 'aac', '-b:a', '192k'];
    return ['-i', i, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', '-af', loud, '-ar', '48000', ...audio,
      ...(webm ? [] : ['-movflags', '+faststart']), o];
  },
  normalizeVideoReencode(i: string, o: string, loud: string, webm: boolean): string[] {
    // VP9 encoding crashes in the single-thread core (memory access out of bounds), so WebM uses VP8
    const venc = webm ? ['-c:v', 'libvpx', '-crf', '10', '-b:v', '2M']
      : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'];
    const audio = webm ? ['-c:a', 'libopus', '-b:a', '160k'] : ['-c:a', 'aac', '-b:a', '192k'];
    return ['-i', i, '-map', '0:v:0', '-map', '0:a:0', ...venc, '-af', loud, '-ar', '48000', ...audio,
      ...(webm ? [] : ['-movflags', '+faststart']), o];
  },
  gif(i: string, o: string, start: number, dur: number, width: number, fps: number): string[] {
    return ['-ss', f3(start), '-t', f3(dur), '-i', i, '-filter_complex',
      `[0:v:0]fps=${fps},scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      '-loop', '0', o];
  },
  /** Contact sheet with the tile filter (the UI uses a canvas grid; kept for tests / alternative use). */
  contact(i: string, o: string, duration: number, cols: number, rows: number): string[] {
    const n = cols * rows;
    const tileW = Math.max(160, Math.floor(1920 / cols / 2) * 2);
    return ['-ss', f3(duration / n / 2), '-i', i, '-map', '0:v:0',
      '-vf', `fps=${n}/${f3(duration)},scale=${tileW}:-2,tile=${cols}x${rows}:padding=6:margin=6:color=0x111827`,
      '-frames:v', '1', '-q:v', '3', o];
  },
};

/** Extract loudnorm's measured values from the first-pass log. */
export function parseLoudnorm(log: string): Record<string, number> | null {
  const m = log.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const out: Record<string, number> = {};
    for (const k of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset']) {
      const n = parseFloat(j[k]);
      if (!Number.isFinite(n)) return null; // e.g. "-inf" for silence
      out[k] = n;
    }
    return out;
  } catch {
    return null;
  }
}

/** Duration + streams from the text ffmpeg prints for `-i file` (no output). */
export function parseProbe(log: string): { duration: number; hasVideo: boolean; hasAudio: boolean } {
  let duration = 0;
  const d = log.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (d) duration = +d[1] * 3600 + +d[2] * 60 + parseFloat(d[3]);
  let hasVideo = false, hasAudio = false;
  for (const line of log.split('\n')) {
    if (!/Stream #\d+:\d+/.test(line)) continue;
    if (/: Audio:/.test(line)) hasAudio = true;
    if (/: Video:/.test(line) && !/attached pic/.test(line)) hasVideo = true;
  }
  return { duration, hasVideo, hasAudio };
}

// ---------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------

export class FfmpegWebError extends Error {}
const CANCELLED = 'Cancelled';
export const isCancelled = (e: unknown) => e instanceof Error && e.message === CANCELLED;

const OOM_RE = /memory access out of bounds|cannot enlarge memory|out of memory|allocation failed|array buffer allocation|invalid typed array length|RangeError|oom|abort\(/i;

export function friendlyError(e: unknown): string {
  if (e instanceof FfmpegWebError) return e.message;
  const msg = e instanceof Error ? e.message : String(e ?? '');
  if (/terminated|ERROR_TERMINATED/i.test(msg)) return CANCELLED;
  if (OOM_RE.test(msg)) {
    return 'Your browser ran out of memory processing this file. Try a smaller or shorter file (under ~1 GB works best), close other tabs, and try again.';
  }
  if (/failed to (fetch|load)|networkerror|load failed|importscripts|import failure|failed to import/i.test(msg)) {
    return 'Could not download the video engine (needs internet on the first run). Check your connection and try again.';
  }
  return msg || 'Something went wrong';
}

/** Pick the useful part of an ffmpeg log for a failed run. */
function explainFailure(log: string): string {
  if (/Invalid data found when processing input|moov atom not found/i.test(log)) {
    return 'This file could not be read as media (unsupported format or damaged file).';
  }
  if (/Stream map '.*' matches no streams|Stream specifier ':a' .* matches no streams|does not contain any stream/i.test(log)) {
    return 'This file does not have the audio/video track this tool needs.';
  }
  if (/Unknown encoder|Encoder .* not found/i.test(log)) {
    return 'This browser engine does not include the encoder needed for that format. Pick a different output format.';
  }
  if (OOM_RE.test(log)) return friendlyError(new Error('memory access out of bounds'));
  const lines = log.split('\n').map((l) => l.trim()).filter((l) => l && !/^(frame|size|video:|\[?out#|Stream mapping|Press)/i.test(l));
  const tail = lines.slice(-3).join(' · ');
  return tail ? `ffmpeg failed: ${tail}` : 'ffmpeg failed to process this file.';
}

// ---------------------------------------------------------------------------------------------
// Engine (browser only)
// ---------------------------------------------------------------------------------------------

export type ProgressInfo = { stage: 'loading' | 'running'; ratio: number | null };
type Listener = (p: ProgressInfo) => void;
const listeners = new Set<Listener>();
const emit = (p: ProgressInfo) => listeners.forEach((l) => l(p));
export function onProgress(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

let instance: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;
let busy = false;
let cancelled = false;
let logSink: ((line: string) => void) | null = null;

/** Download a file with progress and return a blob: URL (own helper; @ffmpeg/util's re-reads the body stream). */
async function blobUrlFrom(url: string, type: string, onProg: (e: { total: number; received: number }) => void): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download the engine (${res.status}). Check your connection and try again.`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body?.getReader();
  if (!reader) return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type }));
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); received += value.length;
    onProg({ total, received });
  }
  return URL.createObjectURL(new Blob(chunks as BlobPart[], { type }));
}

async function loadWith(flavor: 'umd' | 'esm'): Promise<FFmpeg> {
  const { FFmpeg: FFmpegClass } = await import('@ffmpeg/ffmpeg');
  const base = `${CORE_BASE}/${flavor}`;
  let loaded = 0, total = 0;
  const bump = (kind: 'js' | 'wasm') => (e: { total: number; received: number }) => {
    if (kind === 'wasm') { loaded = e.received; total = e.total; }
    emit({ stage: 'loading', ratio: total > 0 ? Math.min(0.99, loaded / total) : null });
  };
  emit({ stage: 'loading', ratio: null });
  const [coreURL, wasmURL] = await Promise.all([
    blobUrlFrom(`${base}/ffmpeg-core.js`, 'text/javascript', bump('js')),
    blobUrlFrom(`${base}/ffmpeg-core.wasm`, 'application/wasm', bump('wasm')),
  ]);
  const ff = new FFmpegClass();
  ff.on('log', ({ message }) => { if (logSink) logSink(message); });
  ff.on('progress', ({ progress }) => {
    emit({ stage: 'running', ratio: Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : null });
  });
  try {
    await ff.load({ coreURL, wasmURL });
  } catch (e) {
    ff.terminate();
    throw e;
  } finally {
    // the worker has already evaluated the blobs; free them
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(wasmURL);
  }
  return ff;
}

/** Load (once) and return the shared single-thread ffmpeg instance. */
export function loadEngine(): Promise<FFmpeg> {
  if (instance) return Promise.resolve(instance);
  if (!loading) {
    loading = (async () => {
      try {
        // The UMD core works inside webpack-built workers; fall back to ESM for module workers.
        try { instance = await loadWith('umd'); } catch (e) {
          if (cancelled) throw e;
          instance = await loadWith('esm');
        }
        return instance;
      } finally {
        loading = null;
      }
    })();
  }
  return loading;
}

/** Stop the running job (if any) and free the engine's memory. The next job reloads it from cache. */
export function cancel() {
  cancelled = true;
  if (instance) { try { instance.terminate(); } catch { /* ignore */ } }
  instance = null;
  loading = null;
  logSink = null;
}

const MIME: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
  gif: 'image/gif', jpg: 'image/jpeg', png: 'image/png',
};

export type JobCtx = {
  /** virtual-FS names of the inputs, in order */
  inputs: string[];
  /** reserve a unique output name with this extension (removed automatically after the job) */
  out: (ext: string) => string;
  /** run ffmpeg; resolves with exit code and the log text of just this run */
  exec: (args: string[]) => Promise<{ code: number; log: string }>;
  /** read an output file as a Blob and delete it from the virtual FS immediately */
  take: (name: string) => Promise<Blob>;
  /** like exec but throws a friendly error on a non-zero exit code */
  must: (args: string[]) => Promise<string>;
};

let seq = 0;

/**
 * Run a job: writes the input files into the virtual FS under fresh names, calls `fn`, then removes
 * every file that was written or reserved - whatever happens.
 */
export async function withFiles<T>(files: (File | Blob)[], fn: (ctx: JobCtx) => Promise<T>): Promise<T> {
  if (typeof window === 'undefined') throw new FfmpegWebError('Video processing only works in the browser.');
  if (busy) throw new FfmpegWebError('Another job is still running. Wait for it to finish (or cancel it).');
  for (const f of files) {
    if (f.size > HARD_LIMIT) throw new FfmpegWebError('This file is too large for in-browser processing (limit about 1.9 GB). Try a smaller file.');
  }
  busy = true; cancelled = false;
  const id = ++seq;
  const created: string[] = [];
  let ff: FFmpeg | null = null;
  try {
    ff = await loadEngine();
    const { fetchFile } = await import('@ffmpeg/util');
    const names: string[] = [];
    for (let k = 0; k < files.length; k++) {
      const f = files[k];
      const ext = f instanceof File ? (f.name.match(/\.([A-Za-z0-9]{1,5})$/)?.[1] || 'bin').toLowerCase() : 'bin';
      const name = `j${id}_in${k}.${ext}`;
      // fetchFile gives a fresh Uint8Array; writeFile transfers it to the worker, so no second JS copy is kept
      await ff.writeFile(name, await fetchFile(f));
      created.push(name); names.push(name);
    }
    const live = ff;
    let n = 0;
    const exec = async (args: string[]) => {
      let lines: string[] = [];
      logSink = (l) => { lines.push(l); if (lines.length > 400) lines = lines.slice(-200); };
      emit({ stage: 'running', ratio: 0 });
      try {
        const code = await live.exec(args);
        return { code, log: lines.join('\n') };
      } finally { logSink = null; }
    };
    const ctx: JobCtx = {
      inputs: names,
      out: (ext) => { const name = `j${id}_out${n++}.${ext}`; created.push(name); return name; },
      exec,
      must: async (args) => {
        const r = await exec(args);
        if (r.code !== 0) throw new FfmpegWebError(explainFailure(r.log));
        return r.log;
      },
      take: async (name) => {
        const data = (await live.readFile(name)) as Uint8Array;
        try { await live.deleteFile(name); } catch { /* ignore */ }
        created.splice(created.indexOf(name), 1);
        const ext = name.split('.').pop() || '';
        return new Blob([data as BlobPart], { type: MIME[ext] || 'application/octet-stream' });
      },
    };
    return await fn(ctx);
  } catch (e) {
    // an unexpected throw from the wasm side (e.g. out of memory) leaves the engine unusable: start fresh next time
    if (!(e instanceof FfmpegWebError) && !cancelled) {
      const dead = instance; instance = null;
      if (dead) { try { dead.terminate(); } catch { /* ignore */ } }
    }
    throw new FfmpegWebError(cancelled ? CANCELLED : friendlyError(e));
  } finally {
    const live = instance;
    if (live) { for (const name of created) { try { await live.deleteFile(name); } catch { /* already gone */ } } }
    logSink = null;
    busy = false;
  }
}

/**
 * Convenience: `args(io)` builds the ffmpeg command from the virtual names; returns the output blobs.
 * Inputs are written first and everything is deleted afterwards.
 */
export async function run(
  args: string[] | ((io: { in: string[]; out: string[] }) => string[]),
  inputs: (File | Blob)[],
  outputExts: string[],
): Promise<Blob[]> {
  return withFiles(inputs, async (ctx) => {
    const outs = outputExts.map((e) => ctx.out(e));
    await ctx.must(typeof args === 'function' ? args({ in: ctx.inputs, out: outs }) : args);
    const blobs: Blob[] = [];
    for (const o of outs) blobs.push(await ctx.take(o));
    return blobs;
  });
}

/** Duration / stream info for a file via ffmpeg itself (no ffprobe needed). */
export async function probe(file: File | Blob) {
  return withFiles([file], async (ctx) => {
    const r = await ctx.exec(['-hide_banner', '-i', ctx.inputs[0]]); // exits non-zero (no output) but prints the info
    return parseProbe(r.log);
  });
}

// ---------------------------------------------------------------------------------------------
// React helpers
// ---------------------------------------------------------------------------------------------

/** Tracks a running ffmpeg job: busy flag, stage, progress; cancels on unmount. */
export function useFfmpegJob() {
  const [busy_, setBusy] = useState(false);
  const [info, setInfo] = useState<ProgressInfo | null>(null);
  const activeRef = useRef(false);

  useEffect(() => {
    const off = onProgress((p) => { if (activeRef.current) setInfo(p); });
    return () => { off(); if (activeRef.current) cancel(); };
  }, []);

  const start = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    activeRef.current = true;
    setBusy(true); setInfo(null);
    try {
      return await fn();
    } finally {
      activeRef.current = false;
      setBusy(false); setInfo(null);
    }
  }, []);

  return { busy: busy_, info, start, cancel };
}

/** Engine note + progress bar + cancel button (no JSX in this .ts file, hence createElement). */
export function JobStatus({ busy: isBusy, info, onCancel }: { busy: boolean; info: ProgressInfo | null; onCancel?: () => void }) {
  const pct = info?.ratio != null ? Math.round(info.ratio * 100) : null;
  const label = !isBusy ? null
    : info?.stage === 'loading' ? `Downloading the video engine${pct != null ? ` ${pct}%` : '…'}`
      : `Processing${pct != null && pct > 0 ? ` ${pct}%` : '…'}`;
  return createElement('div', { className: 'space-y-2' },
    createElement('p', { className: 'text-xs text-muted-foreground' }, ENGINE_NOTE),
    isBusy && createElement('div', { className: 'space-y-1', role: 'status' },
      createElement('div', { className: 'flex items-center justify-between text-xs text-foreground/80' },
        createElement('span', null, label),
        onCancel && createElement('button', { type: 'button', onClick: onCancel, className: 'px-2 py-0.5 rounded bg-muted text-foreground/80 hover:bg-muted' }, 'Cancel')),
      createElement('div', { className: 'h-1.5 rounded bg-muted overflow-hidden' },
        createElement('div', {
          className: `h-full bg-primary transition-all ${pct == null ? 'animate-pulse w-1/3' : ''}`,
          style: pct == null ? undefined : { width: `${pct}%` },
        }))));
}

/** Warning box for oversized files. */
export function SizeWarning({ file }: { file: { size: number } | null }) {
  const w = file ? sizeWarning(file) : null;
  if (!w) return null;
  return createElement('p', { className: 'text-xs rounded-lg border border-amber-300 bg-amber-50 text-amber-800 px-3 py-2', role: 'alert' }, w);
}
