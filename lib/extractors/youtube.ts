import { Innertube, Platform } from 'youtubei.js';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

// Patch Platform.shim.eval once at module load so decipher works in Node.js
// The output script ends with `return process(...)` so wrapping in new Function executes it
(Platform.shim as any).eval = (data: { output: string }) =>
  new Function(data.output)();

export const youtubeExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (hostname.includes('youtube.com')) {
        if (urlObj.pathname.includes('/shorts/')) return { valid: true };
        const videoId = urlObj.searchParams.get('v');
        if (!videoId) return { valid: false, reason: 'No video ID found in URL' };
        return { valid: true };
      }

      if (hostname.includes('youtu.be')) {
        const pathParts = urlObj.pathname.split('/').filter(Boolean);
        if (pathParts.length === 0) return { valid: false, reason: 'No video ID in shortened URL' };
        return { valid: true };
      }

      return { valid: false, reason: 'Not a valid YouTube URL' };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    // Extract video ID
    const urlObj = new URL(url);
    let videoId = urlObj.searchParams.get('v');
    if (!videoId) {
      const parts = urlObj.pathname.split('/').filter(Boolean);
      if (urlObj.hostname.includes('youtu.be')) {
        videoId = parts[0];
      } else if (parts.includes('shorts')) {
        videoId = parts[parts.indexOf('shorts') + 1];
      }
    }
    if (!videoId) throw new Error('Could not extract video ID from URL');

    // TV_EMBEDDED client provides progressive (combined) format URLs that can be deciphered
    const yt = await Innertube.create({ retrieve_player: true, generate_session_locally: true });
    const info = await yt.getBasicInfo(videoId);

    const title = info.basic_info.title || 'YouTube Video';
    const thumbs = info.basic_info.thumbnail;
    const thumbnail = thumbs && thumbs.length > 0
      ? thumbs[thumbs.length - 1].url
      : '';

    const sd = info.streaming_data;
    if (!sd) throw new Error('No streaming data available for this video');

    const formats: VideoFormat[] = [];

    // Combined (progressive) formats — these have decipherable URLs without poToken
    const combined = (sd.formats || []).sort(
      (a, b) => (b.height || 0) - (a.height || 0)
    );

    for (const f of combined) {
      try {
        const cdnUrl = await f.decipher(yt.session.player);
        if (!cdnUrl || typeof cdnUrl !== 'string') continue;

        const height = f.height || 0;
        const quality = f.quality_label || (height ? `${height}p` : 'Standard');
        const sizeBytes = f.content_length ? Number(f.content_length) : 0;

        formats.push({
          id: `yt_${f.itag}`,
          quality,
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: sizeBytes > 0 ? `~${Math.round(sizeBytes / 1024 / 1024)} MB` : undefined,
          downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp4`,
        });
      } catch {
        // skip formats that fail to decipher
      }
    }

    // Audio-only from adaptive formats (sometimes have direct URLs)
    const audioFormats = (sd.adaptive_formats || [])
      .filter(f => !f.has_video && f.has_audio)
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

    for (const f of audioFormats.slice(0, 1)) {
      try {
        const cdnUrl = await f.decipher(yt.session.player);
        if (!cdnUrl || typeof cdnUrl !== 'string') continue;
        formats.push({
          id: `yt_audio_${f.itag}`,
          quality: 'Audio Only',
          ext: 'mp3',
          mime: 'audio/mpeg',
          downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp3`,
        });
      } catch {
        // skip
      }
    }

    if (formats.length === 0) {
      throw new Error('No downloadable formats found. This video may be region-locked or age-restricted.');
    }

    // Lowest quality combined for in-browser preview
    const previewFormat = combined[combined.length - 1];
    let previewUrl = '';
    try {
      const raw = await previewFormat?.decipher(yt.session.player);
      previewUrl = typeof raw === 'string' ? raw : '';
    } catch {
      previewUrl = '';
    }

    return { title, thumbnail, previewUrl, formats };
  },
};
