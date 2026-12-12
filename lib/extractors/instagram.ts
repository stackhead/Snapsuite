import { instagramGetUrl } from 'instagram-url-direct';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';
import { ytdlpJson, toExtractorResult, YtdlpMissingError } from '../ytdlp';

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
    // Try yt-dlp first (supports YTDLP_COOKIES for logged-in access)
    let ytdlpError = '';
    try {
      return toExtractorResult('ig', url, await ytdlpJson(url));
    } catch (e: any) {
      ytdlpError = e instanceof YtdlpMissingError ? '' : e?.message || '';
      console.error('[Instagram] yt-dlp failed:', e?.message);
    }

    let result;
    try {
      result = await instagramGetUrl(url);
    } catch (err: any) {
      console.error('instagram-url-direct error:', err);
      const hint = /login|rate-limit|cookies/i.test(ytdlpError)
        ? ' Instagram wants a login: export your Instagram cookies to a cookies.txt file and set YTDLP_COOKIES in .env.local.'
        : ' The post may be private or the URL invalid.';
      throw new Error(`Instagram fetch failed: ${ytdlpError || err?.message || 'Unknown error'}.${hint}`);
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
