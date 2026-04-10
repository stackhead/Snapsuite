import { Innertube, Platform } from 'youtubei.js';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

(Platform.shim as any).eval = (data: { output: string }) => new Function(data.output)();

// ── cobalt.tools fallback ────────────────────────────────────────────────────
const COBALT_API = 'https://api.cobalt.tools/';

async function cobaltFetch(url: string, opts: Record<string, unknown> = {}) {
  const res = await fetch(COBALT_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'SnapKit/1.0',
    },
    body: JSON.stringify({ url, ...opts }),
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try { json = JSON.parse(text); } catch { throw new Error(`cobalt parse error`); }
  if (!res.ok || json.status === 'error') throw new Error(`cobalt: ${(json.error as any)?.code ?? res.status}`);
  if (!json.url) throw new Error('cobalt: no url in response');
  return json.url as string;
}

async function fetchViaCobalt(url: string): Promise<ExtractorResult> {
  const oembedRes = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
  const oembed = oembedRes.ok ? await oembedRes.json() : {};
  const title: string = oembed.title || 'YouTube Video';
  const thumbnail: string = oembed.thumbnail_url || '';

  const formats: VideoFormat[] = [];

  for (const [id, label, opts] of [
    ['yt_1080', '1080p', { videoQuality: '1080' }],
    ['yt_720',  '720p',  { videoQuality: '720' }],
  ] as [string, string, Record<string, unknown>][]) {
    try {
      const dlUrl = await cobaltFetch(url, opts);
      if (!formats.some(f => f.downloadPath === dlUrl))
        formats.push({ id, quality: label, ext: 'mp4', mime: 'video/mp4', downloadPath: dlUrl });
    } catch { /* skip unavailable quality */ }
  }

  try {
    const audioUrl = await cobaltFetch(url, { downloadMode: 'audio', audioFormat: 'mp3' });
    formats.push({ id: 'yt_mp3', quality: 'Audio Only', ext: 'mp3', mime: 'audio/mpeg', downloadPath: audioUrl });
  } catch { /* skip */ }

  if (formats.length === 0) throw new Error('cobalt returned no formats');
  return { title, thumbnail, previewUrl: '', formats };
}

// ── youtubei.js primary ──────────────────────────────────────────────────────
async function fetchViaYoutubei(url: string): Promise<ExtractorResult> {
  const urlObj = new URL(url);
  let videoId = urlObj.searchParams.get('v');
  if (!videoId) {
    const parts = urlObj.pathname.split('/').filter(Boolean);
    if (urlObj.hostname.includes('youtu.be')) videoId = parts[0];
    else if (parts.includes('shorts')) videoId = parts[parts.indexOf('shorts') + 1];
  }
  if (!videoId) throw new Error('Could not extract video ID');

  const yt = await Innertube.create({ retrieve_player: true, generate_session_locally: true });
  const info = await yt.getBasicInfo(videoId);

  const title = info.basic_info.title || 'YouTube Video';
  const thumbs = info.basic_info.thumbnail;
  const thumbnail = thumbs?.length ? thumbs[thumbs.length - 1].url : '';
  const sd = info.streaming_data;
  if (!sd) throw new Error('No streaming data');

  const formats: VideoFormat[] = [];
  const combined = (sd.formats || []).sort((a, b) => (b.height || 0) - (a.height || 0));

  for (const f of combined) {
    try {
      const cdnUrl = await f.decipher(yt.session.player);
      if (!cdnUrl || typeof cdnUrl !== 'string') continue;
      const height = f.height || 0;
      const quality = f.quality_label || (height ? `${height}p` : 'Standard');
      const sizeBytes = f.content_length ? Number(f.content_length) : 0;
      formats.push({
        id: `yt_${f.itag}`, quality, ext: 'mp4', mime: 'video/mp4',
        sizeLabel: sizeBytes > 0 ? `~${Math.round(sizeBytes / 1024 / 1024)} MB` : undefined,
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp4`,
      });
    } catch { /* skip */ }
  }

  const audioFormats = (sd.adaptive_formats || [])
    .filter(f => !f.has_video && f.has_audio)
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  for (const f of audioFormats.slice(0, 1)) {
    try {
      const cdnUrl = await f.decipher(yt.session.player);
      if (!cdnUrl || typeof cdnUrl !== 'string') continue;
      formats.push({
        id: `yt_audio_${f.itag}`, quality: 'Audio Only', ext: 'mp3', mime: 'audio/mpeg',
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp3`,
      });
    } catch { /* skip */ }
  }

  if (formats.length === 0) throw new Error('youtubei: no formats');

  let previewUrl = '';
  try {
    const raw = await combined[combined.length - 1]?.decipher(yt.session.player);
    previewUrl = typeof raw === 'string' ? raw : '';
  } catch { /* skip */ }

  return { title, thumbnail, previewUrl, formats };
}

// ── Extractor: youtubei first, cobalt fallback ───────────────────────────────
export const youtubeExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      if (host.includes('youtube.com')) {
        if (u.pathname.includes('/shorts/')) return { valid: true };
        if (!u.searchParams.get('v')) return { valid: false, reason: 'No video ID found in URL' };
        return { valid: true };
      }
      if (host.includes('youtu.be')) {
        if (!u.pathname.split('/').filter(Boolean).length) return { valid: false, reason: 'No video ID in shortened URL' };
        return { valid: true };
      }
      return { valid: false, reason: 'Not a valid YouTube URL' };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    try {
      return await fetchViaYoutubei(url);
    } catch {
      // youtubei.js failed (YouTube blocking Vercel IP) — fall back to cobalt.tools
      return await fetchViaCobalt(url);
    }
  },
};
