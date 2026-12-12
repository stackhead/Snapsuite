import { spawn, spawnSync } from 'child_process';
import { ExtractorResult, VideoFormat } from './types';

// yt-dlp wrapper (server-side only). Needs the `yt-dlp` binary installed;
// `ffmpeg` is optional but needed for HD (merged) video and MP3 audio.
//   YTDLP_PATH    – path to yt-dlp (default: "yt-dlp" on PATH)
//   YTDLP_COOKIES – optional cookies.txt (Netscape format), e.g. for Instagram

export const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';

let ffmpegChecked: boolean | null = null;
export function hasFfmpeg(): boolean {
  if (ffmpegChecked === null) {
    try {
      ffmpegChecked = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
    } catch {
      ffmpegChecked = false;
    }
  }
  return ffmpegChecked;
}

export function baseArgs(): string[] {
  const args = ['--no-warnings', '--no-playlist', '--no-progress', '--js-runtimes', `node:${process.execPath}`];
  if (process.env.YTDLP_COOKIES) args.push('--cookies', process.env.YTDLP_COOKIES);
  return args;
}

/** Error thrown when the yt-dlp binary itself is missing. */
export class YtdlpMissingError extends Error {}

export function ytdlpJson(url: string, timeoutMs = 60000): Promise<any> {
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    const p = spawn(YTDLP, [...baseArgs(), '-J', url]);
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.on('error', (e: any) => {
      clearTimeout(timer);
      reject(e?.code === 'ENOENT' ? new YtdlpMissingError('yt-dlp is not installed') : e);
    });
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        try {
          return resolve(JSON.parse(out));
        } catch {
          return reject(new Error('yt-dlp returned invalid JSON'));
        }
      }
      const msg = (err.match(/ERROR: (.*)/)?.[1] || err.trim() || `yt-dlp exited with ${code}`).slice(0, 300);
      reject(new Error(msg));
    });
  });
}

/** yt-dlp format selector for a given height (0 = best) or audio. */
export function formatSelector(height: number, audio: boolean): string[] {
  if (audio) return hasFfmpeg() ? ['-f', 'ba/b', '-x', '--audio-format', 'mp3'] : ['-f', 'ba[ext=m4a]/ba/b'];
  const h = height > 0 ? `[height<=${height}]` : '';
  if (hasFfmpeg()) return ['-f', `bv*${h}+ba/b${h}/b`, '--merge-output-format', 'mp4'];
  return ['-f', `b${h}[ext=mp4]/b${h}/b`];
}

/** Turn yt-dlp JSON into the app's ExtractorResult. */
export function toExtractorResult(platform: 'yt' | 'ig', pageUrl: string, info: any): ExtractorResult {
  const title: string = info.title || (platform === 'yt' ? 'YouTube Video' : 'Instagram Video');
  const thumbnail: string = info.thumbnail || '';
  const formats: VideoFormat[] = [];
  const dl = (q: string) =>
    `/api/download?platform=${platform}&url=${encodeURIComponent(pageUrl)}&title=${encodeURIComponent(title)}&${q}`;

  const fmts: any[] = info.formats || [];
  const canMerge = hasFfmpeg();
  const heights = Array.from(
    new Set(
      fmts
        .filter((f) => f.vcodec && f.vcodec !== 'none' && f.height && (canMerge || (f.acodec && f.acodec !== 'none')))
        .map((f) => f.height as number)
    )
  ).sort((a, b) => b - a);

  if (platform === 'yt' && heights.length) {
    for (const h of heights) {
      formats.push({ id: `yt_${h}`, quality: `${h}p`, ext: 'mp4', mime: 'video/mp4', downloadPath: dl(`h=${h}&ext=mp4`) });
    }
  } else {
    formats.push({ id: `${platform}_best`, quality: 'Best Quality', ext: 'mp4', mime: 'video/mp4', downloadPath: dl('h=0&ext=mp4') });
  }

  if (fmts.some((f) => f.acodec && f.acodec !== 'none')) {
    const ext = canMerge ? 'mp3' : 'm4a';
    formats.push({
      id: `${platform}_audio`,
      quality: 'Audio Only',
      ext,
      mime: canMerge ? 'audio/mpeg' : 'audio/mp4',
      downloadPath: dl(`audio=1&ext=${ext}`),
    });
  }

  // Direct preview only when yt-dlp gives a single progressive file (e.g. Instagram).
  const progressive = fmts.filter((f) => f.vcodec !== 'none' && f.acodec !== 'none' && f.url && f.protocol?.startsWith('http'));
  const previewUrl = platform === 'ig' && progressive.length ? progressive[progressive.length - 1].url : '';

  return { title, thumbnail, previewUrl, formats };
}
