// Universal Converter: server-side pipelines. Every external program is spawned with an args
// array (never a shell), in a per-request temp dir, with a minimal environment, HOME pointed at
// the temp dir, and a hard timeout that kills the whole process group.
import { spawn } from 'child_process';
import { promises as fsp, constants as fsc } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import zlib from 'zlib';
import { FFMPEG } from './media';
import {
  Caps, Route, Step, FORMATS, getFormat, routeFor, hasNeeds, mimeFor, IM_CODER, RAW_EXTS,
} from './convert-formats';

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const TIMEOUT_MS = Number(process.env.CONVERT_TIMEOUT_MS) || 180_000;
const MAX_PARALLEL = Math.max(1, Number(process.env.CONVERT_CONCURRENCY) || 2);

export const BIN = {
  ffmpeg: FFMPEG,
  soffice: process.env.SOFFICE_PATH || 'soffice',
  convert: process.env.CONVERT_PATH || 'convert',
  inkscape: process.env.INKSCAPE_PATH || 'inkscape',
  pandoc: process.env.PANDOC_PATH || 'pandoc',
  calibre: process.env.EBOOK_CONVERT_PATH || 'ebook-convert',
  heif: process.env.HEIF_CONVERT_PATH || 'heif-convert',
  dcraw: process.env.DCRAW_EMU_PATH || 'dcraw_emu',
  gs: process.env.GS_PATH || 'gs',
  pdftotext: process.env.PDFTOTEXT_PATH || 'pdftotext',
  ddjvu: process.env.DDJVU_PATH || 'ddjvu',
  woff2c: process.env.WOFF2_COMPRESS_PATH || 'woff2_compress',
  woff2d: process.env.WOFF2_DECOMPRESS_PATH || 'woff2_decompress',
  python: process.env.PYTHON3_PATH || 'python3',
};

/** An error whose message is safe and useful to show to the user. */
export class ConvertError extends Error {
  status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.status = status;
  }
}

// ---- process runner ----------------------------------------------------------------------
interface RunOpts { home: string; env?: Record<string, string>; cwd?: string; timeoutMs?: number }
interface RunResult { code: number; stdout: string; stderr: string }

function baseEnv(home: string): Record<string, string> {
  // Deliberately NOT inheriting process.env: child programs never see the app's secrets.
  return {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8',
    HOME: home, TMPDIR: home, TMP: home, TEMP: home,
    XDG_CONFIG_HOME: path.join(home, '.config'), XDG_CACHE_HOME: path.join(home, '.cache'),
    XDG_DATA_HOME: path.join(home, '.local'), XDG_RUNTIME_DIR: home,
  };
}

function killGroup(pid: number | undefined) {
  if (!pid) return;
  try { process.kill(-pid, 'SIGKILL'); } catch { /* already gone */ }
}

function exec(cmd: string, args: string[], o: RunOpts): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    let stdout = '', stderr = '', timedOut = false;
    const cap = (s: string, d: Buffer) => (s.length > 2_000_000 ? s : s + d.toString());
    const p = spawn(cmd, args, {
      cwd: o.cwd || o.home, env: { ...baseEnv(o.home), ...(o.env || {}) } as NodeJS.ProcessEnv,
      stdio: ['ignore', 'pipe', 'pipe'], detached: true, windowsHide: true,
    });
    const timer = setTimeout(() => { timedOut = true; killGroup(p.pid); }, o.timeoutMs ?? TIMEOUT_MS);
    p.stdout!.on('data', (d: Buffer) => (stdout = cap(stdout, d)));
    p.stderr!.on('data', (d: Buffer) => (stderr = cap(stderr, d)));
    p.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(e.code === 'ENOENT' ? new ConvertError(`${path.basename(cmd)} is not installed on this server`, 501) : e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      killGroup(p.pid); // reap helpers the tool may have left behind (soffice.bin, calibre workers…)
      if (timedOut) return reject(new ConvertError('Conversion took too long and was stopped', 504));
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

function tail(text: string, n = 3) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).slice(-n).join(' ').slice(0, 400);
}

/** Run and require exit code 0. */
async function run(cmd: string, args: string[], o: RunOpts): Promise<RunResult> {
  const r = await exec(cmd, args, o);
  if (r.code !== 0) {
    const msg = tail(r.stderr) || tail(r.stdout) || `${path.basename(cmd)} exited with code ${r.code}`;
    throw new ConvertError(`${path.basename(cmd)} failed: ${msg}`);
  }
  return r;
}

// ---- concurrency gate ----------------------------------------------------------------------
let active = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

// ---- capability probe (once per process) --------------------------------------------------
async function onPath(bin: string): Promise<boolean> {
  const candidates = bin.includes('/') ? [bin] : (process.env.PATH || '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, bin));
  for (const c of candidates) {
    try { await fsp.access(c, fsc.X_OK); return true; } catch { /* next */ }
  }
  return false;
}

let capsPromise: Promise<Caps> | null = null;
export function getCapabilities(): Promise<Caps> {
  if (!capsPromise) capsPromise = probe().catch((e) => { capsPromise = null; throw e; });
  return capsPromise;
}

async function probe(): Promise<Caps> {
  const t = new Set<string>();
  const home = await fsp.mkdtemp(path.join(tmpdir(), 'snapsuite-probe-'));
  const o = { home, timeoutMs: 20_000 };
  const quiet = <T,>(p: Promise<T>) => p.catch(() => null);
  try {
    const simple: [string, string][] = [
      ['soffice', BIN.soffice], ['inkscape', BIN.inkscape], ['pandoc', BIN.pandoc], ['calibre', BIN.calibre],
      ['heif', BIN.heif], ['dcraw', BIN.dcraw], ['gs', BIN.gs], ['pdftotext', BIN.pdftotext], ['ddjvu', BIN.ddjvu],
      ['woff2c', BIN.woff2c], ['woff2d', BIN.woff2d],
    ];
    await Promise.all([
      ...simple.map(async ([tok, bin]) => { if (await onPath(bin)) t.add(tok); }),
      (async () => {
        const enc = await quiet(exec(BIN.ffmpeg, ['-hide_banner', '-encoders'], o));
        if (!enc || enc.code !== 0) return;
        t.add('ffmpeg');
        Array.from(enc.stdout.matchAll(/^\s*[VAS][A-Z.]{5}\s+(\S+)/gm)).forEach((m) => t.add('ffenc:' + m[1]));
        const mux = await quiet(exec(BIN.ffmpeg, ['-hide_banner', '-muxers'], o));
        Array.from((mux?.stdout || '').matchAll(/^\s*D?E\s+(\S+)/gm)).forEach((m) => t.add('ffmux:' + m[1]));
      })(),
      (async () => {
        const r = await quiet(exec(BIN.convert, ['-list', 'format'], o));
        if (!r || r.code !== 0) return;
        t.add('im');
        Array.from(r.stdout.matchAll(/^\s*([A-Z0-9]+)\*?\s+(?:[A-Z0-9]+\s+)?([r-])([w-])[+-]\s/gm)).forEach((m) => {
          if (m[1] === 'PDF') return; // PDF writing is checked for real below (policy may forbid it)
          if (m[2] === 'r') t.add('im:r:' + m[1]);
          if (m[3] === 'w') t.add('im:w:' + m[1]);
        });
        const pdf = await quiet(exec(BIN.convert, ['-size', '8x8', 'xc:white', 'pdf:' + path.join(home, 'probe.pdf')], o));
        if (pdf?.code === 0) t.add('im:w:PDF');
      })(),
      ...([['fonttools', 'import fontTools.ttLib'], ['pillow', 'import PIL.Image'], ['pybrotli', 'import brotli']] as const).map(async ([tok, code]) => {
        const r = await quiet(exec(BIN.python, ['-I', '-c', code], o));
        if (r?.code === 0) t.add(tok);
      }),
    ]);
  } finally {
    await fsp.rm(home, { recursive: true, force: true }).catch(() => {});
  }
  // Only report the tokens some route can use (keeps the GET payload small).
  const used = new Set<string>();
  for (const a of FORMATS) if (a.read) for (const b of FORMATS) {
    if (b.write) routeFor(a.ext, b.ext)?.needs.forEach((n) => n.split('|').forEach((x) => used.add(x)));
  }
  return { tokens: Array.from(t).filter((x) => used.has(x)).sort() };
}

// ---- input sanitising for markup (HTML / SVG) ----------------------------------------------
const REF_ATTRS = /\s((?:xlink:)?href|src|srcset|poster|data|background|action|formaction|longdesc|lowsrc|dynsrc|codebase|cite|manifest|xml:base|archive|profile)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;

function safeRef(attr: string, raw: string, svg: boolean) {
  const v = raw.replace(/^["']|["']$/g, '').trim().replace(/&#0*58;|&colon;/gi, ':').toLowerCase();
  if (!v || v.startsWith('#') || v.startsWith('data:') || v.startsWith('mailto:')) return true;
  // Plain hyperlinks are kept in HTML (nothing fetches them); everything else that could load a
  // local file or reach the network is neutralised.
  return !svg && attr.toLowerCase() === 'href' && /^https?:\/\//.test(v);
}

/** Strip DOCTYPE/ENTITY (XXE), <link>/<base>, external references and CSS url()/@import. */
export function sanitizeMarkup(text: string, svg: boolean): string {
  return text
    .replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, '')
    .replace(/<(link|base|meta)\b[^>]*>/gi, '')
    .replace(REF_ATTRS, (m, attr: string, val: string) => (safeRef(attr, val, svg) ? m : ` ${attr}="${svg ? 'data:,' : '#'}"`))
    .replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (m, _q, v: string) => (/^\s*(#|data:)/i.test(v) ? m : 'none'))
    .replace(/@import[^;\n]*;?/gi, '');
}

async function prepareInput(input: string, from: string): Promise<string> {
  if (from === 'html' || from === 'htm' || from === 'svg') {
    const txt = await fsp.readFile(input, 'utf8');
    await fsp.writeFile(input, sanitizeMarkup(txt, from === 'svg'));
    return input;
  }
  if (from === 'svgz') {
    let txt: string;
    try {
      txt = zlib.gunzipSync(await fsp.readFile(input), { maxOutputLength: 100 * 1024 * 1024 } as zlib.ZlibOptions).toString('utf8');
    } catch {
      throw new ConvertError('This SVGZ file is damaged or too large');
    }
    const out = input.replace(/\.svgz$/, '.svg');
    await fsp.writeFile(out, sanitizeMarkup(txt, true));
    return out;
  }
  return input;
}

// ---- helpers -----------------------------------------------------------------------------
async function findOutput(dir: string, ext: string, prefix = ''): Promise<string> {
  const files = (await fsp.readdir(dir).catch(() => [] as string[])).filter((f) => f.startsWith(prefix)).sort();
  const hit = files.find((f) => f.toLowerCase().endsWith('.' + ext)) || files[0];
  if (!hit) throw new ConvertError('The converter produced no output for this file');
  return path.join(dir, hit);
}

async function nonEmpty(file: string): Promise<string> {
  const st = await fsp.stat(file).catch(() => null);
  if (!st || st.size === 0) throw new ConvertError('The converter produced an empty file');
  return file;
}

interface Ctx { dir: string; sd: string; caps: Set<string> }

// ---- ffmpeg (video / audio) ----------------------------------------------------------------
const FF_DEMUXERS = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,flv,mpeg,mpegts,mpegvideo,mxf,ogg,asf,dv,rm,wtv,swf,cavsvideo,'
  + 'mp3,wav,w64,aac,flac,aiff,amr,amrnb,amrwb,m4v,h264,hevc,vc1,mjpeg,dirac,ac3,eac3,dts,mlp,truehd,ape,wv,tta';
const EVEN = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-vf', EVEN];
const AAC = ['-c:a', 'aac', '-b:a', '160k'];
const MPEG2 = (fmt: string) => ['-c:v', 'mpeg2video', '-q:v', '3', '-r', '25', '-pix_fmt', 'yuv420p', '-vf', EVEN, '-c:a', 'mp2', '-b:a', '192k', '-ar', '48000', '-f', fmt];

const FF_OUT: Record<string, string[]> = {
  mp4: [...X264, ...AAC, '-movflags', '+faststart'], m4v: [...X264, ...AAC, '-movflags', '+faststart', '-f', 'ipod'],
  mov: [...X264, ...AAC, '-movflags', '+faststart'], mkv: [...X264, ...AAC], flv: [...X264, ...AAC, '-ar', '44100'],
  '3gp': [...X264, ...AAC, '-ac', '2', '-f', '3gp'], '3g2': [...X264, ...AAC, '-ac', '2', '-f', '3g2'],
  ts: [...X264, ...AAC, '-f', 'mpegts'], mts: [...X264, ...AAC, '-f', 'mpegts', '-mpegts_m2ts_mode', '1'],
  m2ts: [...X264, ...AAC, '-f', 'mpegts', '-mpegts_m2ts_mode', '1'],
  webm: ['-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-deadline', 'good', '-cpu-used', '5', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '128k'],
  ogv: ['-c:v', 'libtheora', '-q:v', '7', '-c:a', 'libvorbis', '-q:a', '5'],
  wmv: ['-c:v', 'wmv2', '-b:v', '2500k', '-c:a', 'wmav2', '-b:a', '160k', '-f', 'asf'],
  avi: ['-c:v', 'mpeg4', '-vtag', 'xvid', '-q:v', '4', '-c:a', 'libmp3lame', '-q:a', '3'],
  swf: ['-c:v', 'flv', '-q:v', '5', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-f', 'swf'],
  dv: ['-af', 'aresample=async=1:first_pts=0', '-target', 'pal-dv'], // DV muxer needs audio aligned to frame 0
  mpeg: MPEG2('mpeg'), mpg: MPEG2('mpeg'), vob: MPEG2('vob'),
  mxf: ['-c:v', 'mpeg2video', '-q:v', '3', '-r', '25', '-pix_fmt', 'yuv420p', '-vf', EVEN, '-c:a', 'pcm_s16le', '-ar', '48000', '-f', 'mxf'],
  // audio
  mp3: ['-c:a', 'libmp3lame', '-q:a', '2'], wav: ['-c:a', 'pcm_s16le'], m4a: ['-c:a', 'aac', '-b:a', '192k', '-f', 'ipod'],
  aac: ['-c:a', 'aac', '-b:a', '192k', '-f', 'adts'], ogg: ['-c:a', 'libvorbis', '-q:a', '5', '-f', 'ogg'],
  oga: ['-c:a', 'libvorbis', '-q:a', '5', '-f', 'oga'], opus: ['-c:a', 'libopus', '-b:a', '128k', '-f', 'opus'],
  flac: ['-c:a', 'flac'], aiff: ['-c:a', 'pcm_s16be', '-f', 'aiff'], wma: ['-c:a', 'wmav2', '-b:a', '192k', '-f', 'asf'],
};

async function viaFfmpeg(input: string, s: Step, c: Ctx): Promise<string> {
  const out = path.join(c.sd, 'out.' + s.to);
  const toAudio = getFormat(s.to)?.kind === 'audio';
  const head = ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file', '-format_whitelist', FF_DEMUXERS, '-i', input];
  let args: string[];
  if (s.to === 'gif') {
    args = [...head, '-map', '0:v:0', '-an', '-vf',
      "fps=12,scale='min(640,iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
      '-loop', '0', out];
  } else if (toAudio) {
    args = [...head, '-map', '0:a:0', '-vn', '-sn', '-dn', ...FF_OUT[s.to], out];
  } else {
    args = [...head, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', ...FF_OUT[s.to], out];
  }
  try {
    await run(BIN.ffmpeg, args, { home: c.sd });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    if (/matches no streams|does not contain any stream/i.test(m)) {
      throw new ConvertError(toAudio ? 'This file has no audio track' : 'This file has no video track');
    }
    if (/Invalid data found|format .* not allowed|not on whitelist/i.test(m)) throw new ConvertError(`This doesn't look like a valid ${s.from.toUpperCase()} file`);
    throw e;
  }
  return out;
}

// ---- images (ImageMagick + decoders) -------------------------------------------------------
const IM_LIMITS = ['-limit', 'memory', '512MiB', '-limit', 'map', '1GiB', '-limit', 'disk', '2GiB', '-limit', 'time', '120', '-limit', 'area', '256MP'];
const MULTI_FRAME = ['gif', 'webp', 'tiff', 'tif', 'pdf'];
const FLATTEN = ['-background', 'white', '-alpha', 'remove', '-alpha', 'off'];

const PIL_PY = `
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = 120_000_000
mode, src, dst = sys.argv[1:4]
if mode == 'icns2png':
    im = Image.open(src, formats=['ICNS']); im.load(); im.save(dst, 'PNG')
else:
    im = Image.open(src, formats=['PNG']).convert('RGBA')
    s = max(im.size)
    c = Image.new('RGBA', (s, s), (0, 0, 0, 0)); c.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    if s != 1024: c = c.resize((1024, 1024), Image.LANCZOS)
    c.save(dst, 'ICNS')
`;

function gsRasterArgs(input: string, out: string, eps: boolean) {
  return ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=' + (eps ? 'pngalpha' : 'png16m'), '-r150',
    '-dFirstPage=1', '-dLastPage=1', '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4', ...(eps ? ['-dEPSCrop'] : ['-dUseCropBox']),
    '-sOutputFile=' + out, input];
}

/** Turn any image-ish source into an ImageMagick input spec with an explicit coder. */
async function decodeImage(input: string, from: string, to: string, c: Ctx): Promise<string> {
  const o = { home: c.sd };
  // Keep every frame only for animated / multi-page sources going to a format that can hold them.
  const frame = MULTI_FRAME.includes(to) && ['gif', 'webp', 'tiff', 'tif'].includes(from) ? '' : '[0]';
  if (from === 'heic' || from === 'heif' || (from === 'avif' && !c.caps.has('im:r:AVIF'))) {
    await run(BIN.heif, ['-q', '95', input, path.join(c.sd, 'dec.png')], o);
    return 'png:' + (await findOutput(c.sd, 'png', 'dec'));
  }
  if (from === 'avif') return `avif:${input}${frame}`;
  if (from === 'icns') {
    const png = path.join(c.sd, 'dec.png');
    await run(BIN.python, ['-I', '-c', PIL_PY, 'icns2png', input, png], o);
    return 'png:' + png;
  }
  if (RAW_EXTS.includes(from)) {
    const raw = path.join(c.sd, 'raw.' + from);
    await fsp.copyFile(input, raw);
    await run(BIN.dcraw, ['-T', '-w', '-q', '3', raw], o);
    return 'tiff:' + (await findOutput(c.sd, 'tiff', 'raw.'));
  }
  if (from === 'eps' || from === 'ps' || from === 'pdf') {
    const png = path.join(c.sd, 'dec.png');
    await run(BIN.gs, gsRasterArgs(input, png, from !== 'pdf'), o);
    return 'png:' + (await nonEmpty(png));
  }
  if (from === 'djvu') {
    const tif = path.join(c.sd, 'dec.tiff');
    await run(BIN.ddjvu, ['-format=tiff', '-page=1', input, tif], o);
    return 'tiff:' + (await nonEmpty(tif));
  }
  const coder = IM_CODER[from];
  if (!coder) throw new ConvertError(`Can't read ${from.toUpperCase()} images`, 400);
  if (from === 'ico') { // icons hold several sizes: use the biggest one
    const r = await exec(BIN.convert, [...IM_LIMITS, 'ico:' + input, '-format', '%w\n', 'info:'], o).catch(() => null);
    const widths = (r?.code === 0 ? r.stdout : '').split('\n').filter(Boolean).map(Number);
    const best = widths.length ? widths.indexOf(Math.max(...widths)) : 0;
    return `ico:${input}[${best}]`;
  }
  return `${coder.toLowerCase()}:${input}${from === 'psd' || from === 'psb' ? '[0]' : frame}`;
}

async function viaImage(input: string, s: Step, c: Ctx): Promise<string> {
  const inSpec = await decodeImage(input, s.from, s.to, c);
  const o = { home: c.sd, env: { MAGICK_TEMPORARY_PATH: c.sd } };
  const out = path.join(c.sd, 'out.' + s.to);
  const im = (ops: string[], outSpec: string) => run(BIN.convert, [...IM_LIMITS, inSpec, '-auto-orient', ...ops, outSpec], o);

  if (s.to === 'avif') {
    const png = path.join(c.sd, 'mid.png');
    await im(FLATTEN, 'png:' + png);
    await run(BIN.ffmpeg, ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
      '-format_whitelist', 'image2,png_pipe', '-i', png, '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1',
      '-crf', '30', '-cpu-used', '6', '-pix_fmt', 'yuv420p', '-f', 'avif', out], { home: c.sd });
    return nonEmpty(out);
  }
  if (s.to === 'icns') {
    const png = path.join(c.sd, 'mid.png');
    await im([], 'png:' + png);
    await run(BIN.python, ['-I', '-c', PIL_PY, 'png2icns', png, out], { home: c.sd });
    return nonEmpty(out);
  }
  const ops: string[] = /\]$/.test(inSpec) ? [] : ['-coalesce']; // animated source: expand optimised frames
  if (['jpg', 'jpeg', 'jpe', 'jfif', 'ppm', 'pdf', 'bmp', 'pcx'].includes(s.to)) ops.push(...FLATTEN);
  if (['jpg', 'jpeg', 'jpe', 'jfif', 'webp', 'jp2', 'j2k', 'jpf', 'jxl'].includes(s.to)) ops.push('-quality', '90');
  if (s.to === 'ico') {
    ops.push('-background', 'none', '-resize', '256x256', '-gravity', 'center', '-extent', '256x256',
      '-define', 'icon:auto-resize=256,128,64,48,32,16');
  }
  const coder = s.to === 'pdf' ? 'PDF' : IM_CODER[s.to];
  await im(ops, `${coder.toLowerCase()}:${out}`);
  return nonEmpty(out);
}

// ---- LibreOffice ---------------------------------------------------------------------------
const SO_FILTER: Record<string, Record<string, string>> = {
  writer: {
    doc: 'doc:MS Word 97', docx: 'docx:MS Word 2007 XML', docm: 'docm:MS Word 2007 XML VBA', dot: 'dot:MS Word 97 Vorlage',
    dotx: 'dotx:MS Word 2007 XML Template', odt: 'odt:writer8', rtf: 'rtf:Rich Text Format', txt: 'txt:Text (encoded):UTF8',
    html: 'html:HTML (StarWriter):EmbedImages', pdf: 'pdf:writer_pdf_Export',
  },
  slides: {
    ppt: 'ppt:MS PowerPoint 97', pptx: 'pptx:Impress MS PowerPoint 2007 XML', pptm: 'pptm:Impress MS PowerPoint 2007 XML VBA',
    pps: 'pps:MS PowerPoint 97 AutoPlay', ppsx: 'ppsx:Impress MS PowerPoint 2007 XML AutoPlay', pot: 'pot:MS PowerPoint 97 Vorlage',
    potx: 'potx:Impress MS PowerPoint 2007 XML Template', odp: 'odp:impress8', pdf: 'pdf:impress_pdf_Export',
    png: 'png:impress_png_Export', jpg: 'jpg:impress_jpg_Export',
  },
  sheet: {
    xls: 'xls:MS Excel 97', xlsx: 'xlsx:Calc MS Excel 2007 XML', xlsm: 'xlsm:Calc MS Excel 2007 VBA XML', ods: 'ods:calc8',
    csv: 'csv:Text - txt - csv (StarCalc):44,34,76,1', pdf: 'pdf:calc_pdf_Export', html: 'html:HTML (StarCalc)',
  },
};
const SO_INFILTER: Record<string, string> = {
  html: 'HTML (StarWriter)', htm: 'HTML (StarWriter)', txt: 'Text (encoded):UTF8', csv: 'Text - txt - csv (StarCalc):44,34,76,1',
};

async function viaSoffice(input: string, s: Step, c: Ctx): Promise<string> {
  const kind = s.via === 'soffice-pdf' ? 'writer' : getFormat(s.from)!.kind;
  // Drawings (cdr/vsd/odg/pub/cgm) open in Draw or Impress: let LibreOffice pick the export filter.
  const filter = SO_FILTER[kind]?.[s.to] || s.to;
  const infilter = s.via === 'soffice-pdf' ? 'writer_pdf_import' : SO_INFILTER[s.from];
  const outDir = path.join(c.sd, 'out');
  await fsp.mkdir(outDir, { recursive: true });
  const r = await exec(BIN.soffice, [
    '-env:UserInstallation=' + pathToFileURL(path.join(c.sd, 'lo-profile')).href,
    '--headless', '--norestore', '--nologo', '--nodefault', '--nolockcheck', '--nofirststartwizard',
    ...(infilter ? ['--infilter=' + infilter] : []), '--convert-to', filter, '--outdir', outDir, input,
  ], { home: c.sd, env: { SAL_USE_VCLPLUGIN: 'svp' } });
  const files = await fsp.readdir(outDir).catch(() => [] as string[]);
  if (!files.length) {
    const why = tail(r.stderr) || tail(r.stdout);
    throw new ConvertError(`LibreOffice could not convert this ${s.from.toUpperCase()} file to ${s.to.toUpperCase()}${why ? ` (${why.slice(0, 160)})` : ''}`);
  }
  return nonEmpty(await findOutput(outDir, s.to));
}

// ---- pandoc ------------------------------------------------------------------------------
const PANDOC_R: Record<string, string> = { md: 'markdown', rst: 'rst', tex: 'latex', docx: 'docx', odt: 'odt', html: 'html', htm: 'html' };
const PANDOC_W: Record<string, string> = { md: 'markdown', rst: 'rst', tex: 'latex', html: 'html5', docx: 'docx', odt: 'odt', txt: 'plain', rtf: 'rtf', epub: 'epub3' };

const DROP = Symbol('drop');
const KEEP_META = ['title', 'subtitle', 'author', 'date', 'lang', 'description', 'abstract'];
/** Remove everything in a pandoc AST that would make a writer read a file: images that are not
 *  data: URLs, raw HTML/LaTeX, and metadata such as cover-image / css / reference-doc. */
function scrubPandoc(node: any): any {
  if (Array.isArray(node)) return node.map(scrubPandoc).filter((n) => n !== DROP);
  if (!node || typeof node !== 'object') return node;
  if (node.t === 'RawBlock' || node.t === 'RawInline') return DROP;
  if (node.t === 'Image' && Array.isArray(node.c) && !/^data:/i.test(String(node.c[2]?.[0] ?? ''))) {
    return { t: 'Span', c: [node.c[0], scrubPandoc(node.c[1])] };
  }
  const out: any = {};
  for (const k of Object.keys(node)) out[k] = scrubPandoc(node[k]);
  return out;
}

async function viaPandoc(input: string, s: Step, c: Ctx): Promise<string> {
  const o = { home: c.sd };
  // 1) parse with --sandbox (no file/network access: blocks \input{/etc/passwd}, includes, etc.)
  const astFile = path.join(c.sd, 'ast.json');
  await run(BIN.pandoc, ['--sandbox', '-f', PANDOC_R[s.from], '-t', 'json', '-o', astFile, input], o);
  // 2) scrub anything a writer would fetch from disk
  const ast = JSON.parse(await fsp.readFile(astFile, 'utf8'));
  const meta: Record<string, unknown> = {};
  for (const k of KEEP_META) if (ast.meta?.[k]) meta[k] = scrubPandoc(ast.meta[k]);
  await fsp.writeFile(astFile, JSON.stringify({ ...ast, meta, blocks: scrubPandoc(ast.blocks) }));
  // 3) render (Debian's pandoc 3.1 can't find its own data files under --sandbox, so not sandboxed here)
  const out = path.join(c.sd, 'out.' + s.to);
  const standalone = ['tex', 'html', 'rtf', 'epub'].includes(s.to) ? ['-s'] : [];
  const extra = s.to === 'html' ? ['--metadata', 'pagetitle=Document'] : s.to === 'epub' && !meta.title ? ['--metadata', 'title=Document'] : [];
  await run(BIN.pandoc, ['-f', 'json', '-t', PANDOC_W[s.to], ...standalone, ...extra, '-o', out, astFile], o);
  return nonEmpty(out);
}

// ---- Calibre -----------------------------------------------------------------------------
const PMLZ_PY = `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
n = [i for i in z.infolist() if i.filename.lower().endswith('.pml') and i.file_size < 200_000_000][0]
open(sys.argv[2], 'wb').write(z.read(n))
`;
async function viaCalibre(input: string, s: Step, c: Ctx): Promise<string> {
  const out = path.join(c.sd, 'out.' + s.to);
  const extra = s.from === 'html' || s.from === 'htm' ? ['--max-levels=0'] : [];
  const env: Record<string, string> = {
    QT_QPA_PLATFORM: 'offscreen',
    CALIBRE_CONFIG_DIRECTORY: path.join(c.sd, 'calibre-config'),
    CALIBRE_TEMP_DIR: path.join(c.sd, 'calibre-tmp'),
    CALIBRE_CACHE_DIRECTORY: path.join(c.sd, 'calibre-cache'),
  };
  // Chromium (used for PDF output) refuses its sandbox as root; only relevant when the app runs as root.
  if (process.getuid?.() === 0) env.QTWEBENGINE_CHROMIUM_FLAGS = '--no-sandbox';
  await fsp.mkdir(env.CALIBRE_TEMP_DIR, { recursive: true });
  const target = s.to === 'pml' ? path.join(c.sd, 'out.pmlz') : out; // Calibre only writes zipped PML
  const r = await exec(BIN.calibre, [input, target, ...extra], { home: c.sd, env });
  if (s.to === 'pml' && r.code === 0) {
    await run(BIN.python, ['-I', '-c', PMLZ_PY, target, out], { home: c.sd }).catch(() => null);
  }
  if (r.code !== 0 || !(await fsp.stat(out).catch(() => null))) {
    const log = r.stdout + '\n' + r.stderr;
    if (/DRMError|DRM[- ]protected|\bDRM\b/i.test(log)) throw new ConvertError('This e-book is DRM-protected, so it cannot be converted');
    if (/unrar|RAR/i.test(log) && s.from === 'cbr') throw new ConvertError('Could not open this CBR (RAR) archive');
    throw new ConvertError(`Calibre could not convert this file: ${tail(r.stderr, 2) || tail(r.stdout, 2) || 'unknown error'}`);
  }
  return nonEmpty(out);
}

// ---- fonts -------------------------------------------------------------------------------
const FONT_PY = `
import sys, struct
from fontTools.ttLib import TTFont, newTable
mode, src, dst = sys.argv[1:4]

def unwrap():
    data = open(src, 'rb').read()
    if data[34:36] == b'LP' and len(data) > 36:  # EOT
        eot_size, data_size, version, flags = struct.unpack('<IIII', data[:16])
        if flags & 0x4:
            sys.exit('This EOT uses MTX compression, which is not supported')
        font = bytearray(data[eot_size - data_size:eot_size])
        if flags & 0x10000000:
            font = bytearray(b ^ 0x50 for b in font)
        open(dst, 'wb').write(font)
        return
    f = TTFont(src); f.flavor = None; f.save(dst)

def flavor(fl):
    f = TTFont(src); f.flavor = fl; f.save(dst)

def otf2ttf():
    from fontTools.pens.cu2quPen import Cu2QuPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    f = TTFont(src); order = f.getGlyphOrder(); gs = f.getGlyphSet(); glyphs = {}
    for n in order:
        pen = TTGlyphPen(gs); gs[n].draw(Cu2QuPen(pen, 1.0, reverse_direction=True)); glyphs[n] = pen.glyph()
    f['loca'] = newTable('loca'); g = f['glyf'] = newTable('glyf'); g.glyphOrder = order; g.glyphs = glyphs
    for t in ('CFF ', 'CFF2', 'VORG'):
        if t in f: del f[t]
    m = f['maxp']; m.tableVersion = 0x00010000
    for k in ('maxZones', 'maxTwilightPoints', 'maxStorage', 'maxFunctionDefs', 'maxInstructionDefs', 'maxStackElements', 'maxSizeOfInstructions', 'maxComponentElements'):
        setattr(m, k, 0)
    m.maxZones = 1
    f['head'].glyphDataFormat = 0
    p = f['post']; p.formatType = 2.0; p.extraNames = []; p.mapping = {}; p.glyphOrder = order
    f.sfntVersion = '\\x00\\x01\\x00\\x00'; f.save(dst)

def ttf2otf():
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.fontBuilder import FontBuilder
    f = TTFont(src); order = f.getGlyphOrder(); gs = f.getGlyphSet(); cs = {}
    for n in order:
        pen = T2CharStringPen(gs[n].width, gs); gs[n].draw(pen); cs[n] = pen.getCharString()
    name = f['name']
    ps = (name.getDebugName(6) or 'Font').replace(' ', '')
    fb = FontBuilder(font=f)
    fb.isTTF = False
    fb.setupCFF(ps, {'FullName': name.getDebugName(4) or ps, 'FamilyName': name.getDebugName(1) or ps}, cs, {})
    for t in ('glyf', 'loca', 'fpgm', 'prep', 'cvt ', 'gasp', 'hdmx', 'LTSH', 'VDMX', 'cvar', 'gvar'):
        if t in f: del f[t]
    fb.setupMaxp()
    f['post'].formatType = 3.0
    f.sfntVersion = 'OTTO'; f.save(dst)

def eot():
    data = open(src, 'rb').read(); f = TTFont(src)
    os2 = f['OS/2']; name = f['name']
    from fontTools.misc import sstruct
    from fontTools.ttLib.tables.O_S_2f_2 import panoseFormat
    panose = sstruct.pack(panoseFormat, os2.panose)
    def nm(i):
        b = (name.getDebugName(i) or '').encode('utf-16-le')
        return struct.pack('<H', len(b)) + b
    body = (panose + struct.pack('<BBIHH', 1, os2.fsSelection & 1, os2.usWeightClass, os2.fsType, 0x504C)
        + struct.pack('<IIII', os2.ulUnicodeRange1, os2.ulUnicodeRange2, os2.ulUnicodeRange3, os2.ulUnicodeRange4)
        + struct.pack('<II', getattr(os2, 'ulCodePageRange1', 0), getattr(os2, 'ulCodePageRange2', 0))
        + struct.pack('<I', f['head'].checkSumAdjustment) + b'\\0' * 16
        + b'\\0\\0' + nm(1) + b'\\0\\0' + nm(2) + b'\\0\\0' + nm(5) + b'\\0\\0' + nm(4) + b'\\0\\0' + struct.pack('<H', 0))
    size = 16 + len(body) + len(data)
    open(dst, 'wb').write(struct.pack('<IIII', size, len(data), 0x00020001, 0) + body + data)

{'unwrap': unwrap, 'woff': lambda: flavor('woff'), 'woff2': lambda: flavor('woff2'), 'otf2ttf': otf2ttf, 'ttf2otf': ttf2otf, 'eot': eot}[mode]()
`;

async function viaFont(input: string, s: Step, c: Ctx): Promise<string> {
  const o = { home: c.sd };
  const py = (mode: string, src: string, dst: string) => run(BIN.python, ['-I', '-c', FONT_PY, mode, src, dst], o);
  // 1) to a plain sfnt (TrueType or CFF OpenType)
  let sfnt = input;
  if (s.from === 'woff2' && c.caps.has('woff2d')) {
    const w = path.join(c.sd, 'src.woff2');
    await fsp.copyFile(input, w);
    await run(BIN.woff2d, [w], o);
    sfnt = await nonEmpty(path.join(c.sd, 'src.ttf'));
  } else if (s.from === 'woff' || s.from === 'woff2' || s.from === 'eot') {
    sfnt = path.join(c.sd, 'src.sfnt');
    await py('unwrap', input, sfnt);
  }
  const head = Buffer.alloc(4);
  const fh = await fsp.open(sfnt, 'r');
  try { await fh.read(head, 0, 4, 0); } finally { await fh.close(); }
  const isCff = head.toString('latin1') === 'OTTO';
  if (!isCff && head.readUInt32BE(0) !== 0x00010000 && head.toString('latin1') !== 'true') {
    throw new ConvertError(`This doesn't look like a valid ${s.from.toUpperCase()} font`);
  }
  // 2) to the target
  const out = path.join(c.sd, 'out.' + s.to);
  const asTtf = async () => {
    if (!isCff) return sfnt;
    const t = path.join(c.sd, 'tt.ttf');
    await py('otf2ttf', sfnt, t);
    return t;
  };
  switch (s.to) {
    case 'ttf': await fsp.copyFile(await asTtf(), out); break;
    case 'otf': if (isCff) await fsp.copyFile(sfnt, out); else await py('ttf2otf', sfnt, out); break;
    case 'woff': await py('woff', sfnt, out); break;
    case 'woff2':
      if (c.caps.has('woff2c')) {
        const t = path.join(c.sd, 'w2.' + (isCff ? 'otf' : 'ttf'));
        await fsp.copyFile(sfnt, t);
        await run(BIN.woff2c, [t], o);
        await fsp.rename(path.join(c.sd, 'w2.woff2'), out);
      } else await py('woff2', sfnt, out);
      break;
    case 'eot': await py('eot', await asTtf(), out); break;
  }
  return nonEmpty(out);
}

// ---- Inkscape ------------------------------------------------------------------------------
async function viaInkscape(input: string, s: Step, c: Ctx): Promise<string> {
  let src = input;
  if (s.from === 'ai') { // modern .ai files are PDF-compatible
    src = path.join(c.sd, 'src.pdf');
    await fsp.copyFile(input, src);
  }
  const type = s.to === 'svgz' ? 'svg' : s.to;
  const out = path.join(c.sd, 'out.' + type);
  const args = ['--export-type=' + type, '--export-filename=' + out];
  if (type === 'svg') args.push('--export-plain-svg');
  if (type === 'png') args.push('--export-dpi=150');
  if (s.from === 'pdf' || s.from === 'ai') args.push('--pdf-page=1', '--pdf-poppler');
  await run(BIN.inkscape, [...args, src], { home: c.sd });
  await nonEmpty(out);
  if (s.to !== 'svgz') return out;
  const gz = path.join(c.sd, 'out.svgz');
  await fsp.writeFile(gz, zlib.gzipSync(await fsp.readFile(out)));
  return gz;
}

// ---- Ghostscript / poppler / djvulibre -----------------------------------------------------
async function viaGs(input: string, s: Step, c: Ctx): Promise<string> {
  const out = path.join(c.sd, 'out.' + s.to);
  const device = s.to === 'pdf' ? 'pdfwrite' : 'eps2write';
  await run(BIN.gs, ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=' + device, ...(s.from === 'eps' ? ['-dEPSCrop'] : []),
    '-sOutputFile=' + out, input], { home: c.sd });
  return nonEmpty(out);
}

async function viaPdfText(input: string, _s: Step, c: Ctx): Promise<string> {
  const out = path.join(c.sd, 'out.txt');
  if (c.caps.has('pdftotext')) await run(BIN.pdftotext, ['-enc', 'UTF-8', '-layout', input, out], { home: c.sd });
  else await run(BIN.gs, ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=txtwrite', '-sOutputFile=' + out, input], { home: c.sd });
  const st = await fsp.stat(out).catch(() => null);
  if (!st) throw new ConvertError('Could not extract text from this PDF');
  if (st.size === 0) throw new ConvertError('This PDF has no text layer (it may be a scan); try PDF → DOCX or an OCR tool');
  return out;
}

async function viaDdjvu(input: string, _s: Step, c: Ctx): Promise<string> {
  const out = path.join(c.sd, 'out.pdf');
  await run(BIN.ddjvu, ['-format=pdf', '-quality=85', input, out], { home: c.sd });
  return nonEmpty(out);
}

const ENGINES: Record<Step['via'], (input: string, s: Step, c: Ctx) => Promise<string>> = {
  ffmpeg: viaFfmpeg, image: viaImage, soffice: viaSoffice, 'soffice-pdf': viaSoffice, pandoc: viaPandoc,
  calibre: viaCalibre, font: viaFont, inkscape: viaInkscape, gs: viaGs, pdftext: viaPdfText, ddjvu: viaDdjvu,
};

// ---- public API --------------------------------------------------------------------------
/** Validate a from→to pair against the catalogue and this server's capabilities. */
export async function planConversion(from: string, to: string): Promise<Route> {
  const route = routeFor(from, to);
  if (!route) throw new ConvertError(`Converting ${from.toUpperCase() || 'this file'} to ${to.toUpperCase() || '?'} is not supported`, 400);
  const caps = await getCapabilities();
  if (!hasNeeds(route.needs, caps)) {
    throw new ConvertError(`${from.toUpperCase()} → ${to.toUpperCase()} is not available on this server (missing converter)`, 501);
  }
  return route;
}

/**
 * Convert `input` (already saved as `<dir>/input.<from>`) to `to`. All work happens inside `dir`;
 * the caller owns `dir` and must delete it. Returns the output path and its MIME type.
 */
export async function convertFile(opts: { dir: string; input: string; from: string; to: string }): Promise<{ file: string; mime: string }> {
  const from = opts.from.toLowerCase(), to = opts.to.toLowerCase();
  const route = await planConversion(from, to);
  const caps = new Set((await getCapabilities()).tokens);
  return withSlot(async () => {
    let cur = await prepareInput(opts.input, from);
    for (let i = 0; i < route.steps.length; i++) {
      const sd = path.join(opts.dir, `step${i + 1}`);
      await fsp.mkdir(sd, { recursive: true });
      cur = await ENGINES[route.steps[i].via](cur, route.steps[i], { dir: opts.dir, sd, caps });
    }
    const final = path.join(opts.dir, 'output.' + to);
    await fsp.rename(cur, final);
    return { file: await nonEmpty(final), mime: mimeFor(to) };
  });
}
