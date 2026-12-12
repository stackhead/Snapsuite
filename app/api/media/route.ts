import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { makeTempDir, removeDir, saveUpload, ffmpeg, run, FFMPEG, probeDuration, fileResponse, errorJson } from '@/lib/media';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Audio & video helpers. POST multipart: file + op (audio-trim | normalize | gif | contact | waveform) + op params.
// Every parameter is parsed and clamped / whitelisted before it reaches ffmpeg; ffmpeg is spawned with an args array (no shell).

const MAX_UPLOAD = 1024 * 1024 * 1024; // 1 GB
const FFPROBE = process.env.FFPROBE_PATH || (FFMPEG.endsWith('ffmpeg') ? FFMPEG.replace(/ffmpeg$/, 'ffprobe') : 'ffprobe');

class BadRequest extends Error {}

/** "1:05", "00:01:05.5" or "65" → seconds (NaN when unparsable) */
function secs(v: FormDataEntryValue | null): number {
  const s = String(v ?? '').trim();
  if (!s || !/^[0-9:.]+$/.test(s)) return NaN;
  const parts = s.split(':');
  if (parts.length > 3) return NaN;
  return parts.reduce((acc, part) => acc * 60 + (parseFloat(part || '0') || 0), 0);
}

function num(v: FormDataEntryValue | null, def: number, min: number, max: number): number {
  const n = parseFloat(String(v ?? ''));
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function pick<T extends string | number>(v: FormDataEntryValue | null, allowed: readonly T[], def: T): T {
  const s = String(v ?? '');
  return allowed.find((a) => String(a) === s) ?? def;
}

/** Fixed-precision number string for filter args (never exponent notation). */
const f3 = (n: number) => (Math.round(n * 1000) / 1000).toFixed(3);

async function streams(file: string): Promise<{ video: boolean; audio: boolean }> {
  const { stdout } = await run(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type:stream_disposition=attached_pic', '-of', 'csv=p=0', file]);
  let video = false, audio = false;
  for (const line of stdout.toString().split('\n')) {
    const [type, pic] = line.trim().split(',');
    if (type === 'audio') audio = true;
    if (type === 'video' && pic !== '1') video = true;
  }
  return { video, audio };
}

/** First loudnorm pass: returns the measured values, or null if they are unusable (e.g. silence). */
async function measureLoudness(input: string, I: number): Promise<Record<string, number> | null> {
  const { stderr } = await run(FFMPEG, ['-nostdin', '-hide_banner', '-i', input, '-map', '0:a:0', '-vn',
    '-af', `loudnorm=I=${I}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']);
  const m = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const out: Record<string, number> = {};
    for (const k of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset']) {
      const n = parseFloat(j[k]);
      if (!Number.isFinite(n)) return null;
      out[k] = n;
    }
    return out;
  } catch {
    return null;
  }
}

const WAVE_SIZES = ['1080x1080', '1920x400', '1280x720', '1080x1920', '1200x300'] as const;
const WAVE_BG: Record<string, string | null> = { transparent: null, dark: '0x111827', black: '0x000000', white: '0xffffff' };

export async function POST(req: NextRequest) {
  let dir = '';
  let handedOff = false;
  try {
    const len = parseInt(req.headers.get('content-length') || '0');
    if (len > MAX_UPLOAD + 1024 * 1024) return NextResponse.json({ error: 'File is too large (max 1 GB)' }, { status: 413 });

    const form = await req.formData();
    const file = form.get('file');
    const op = String(form.get('op') || '');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'Upload a file first' }, { status: 400 });
    if (file.size > MAX_UPLOAD) return NextResponse.json({ error: 'File is too large (max 1 GB)' }, { status: 413 });
    if (!['audio-trim', 'normalize', 'gif', 'contact', 'waveform'].includes(op)) {
      return NextResponse.json({ error: `Unknown operation "${op}"` }, { status: 400 });
    }

    dir = await makeTempDir();
    const input = await saveUpload(file, dir);
    const inExt = path.extname(input);
    const base = (file.name || 'media').replace(/\.[^.]+$/, '').slice(0, 50) || 'media';
    const info = await streams(input).catch(() => ({ video: false, audio: false }));
    const duration = await probeDuration(input).catch(() => 0);

    const send = async (out: string, name: string, type: string) => {
      const res = await fileResponse(out, dir, name, type);
      handedOff = true;
      return res;
    };

    if (op === 'audio-trim') {
      if (!info.audio) throw new BadRequest('This file has no audio track');
      let start = secs(form.get('start'));
      let end = secs(form.get('end'));
      if (isNaN(start)) start = 0;
      if (isNaN(end) || end <= 0) end = duration;
      if (duration > 0) { start = Math.min(start, duration); end = Math.min(end, duration); }
      if (!(end > start)) throw new BadRequest('Set an end time after the start time');
      const clip = end - start;
      let fadeIn = num(form.get('fadeIn'), 0, 0, 30);
      let fadeOut = num(form.get('fadeOut'), 0, 0, 30);
      if (fadeIn + fadeOut > clip) { const k = clip / (fadeIn + fadeOut); fadeIn *= k; fadeOut *= k; }
      const filters: string[] = [];
      if (fadeIn > 0.01) filters.push(`afade=t=in:st=0:d=${f3(fadeIn)}`);
      if (fadeOut > 0.01) filters.push(`afade=t=out:st=${f3(clip - fadeOut)}:d=${f3(fadeOut)}`);
      const format = pick(form.get('format'), ['mp3', 'wav'] as const, 'mp3');
      const out = path.join(dir, `output.${format}`);
      const codec = format === 'mp3' ? ['-c:a', 'libmp3lame', '-q:a', '2'] : ['-c:a', 'pcm_s16le'];
      await ffmpeg(['-ss', f3(start), '-to', f3(end), '-i', input, '-map', '0:a:0', '-vn',
        ...(filters.length ? ['-af', filters.join(',')] : []), ...codec, out]);
      return await send(out, `${base}_trimmed.${format}`, format === 'mp3' ? 'audio/mpeg' : 'audio/wav');
    }

    if (op === 'normalize') {
      if (!info.audio) throw new BadRequest('This file has no audio track');
      const I = pick(form.get('target'), [-14, -16, -23] as const, -14);
      const m = await measureLoudness(input, I);
      const loud = m
        ? `loudnorm=I=${I}:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
        : `loudnorm=I=${I}:TP=-1.5:LRA=11`;
      if (info.video) {
        const webm = inExt === '.webm';
        const out = path.join(dir, webm ? 'output.webm' : 'output.mp4');
        const audio = webm ? ['-c:a', 'libopus', '-b:a', '160k'] : ['-c:a', 'aac', '-b:a', '192k'];
        const tail = ['-af', loud, '-ar', '48000', ...audio, ...(webm ? [] : ['-movflags', '+faststart']), out];
        try {
          await ffmpeg(['-i', input, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', ...tail]);
        } catch {
          // picture codec can't be copied into this container: re-encode it
          const venc = webm ? ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-row-mt', '1']
            : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'];
          await ffmpeg(['-i', input, '-map', '0:v:0', '-map', '0:a:0', ...venc, ...tail]);
        }
        return await send(out, `${base}_normalized.${webm ? 'webm' : 'mp4'}`, webm ? 'video/webm' : 'video/mp4');
      }
      const format = pick(form.get('format'), ['mp3', 'wav'] as const, 'mp3');
      const out = path.join(dir, `output.${format}`);
      const codec = format === 'mp3' ? ['-c:a', 'libmp3lame', '-b:a', '192k'] : ['-c:a', 'pcm_s16le'];
      await ffmpeg(['-i', input, '-map', '0:a:0', '-vn', '-af', loud, '-ar', '48000', ...codec, out]);
      return await send(out, `${base}_normalized.${format}`, format === 'mp3' ? 'audio/mpeg' : 'audio/wav');
    }

    if (op === 'gif') {
      if (!info.video) throw new BadRequest('This file has no video track');
      let start = secs(form.get('start'));
      if (isNaN(start) || start < 0) start = 0;
      if (duration > 0 && start >= duration) throw new BadRequest('Start time is past the end of the video');
      const dur = num(form.get('duration'), 3, 0.5, 15);
      const width = pick(form.get('width'), [320, 480, 640] as const, 480);
      const fps = pick(form.get('fps'), [10, 15] as const, 10);
      const out = path.join(dir, 'output.gif');
      await ffmpeg(['-ss', f3(start), '-t', f3(dur), '-i', input, '-filter_complex',
        `[0:v:0]fps=${fps},scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
        '-loop', '0', out]);
      return await send(out, `${base}.gif`, 'image/gif');
    }

    if (op === 'contact') {
      if (!info.video) throw new BadRequest('This file has no video track');
      if (!(duration > 0)) throw new BadRequest('Could not read the video length');
      const cols = Math.round(num(form.get('cols'), 4, 1, 6));
      const rows = Math.round(num(form.get('rows'), 3, 1, 8));
      const n = cols * rows;
      const tileW = Math.max(160, Math.floor(1920 / cols / 2) * 2);
      const out = path.join(dir, 'sheet.jpg');
      // frames at the middle of each of n equal slices
      await ffmpeg(['-ss', f3(duration / n / 2), '-i', input, '-map', '0:v:0',
        '-vf', `fps=${n}/${f3(duration)},scale=${tileW}:-2,tile=${cols}x${rows}:padding=6:margin=6:color=0x111827`,
        '-frames:v', '1', '-q:v', '3', out]);
      return await send(out, `${base}_contact_sheet.jpg`, 'image/jpeg');
    }

    // waveform
    if (!info.audio) throw new BadRequest('This file has no audio track');
    const size = pick(form.get('size'), WAVE_SIZES, '1920x400');
    const color = String(form.get('color') || '').replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(color)) throw new BadRequest('Pick a colour like #22d3ee');
    const bg = WAVE_BG[pick(form.get('bg'), Object.keys(WAVE_BG), 'transparent')];
    const scale = pick(form.get('scale'), ['lin', 'sqrt', 'log'] as const, 'sqrt');
    const wave = `[0:a:0]aformat=channel_layouts=mono,showwavespic=s=${size}:colors=0x${color}:scale=${scale}`;
    const graph = bg ? `color=c=${bg}:s=${size}[bg];${wave}[w];[bg][w]overlay=format=auto` : wave;
    const out = path.join(dir, 'waveform.png');
    await ffmpeg(['-i', input, '-filter_complex', graph, '-frames:v', '1', out]);
    return await send(out, `${base}_waveform.png`, 'image/png');
  } catch (e) {
    if (!(e instanceof BadRequest)) console.error('[media]', e);
    return errorJson(e, e instanceof BadRequest ? 400 : 500);
  } finally {
    if (dir && !handedOff) removeDir(dir);
  }
}
