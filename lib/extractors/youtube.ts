import ytdl from '@distube/ytdl-core';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

// Create agent with browser-like cookies and headers to avoid bot detection
const agent = ytdl.createAgent(undefined, {
  localAddress: undefined,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
  },
});

async function fetchWithYtdl(url: string): Promise<ExtractorResult> {
  const info = await ytdl.getInfo(url, { agent });

  const title = info.videoDetails.title || 'YouTube Video';
  const thumbnail =
    info.videoDetails.thumbnails?.length
      ? info.videoDetails.thumbnails[info.videoDetails.thumbnails.length - 1].url
      : '';

  const formats: VideoFormat[] = [];

  // Video + Audio combined formats (best for direct download)
  const combined = info.formats
    .filter(f => f.hasVideo && f.hasAudio && f.container === 'mp4')
    .sort((a, b) => (b.height || 0) - (a.height || 0));

  const seenQualities = new Set<number>();
  for (const f of combined) {
    const h = f.height || 0;
    if (seenQualities.has(h)) continue;
    seenQualities.add(h);

    const quality = f.qualityLabel || (h ? `${h}p` : 'Standard');
    const sizeBytes = f.contentLength ? Number(f.contentLength) : 0;

    formats.push({
      id: `yt_${f.itag}`,
      quality,
      ext: 'mp4',
      mime: 'video/mp4',
      sizeLabel: sizeBytes > 0 ? `~${Math.round(sizeBytes / 1024 / 1024)} MB` : undefined,
      downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(f.url)}&title=${encodeURIComponent(title)}&ext=mp4`,
    });
  }

  // If no combined formats, try adaptive video formats
  if (formats.length === 0) {
    const adaptiveVideo = info.formats
      .filter(f => f.hasVideo && f.container === 'mp4')
      .sort((a, b) => (b.height || 0) - (a.height || 0));

    for (const f of adaptiveVideo) {
      const h = f.height || 0;
      if (seenQualities.has(h)) continue;
      seenQualities.add(h);

      const quality = f.qualityLabel || (h ? `${h}p` : 'Standard');
      formats.push({
        id: `yt_${f.itag}`,
        quality: `${quality} (video only)`,
        ext: 'mp4',
        mime: 'video/mp4',
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(f.url)}&title=${encodeURIComponent(title)}&ext=mp4`,
      });
    }
  }

  // Audio only (best quality)
  const audioFormats = info.formats
    .filter(f => !f.hasVideo && f.hasAudio)
    .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));

  if (audioFormats.length > 0) {
    const af = audioFormats[0];
    formats.push({
      id: `yt_audio_${af.itag}`,
      quality: `Audio Only (${af.audioBitrate || 128}kbps)`,
      ext: 'mp3',
      mime: 'audio/mpeg',
      downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(af.url)}&title=${encodeURIComponent(title)}&ext=mp3`,
    });
  }

  if (formats.length === 0) {
    throw new Error('No downloadable formats found for this video');
  }

  const previewUrl = combined.length > 0 ? combined[combined.length - 1].url : '';
  return { title, thumbnail, previewUrl, formats };
}

// Fallback: use YouTube oEmbed for metadata + noembed for basic info
async function fetchFallback(url: string): Promise<ExtractorResult> {
  // Extract video ID
  const urlObj = new URL(url);
  let videoId = urlObj.searchParams.get('v');
  if (!videoId) {
    const parts = urlObj.pathname.split('/').filter(Boolean);
    if (urlObj.hostname.includes('youtu.be')) videoId = parts[0];
    else if (parts.includes('shorts')) videoId = parts[parts.indexOf('shorts') + 1];
  }
  if (!videoId) throw new Error('Could not extract video ID from URL');

  // Get metadata via oEmbed
  const oembedRes = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
  if (!oembedRes.ok) throw new Error(`YouTube rejected the request (${oembedRes.status}). Video may be private or region-locked.`);
  const oembed = await oembedRes.json();

  const title = oembed.title || 'YouTube Video';
  const thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  // Return with embed URL as fallback "download" option
  return {
    title,
    thumbnail,
    previewUrl: '',
    formats: [
      {
        id: 'yt_embed',
        quality: 'Watch on YouTube',
        ext: 'mp4',
        mime: 'video/mp4',
        downloadPath: `https://www.youtube.com/watch?v=${videoId}`,
      },
    ],
  };
}

export const youtubeExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      if (ytdl.validateURL(url)) return { valid: true };
      return { valid: false, reason: 'Not a valid YouTube URL' };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    try {
      return await fetchWithYtdl(url);
    } catch (err: any) {
      console.error('[YouTube] ytdl-core failed:', err?.message);
      // Fallback: at least return video metadata
      try {
        return await fetchFallback(url);
      } catch (fallbackErr: any) {
        console.error('[YouTube] fallback also failed:', fallbackErr?.message);
        throw new Error(`YouTube extraction failed: ${err?.message || 'Unknown error'}`);
      }
    }
  },
};
