import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

const COBALT = 'https://api.cobalt.tools';

async function cobaltFetch(url: string, opts: Record<string, unknown> = {}) {
  const res = await fetch(COBALT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ url, ...opts }),
  });
  const json = await res.json();
  if (json.status === 'error') throw new Error(json.error?.code || 'cobalt error');
  return json as { status: string; url?: string; filename?: string };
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
    // Title + thumbnail via YouTube oEmbed (no auth needed)
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    );
    const oembed = oembedRes.ok ? await oembedRes.json() : {};
    const title: string = oembed.title || 'YouTube Video';
    const thumbnail: string = oembed.thumbnail_url || '';

    // Request multiple qualities + audio in parallel from cobalt.tools
    const [r1080, r720, r480, rAudio] = await Promise.allSettled([
      cobaltFetch(url, { videoQuality: '1080' }),
      cobaltFetch(url, { videoQuality: '720' }),
      cobaltFetch(url, { videoQuality: '480' }),
      cobaltFetch(url, { downloadMode: 'audio', audioFormat: 'mp3' }),
    ]);

    const formats: VideoFormat[] = [];

    const addFormat = (
      result: PromiseSettledResult<{ status: string; url?: string }>,
      id: string,
      quality: string,
      ext: string,
      mime: string,
    ) => {
      if (result.status === 'fulfilled' && result.value.url) {
        formats.push({ id, quality, ext, mime, downloadPath: result.value.url });
      }
    };

    addFormat(r1080, 'yt_1080', '1080p',      'mp4', 'video/mp4');
    addFormat(r720,  'yt_720',  '720p',       'mp4', 'video/mp4');
    addFormat(r480,  'yt_480',  '480p',       'mp4', 'video/mp4');
    addFormat(rAudio,'yt_mp3',  'Audio Only', 'mp3', 'audio/mpeg');

    // Deduplicate — cobalt sometimes returns the same URL for different quality requests
    const seen = new Set<string>();
    const unique = formats.filter(f => {
      if (seen.has(f.downloadPath)) return false;
      seen.add(f.downloadPath);
      return true;
    });

    if (unique.length === 0) throw new Error('No downloadable formats found for this video.');

    return { title, thumbnail, previewUrl: '', formats: unique };
  },
};
