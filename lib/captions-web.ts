// Browser-side captions: audio decode -> Whisper (Web Worker) -> burn-in with ffmpeg.wasm. Client only.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type Lang = 'urdu' | 'english' | 'hindi' | 'auto';
export type WhisperSize = 'tiny' | 'base' | 'small';
export interface Cue { start: number; end: number; text: string }

export interface Progress { stage: string; progress: number; detail?: string }
export type OnProgress = (p: Progress) => void;

// ---------------------------------------------------------------- ffmpeg.wasm (own lazy loader)

const CORE_BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';
let ffmpegP: Promise<any> | null = null;

async function getFFmpeg(onProgress?: OnProgress): Promise<any> {
  if (!ffmpegP) {
    ffmpegP = (async () => {
      const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')]);
      const ff = new FFmpeg();
      onProgress?.({ stage: 'engine', progress: 0, detail: 'Downloading video engine (~32 MB, cached after first time)' });
      const [coreURL, wasmURL] = await Promise.all([
        toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
        toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
      ]);
      await ff.load({ coreURL, wasmURL });
      return ff;
    })().catch((e) => { ffmpegP = null; throw e; });
  }
  return ffmpegP;
}

/** Run one ffmpeg command, return captured log lines. Throws with the log tail on non-zero exit. */
async function exec(ff: any, args: string[], onRatio?: (r: number) => void): Promise<string> {
  const lines: string[] = [];
  const onLog = ({ message }: any) => { lines.push(message); if (lines.length > 200) lines.shift(); };
  const onProg = ({ progress }: any) => { if (onRatio && isFinite(progress)) onRatio(Math.max(0, Math.min(1, progress))); };
  ff.on('log', onLog);
  ff.on('progress', onProg);
  try {
    const code = await ff.exec(args);
    if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${lines.slice(-6).join(' | ')}`);
    return lines.join('\n');
  } finally {
    ff.off('log', onLog);
    ff.off('progress', onProg);
  }
}

async function safeDelete(ff: any, name: string) { try { await ff.deleteFile(name); } catch { /* ignore */ } }

// ---------------------------------------------------------------- 1. decode to 16 kHz mono PCM

const WEBAUDIO_MAX_BYTES = 150 * 1024 * 1024; // beyond this, decodeAudioData would hold GBs of float PCM

/** Decode any audio/video file into 16 kHz mono Float32 PCM (what Whisper wants). */
export async function decodeTo16kMono(file: File, onProgress?: OnProgress): Promise<Float32Array> {
  onProgress?.({ stage: 'decode-audio', progress: 0, detail: 'Reading audio' });
  if (file.size <= WEBAUDIO_MAX_BYTES) {
    try {
      const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ac = new AC();
      try {
        const buf = await ac.decodeAudioData(await file.arrayBuffer());
        const frames = Math.max(1, Math.ceil(buf.duration * 16000));
        const off = new OfflineAudioContext(1, frames, 16000);
        const src = off.createBufferSource();
        src.buffer = buf;
        src.connect(off.destination); // channel mix-down to mono is automatic
        src.start();
        const rendered = await off.startRendering();
        return rendered.getChannelData(0).slice();
      } finally {
        ac.close().catch(() => {});
      }
    } catch (e) {
      console.warn('[captions] WebAudio decode failed, using ffmpeg.wasm', e);
    }
  }
  return decodeWithFFmpeg(file, onProgress);
}

async function decodeWithFFmpeg(file: File, onProgress?: OnProgress): Promise<Float32Array> {
  const ff = await getFFmpeg(onProgress);
  const { fetchFile } = await import('@ffmpeg/util');
  onProgress?.({ stage: 'decode-audio', progress: 10, detail: 'Extracting audio' });
  const inName = 'in_audio.' + (file.name.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5);
  await ff.writeFile(inName, await fetchFile(file));
  try {
    await exec(ff, ['-i', inName, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'audio16k.pcm'],
      (r) => onProgress?.({ stage: 'decode-audio', progress: 10 + r * 90, detail: 'Extracting audio' }));
    const raw: Uint8Array = await ff.readFile('audio16k.pcm');
    const i16 = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 2));
    const out = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) out[i] = i16[i] / 32768;
    return out;
  } finally {
    await safeDelete(ff, inName);
    await safeDelete(ff, 'audio16k.pcm');
  }
}

// ---------------------------------------------------------------- 2. Whisper in a worker

let worker: Worker | null = null;
let seq = 0;

function getWorker(): Worker {
  if (!worker) worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

/** Free the worker (and the model memory it holds). */
export function terminateWhisper() {
  worker?.terminate();
  worker = null;
}

export const hasWebGPU = () => typeof navigator !== 'undefined' && !!(navigator as any).gpu;

/** Transcribe 16 kHz mono PCM fully in the browser. task "translate" gives English text from any language. */
export function transcribeWeb(
  pcm: Float32Array,
  opts: { model?: WhisperSize; language?: Lang; task?: 'transcribe' | 'translate'; onProgress?: OnProgress } = {},
): Promise<Cue[]> {
  const w = getWorker();
  const id = ++seq;
  const total = pcm.length / 16000;
  return new Promise<Cue[]>((resolve, reject) => {
    const cleanup = () => { w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); };
    const onMsg = (ev: MessageEvent) => {
      const m: any = ev.data;
      if (!m || m.id !== id) return;
      if (m.type === 'progress') {
        if (m.stage === 'download') {
          opts.onProgress?.({ stage: 'download', progress: m.progress, detail: `Downloading model ${m.mb.toFixed(0)} / ${m.totalMb.toFixed(0)} MB` });
        } else if (m.stage === 'init') {
          opts.onProgress?.({ stage: 'init', progress: 100, detail: 'Starting model' });
        } else {
          opts.onProgress?.({ stage: 'decode', progress: m.progress, detail: `Listening${m.device === 'webgpu' ? ' (GPU)' : ''}` });
        }
      } else if (m.type === 'done') {
        cleanup();
        resolve(chunksToCues(m.chunks, m.text, total));
      } else if (m.type === 'error') {
        cleanup();
        reject(new Error(m.message));
      }
    };
    const onErr = (e: ErrorEvent) => { cleanup(); worker = null; reject(new Error(e.message || 'Whisper worker crashed')); };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    // copy: keep caller's PCM usable (and not detached)
    const copy = pcm.slice();
    w.postMessage({ type: 'run', id, pcm: copy, model: opts.model || 'small', language: opts.language || 'urdu', task: opts.task || 'transcribe' }, [copy.buffer]);
  });
}

function chunksToCues(chunks: any[] | null, text: string, total: number): Cue[] {
  const list: any[] = chunks && chunks.length ? chunks : [{ timestamp: [0, total], text }];
  const cues: Cue[] = [];
  for (const c of list) {
    const t = String(c.text || '').trim();
    if (!t) continue;
    const start = Number(c.timestamp?.[0] ?? cues.at(-1)?.end ?? 0);
    const rawEnd = c.timestamp?.[1];
    // Whisper leaves the last timestamp null when audio ends mid-segment
    const end = rawEnd == null ? Math.min(total, start + 4) : Number(rawEnd);
    cues.push({ start, end: Math.max(end, start + 0.3), text: t });
  }
  return removeLoops(cues).filter((c) => c.text.trim());
}

// Whisper sometimes repeats one word many times ("um, um, um, ..."); collapse long runs.
function removeLoops(cues: Cue[]): Cue[] {
  return cues.map((c) => ({
    ...c,
    text: c.text.replace(/([\p{L}\p{N}]+)(?:[\s,.،۔!?؟-]+\1(?![\p{L}\p{N}])){3,}/gu, '$1').trim(),
  }));
}

/** Split long cues into short caption lines (good for reels). Timing is shared out by word count. */
export function splitCues(cues: Cue[], maxWords = 4): Cue[] {
  if (maxWords <= 0) return cues;
  const out: Cue[] = [];
  for (const c of cues) {
    const words = c.text.split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) { out.push(c); continue; }
    const groups: string[][] = [];
    for (let i = 0; i < words.length; i += maxWords) groups.push(words.slice(i, i + maxWords));
    const per = (c.end - c.start) / words.length;
    let t = c.start;
    for (const g of groups) {
      const end = t + per * g.length;
      out.push({ start: t, end, text: g.join(' ') });
      t = end;
    }
  }
  return out;
}

const ts = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

export function toSrt(cues: Cue[]): string {
  return cues.filter((c) => c.text.trim()).map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text.trim()}\n`).join('\n');
}

// ---------------------------------------------------------------- 3. burn captions (ffmpeg.wasm + libass)

// Static TTFs (libass here has no fontconfig, so fonts are loaded from a fontsdir in the virtual FS).
const FONT_BASE = 'https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io/fonts';
const FONTS = {
  arabic: { family: 'Noto Naskh Arabic', file: 'NotoNaskhArabic-Bold.ttf', url: `${FONT_BASE}/NotoNaskhArabic/hinted/ttf/NotoNaskhArabic-Bold.ttf` },
  latin: { family: 'Noto Sans', file: 'NotoSans-Bold.ttf', url: `${FONT_BASE}/NotoSans/hinted/ttf/NotoSans-Bold.ttf` },
  deva: { family: 'Noto Sans Devanagari', file: 'NotoSansDevanagari-Bold.ttf', url: `${FONT_BASE}/NotoSansDevanagari/hinted/ttf/NotoSansDevanagari-Bold.ttf` },
} as const;

const fontCache = new Map<string, Promise<Uint8Array>>();
function fetchFont(f: { url: string }): Promise<Uint8Array> {
  if (!fontCache.has(f.url)) {
    fontCache.set(f.url, fetch(f.url).then(async (r) => {
      if (!r.ok) throw new Error(`Font download failed (${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    }).catch((e) => { fontCache.delete(f.url); throw e; }));
  }
  return fontCache.get(f.url)!;
}

const assTime = (s: number) => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};

/**
 * Cues -> ASS. libass here has no fontconfig, so it cannot fall back between fonts by itself (Latin letters inside
 * an Urdu line would render as boxes). We switch to Noto Sans explicitly for Latin runs via {\fn}.
 * PlayRes 384x288 = what ffmpeg uses for SRT, so Fontsize/MarginV mean the same as in the server 'burn' op.
 */
export function toAss(cues: Cue[], o: { font: string; latinFont?: string; size: number; align: number; marginV: number }): string {
  const esc = (t: string) => t.replace(/\\/g, '/').replace(/[{}]/g, '').replace(/\r?\n/g, '\\N');
  const body = cues.filter((c) => c.text.trim()).map((c) => {
    let text = esc(c.text.trim());
    if (o.latinFont) text = text.replace(/[A-Za-z0-9]+(?:[ '’.,\-][A-Za-z0-9]+)*/g, (m) => `{\\fn${o.latinFont}}${m}{\\fn${o.font}}`);
    return `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Default,,0,0,0,,${text}`;
  });
  return [
    '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 384', 'PlayResY: 288', 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${o.font},${o.size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,1,${o.align},10,10,${o.marginV},1`,
    '', '[Events]', 'Format: Layer, Start, End, Style, MarginL, MarginR, MarginV, Effect, Text', ...body, '',
  ].join('\n');
}

/** Burn SRT captions into a video, in the browser. Returns an MP4 blob. */
export async function burnCaptionsWeb(
  file: File,
  cues: Cue[],
  opts: { size?: number; position?: 'lower' | 'middle' | 'top'; onProgress?: OnProgress } = {},
): Promise<Blob> {
  const srt = toSrt(cues);
  if (!srt.trim()) throw new Error('No captions to burn');
  const onProgress = opts.onProgress;
  const ff = await getFFmpeg(onProgress);
  const { fetchFile } = await import('@ffmpeg/util');

  const arabic = /[؀-ۿݐ-ݿࢠ-ࣿ]/.test(srt);
  const deva = /[ऀ-ॿ]/.test(srt);
  const primary = arabic ? FONTS.arabic : deva ? FONTS.deva : FONTS.latin;
  // Always have Latin available so mixed text (English words inside Urdu) still renders.
  const wanted = [primary, ...(primary === FONTS.latin ? [] : [FONTS.latin])];
  onProgress?.({ stage: 'fonts', progress: 0, detail: 'Loading caption font' });
  const fontData = await Promise.all(wanted.map(fetchFont));

  const size = Math.min(40, Math.max(8, opts.size ?? 20));
  const pos = opts.position || 'lower';
  const align = pos === 'middle' ? 5 : pos === 'top' ? 8 : 2;
  const marginV = pos === 'lower' ? 70 : 20;
  const ass = toAss(cues, { font: primary.family, latinFont: primary === FONTS.latin ? undefined : FONTS.latin.family, size, align, marginV });

  const ext = (file.name.split('.').pop() || 'mp4').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'mp4';
  const inName = `in_video.${ext}`;
  try { await ff.createDir('/fonts'); } catch { /* exists */ }
  for (let i = 0; i < wanted.length; i++) await ff.writeFile(`/fonts/${wanted[i].file}`, fontData[i]);
  await ff.writeFile('subs.ass', new TextEncoder().encode(ass));
  onProgress?.({ stage: 'burn', progress: 0, detail: 'Loading video' });
  await ff.writeFile(inName, await fetchFile(file));

  try {
    // ultrafast/crf 26: single-thread wasm x264 is slow; this keeps long reels workable.
    await exec(ff, [
      '-i', inName,
      '-vf', 'subtitles=subs.ass:fontsdir=/fonts:charenc=UTF-8',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'output.mp4',
    ], (r) => onProgress?.({ stage: 'burn', progress: r * 100, detail: 'Burning captions' }));
    const data: Uint8Array = await ff.readFile('output.mp4');
    return new Blob([data as BlobPart], { type: 'video/mp4' });
  } finally {
    await safeDelete(ff, inName);
    await safeDelete(ff, 'output.mp4');
    await safeDelete(ff, 'subs.ass');
  }
}
