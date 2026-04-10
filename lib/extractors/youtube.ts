import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

const COBALT_API = 'https://api.cobalt.tools/';

async function cobaltRequest(url: string, opts: Record<string, unknown> = {}) {
  const res = await fetch(COBALT_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'SnapKit/1.0 (personal downloader)',
    },
    body: JSON.stringify({ url, ...opts }),
  });

  const text = await res.text();
  let json: Record<string, unknown>;
  try { json = JSON.parse(text); } catch { throw new Error(`cobalt parse error: ${text.slice(0, 120)}`); }

  if (!res.ok || json.status === 'error') {
    const code = (json.error as any)?.code || json.status || res.status;
    throw new Error(`cobalt: ${code}`);
  }

  if (!json.url) throw new Error('cobalt returned no URL');
  return { url: json.url as string, filename: (json.filename as string) || '' };
}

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
        if (!u.pathname.split('/').filter(Boolean).length)
          return { valid: false, reason: 'No video ID in shortened URL' };
        return { valid: true };
      }
      return { valid: false, reason: 'Not a valid YouTube URL' };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    // Metadata via YouTube oEmbed (no API key required)
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    );
    const oembed = oembedRes.ok ? await oembedRes.json() : {};
    const title: string = oembed.title || 'YouTube Video';
    const thumbnail: string = oembed.thumbnail_url || '';

    // Request video + audio sequentially to avoid cobalt rate limits
    const formats: VideoFormat[] = [];

    const qualityOptions = [
      { id: 'yt_1080', label: '1080p', opts: { videoQuality: '1080' } },
      { id: 'yt_720',  label: '720p',  opts: { videoQuality: '720' } },
    ];

    for (const q of qualityOptions) {
      try {
        const { url: dlUrl } = await cobaltRequest(url, q.opts);
        // Avoid duplicates — cobalt may return same URL for unavailable qualities
        if (!formats.some(f => f.downloadPath === dlUrl)) {
          formats.push({ id: q.id, quality: q.label, ext: 'mp4', mime: 'video/mp4', downloadPath: dlUrl });
        }
      } catch {
        // quality unavailable, skip
      }
    }

    // Audio only
    try {
      const { url: audioUrl } = await cobaltRequest(url, { downloadMode: 'audio', audioFormat: 'mp3' });
      formats.push({ id: 'yt_mp3', quality: 'Audio Only', ext: 'mp3', mime: 'audio/mpeg', downloadPath: audioUrl });
    } catch {
      // audio unavailable
    }

    if (formats.length === 0) {
      throw new Error('No formats available. Video may be private, age-restricted, or cobalt is rate-limited.');
    }

    return { title, thumbnail, previewUrl: '', formats };
  },
};
