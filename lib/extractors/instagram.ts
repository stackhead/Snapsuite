import { instagramGetUrl } from 'instagram-url-direct';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';

export const instagramExtractor: Extractor = {
  verifyUrl: (url: string): VerifyResponse => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.toLowerCase();

      if (!hostname.includes('instagram.com')) {
        return { valid: false, reason: 'Not a valid Instagram URL' };
      }

      const pathname = urlObj.pathname;
      if (
        !pathname.includes('/reel/') &&
        !pathname.includes('/p/') &&
        !pathname.includes('/tv/')
      ) {
        return { valid: false, reason: 'URL must be a reel, post, or IGTV video' };
      }

      return { valid: true };
    } catch {
      return { valid: false, reason: 'Invalid URL format' };
    }
  },

  fetchInfo: async (url: string): Promise<ExtractorResult> => {
    let result;
    try {
      result = await instagramGetUrl(url);
    } catch (err: any) {
      console.error('instagram-url-direct error:', err);
      throw new Error(`Instagram fetch failed: ${err?.message || 'Unknown error'}. The post may be private or the URL invalid.`);
    }

    if (!result || !result.url_list || result.url_list.length === 0) {
      console.error('instagram-url-direct empty result:', JSON.stringify(result));
      throw new Error('No media found. Post may be private or unsupported.');
    }

    // Filter to video URLs only
    const videoDetails = result.media_details?.filter(m => m.type === 'video') || [];
    const videoUrls =
      videoDetails.length > 0
        ? videoDetails.map(m => m.url)
        : result.url_list.filter(u => u.includes('.mp4') || !u.includes('.jpg'));

    if (videoUrls.length === 0) {
      throw new Error('No video found in this post. It may be an image-only post.');
    }

    const thumbnail =
      videoDetails[0]?.thumbnail ||
      result.media_details?.find(m => m.type === 'image')?.url ||
      '';

    const username = result.post_info?.owner_username || 'instagram';
    const title = `@${username} — Instagram Video`;

    const formats: VideoFormat[] = videoUrls.map((videoUrl, i) => ({
      id: `ig_${i}`,
      quality: videoUrls.length > 1 ? `Video ${i + 1}` : 'Best Quality',
      ext: 'mp4',
      mime: 'video/mp4',
      downloadPath: videoUrl,
    }));

    return {
      title,
      thumbnail,
      previewUrl: videoUrls[0],
      formats,
    };
  },
};
