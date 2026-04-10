import ytdl from '@distube/ytdl-core';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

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
    const info = await ytdl.getInfo(url);
    const title = info.videoDetails.title;
    const thumbs = info.videoDetails.thumbnails;
    const thumbnail = thumbs[thumbs.length - 1]?.url || '';

    const combined = ytdl.filterFormats(info.formats, 'videoandaudio')
      .sort((a, b) => {
        const qa = parseInt(a.qualityLabel) || 0;
        const qb = parseInt(b.qualityLabel) || 0;
        return qb - qa;
      });

    const formats: VideoFormat[] = combined.map(f => ({
      id: `yt_${f.itag}`,
      quality: f.qualityLabel || 'Standard',
      ext: 'mp4',
      mime: 'video/mp4',
      sizeLabel: f.contentLength ? `~${Math.round(parseInt(f.contentLength) / 1024 / 1024)} MB` : undefined,
      downloadPath: `/api/download?platform=yt&url=${encodeURIComponent(url)}&itag=${f.itag}&title=${encodeURIComponent(title)}&ext=mp4`,
    }));

    const audioFormat = ytdl.filterFormats(info.formats, 'audioonly')
      .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0];

    if (audioFormat) {
      formats.push({
        id: `yt_audio_${audioFormat.itag}`,
        quality: 'Audio Only',
        ext: 'mp3',
        mime: 'audio/mpeg',
        downloadPath: `/api/download?platform=yt&url=${encodeURIComponent(url)}&itag=${audioFormat.itag}&title=${encodeURIComponent(title)}&ext=mp3&audio=1`,
      });
    }

    if (formats.length === 0) {
      throw new Error('No downloadable formats found. Video may be age-restricted or unavailable.');
    }

    return { title, thumbnail, previewUrl: '', formats };
  },
};
