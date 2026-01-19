import { Extractor, VerifyResponse, ExtractorResult } from '../types';

export const tiktokExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (!hostname.includes('tiktok.com')) {
        return { valid: false, reason: 'Not a valid TikTok URL' };
      }

      if (!urlObj.pathname.includes('/video/') && !urlObj.pathname.includes('/@')) {
        return { valid: false, reason: 'URL must contain a video link' };
      }

      return { valid: true };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    await new Promise(resolve => setTimeout(resolve, 700));

    return {
      title: 'Epic Dance Move Tutorial - Sample TikTok',
      thumbnail: 'https://images.pexels.com/photos/3585088/pexels-photo-3585088.jpeg?auto=compress&cs=tinysrgb&w=600',
      previewUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
      formats: [
        {
          id: 'tt_hd_mp4',
          quality: 'HD',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~12 MB',
          downloadPath: '/api/download?id=tt_hd_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'tt_sd_mp4',
          quality: 'SD',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~6 MB',
          downloadPath: '/api/download?id=tt_sd_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'tt_watermark_mp4',
          quality: 'With Watermark',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~8 MB',
          downloadPath: '/api/download?id=tt_watermark_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'tt_audio_mp3',
          quality: 'Audio Only',
          ext: 'mp3',
          mime: 'audio/mpeg',
          sizeLabel: '~2 MB',
          downloadPath: '/api/download?id=tt_audio_mp3&url=' + encodeURIComponent(url)
        }
      ]
    };
  }
};
