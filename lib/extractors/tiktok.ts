import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

interface TikwmData {
  title: string;
  cover: string;
  play: string;
  wmplay: string;
  music: string;
  size: number;
  wm_size: number;
  music_info: { title: string };
}

interface TikwmResponse {
  code: number;
  msg: string;
  data: TikwmData;
}

export const tiktokExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (!hostname.includes('tiktok.com')) {
        return { valid: false, reason: 'Not a valid TikTok URL' };
      }

      if (!urlObj.pathname.includes('/video/') && !urlObj.pathname.includes('/@')) {
        return { valid: false, reason: 'URL must be a TikTok video link' };
      }

      return { valid: true };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    const res = await fetch('https://www.tikwm.com/api/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ url, hd: '1' }),
    });

    if (!res.ok) throw new Error('tikwm API request failed');

    const json: TikwmResponse = await res.json();
    if (json.code !== 0 || !json.data) {
      throw new Error(json.msg || 'Failed to fetch TikTok video');
    }

    const { title, cover, play, wmplay, music, size, wm_size } = json.data;

    const formats: VideoFormat[] = [
      {
        id: 'tt_nowm',
        quality: 'HD — No Watermark',
        ext: 'mp4',
        mime: 'video/mp4',
        sizeLabel: size ? `~${Math.round(size / 1024 / 1024)} MB` : undefined,
        downloadPath: `/api/download?platform=tt&videoUrl=${encodeURIComponent(play)}&title=${encodeURIComponent(title)}&ext=mp4`,
      },
      {
        id: 'tt_wm',
        quality: 'With Watermark',
        ext: 'mp4',
        mime: 'video/mp4',
        sizeLabel: wm_size ? `~${Math.round(wm_size / 1024 / 1024)} MB` : undefined,
        downloadPath: `/api/download?platform=tt&videoUrl=${encodeURIComponent(wmplay)}&title=${encodeURIComponent(title)}&ext=mp4`,
      },
      {
        id: 'tt_audio',
        quality: 'Audio Only',
        ext: 'mp3',
        mime: 'audio/mpeg',
        downloadPath: `/api/download?platform=tt&videoUrl=${encodeURIComponent(music)}&title=${encodeURIComponent(title)}&ext=mp3`,
      },
    ];

    return {
      title,
      thumbnail: cover,
      previewUrl: play,
      formats,
    };
  },
};
