import { Extractor, VerifyResponse, ExtractorResult } from '../types';

export const instagramExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (!hostname.includes('instagram.com')) {
        return { valid: false, reason: 'Not a valid Instagram URL' };
      }

      const pathname = urlObj.pathname;
      if (!pathname.includes('/reel/') && !pathname.includes('/p/') && !pathname.includes('/tv/')) {
        return { valid: false, reason: 'URL must be a reel, post, or TV video' };
      }

      return { valid: true };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    await new Promise(resolve => setTimeout(resolve, 900));

    return {
      title: 'Beautiful Sunset Timelapse - Sample Instagram Reel',
      thumbnail: 'https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=600',
      previewUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      formats: [
        {
          id: 'ig_high_mp4',
          quality: 'High Quality',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~18 MB',
          downloadPath: '/api/download?id=ig_high_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'ig_medium_mp4',
          quality: 'Medium Quality',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~10 MB',
          downloadPath: '/api/download?id=ig_medium_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'ig_low_mp4',
          quality: 'Low Quality',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~5 MB',
          downloadPath: '/api/download?id=ig_low_mp4&url=' + encodeURIComponent(url)
        }
      ]
    };
  }
};
