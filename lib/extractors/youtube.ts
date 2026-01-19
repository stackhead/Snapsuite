import { Extractor, VerifyResponse, ExtractorResult } from '../types';

export const youtubeExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (hostname.includes('youtube.com')) {
        const videoId = urlObj.searchParams.get('v');
        if (!videoId) {
          return { valid: false, reason: 'No video ID found in URL' };
        }
        return { valid: true };
      }

      if (hostname.includes('youtu.be')) {
        const pathParts = urlObj.pathname.split('/').filter(Boolean);
        if (pathParts.length === 0) {
          return { valid: false, reason: 'No video ID found in shortened URL' };
        }
        return { valid: true };
      }

      if (hostname.includes('youtube.com') && urlObj.pathname.includes('/shorts/')) {
        return { valid: true };
      }

      return { valid: false, reason: 'Not a valid YouTube URL' };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    await new Promise(resolve => setTimeout(resolve, 800));

    return {
      title: 'Amazing Cinematic Landscape - Sample YouTube Video',
      thumbnail: 'https://images.pexels.com/photos/417074/pexels-photo-417074.jpeg?auto=compress&cs=tinysrgb&w=600',
      previewUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      formats: [
        {
          id: 'yt_1080p_mp4',
          quality: '1080p',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~45 MB',
          downloadPath: '/api/download?id=yt_1080p_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'yt_720p_mp4',
          quality: '720p',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~28 MB',
          downloadPath: '/api/download?id=yt_720p_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'yt_480p_mp4',
          quality: '480p',
          ext: 'mp4',
          mime: 'video/mp4',
          sizeLabel: '~15 MB',
          downloadPath: '/api/download?id=yt_480p_mp4&url=' + encodeURIComponent(url)
        },
        {
          id: 'yt_audio_mp3',
          quality: 'Audio Only',
          ext: 'mp3',
          mime: 'audio/mpeg',
          sizeLabel: '~3.5 MB',
          downloadPath: '/api/download?id=yt_audio_mp3&url=' + encodeURIComponent(url)
        }
      ]
    };
  }
};
