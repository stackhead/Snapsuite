import ytdl from '@distube/ytdl-core';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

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
    const info = await ytdl.getInfo(url);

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
      throw new Error('No downloadable formats found');
    }

    // Preview: use lowest quality combined format
    const previewUrl = combined.length > 0 ? combined[combined.length - 1].url : '';

    return { title, thumbnail, previewUrl, formats };
  },
};
