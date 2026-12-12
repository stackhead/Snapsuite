import ytdl from '@distube/ytdl-core';
import { Innertube } from 'youtubei.js';
import { Extractor, ExtractorResult, VerifyResponse, VideoFormat } from '../types';
import { ytdlpJson, toExtractorResult } from '../ytdlp';

// ── Method 1: @distube/ytdl-core with browser agent ────────────────────────
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};
const agent = ytdl.createAgent();

async function fetchViaYtdlCore(url: string): Promise<ExtractorResult> {
  const info = await ytdl.getInfo(url, { agent, requestOptions: { headers: BROWSER_HEADERS } });
  const title = info.videoDetails.title || 'YouTube Video';
  const thumbnail = info.videoDetails.thumbnails?.length
    ? info.videoDetails.thumbnails[info.videoDetails.thumbnails.length - 1].url
    : '';

  const formats: VideoFormat[] = [];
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
      id: `yt_${f.itag}`, quality, ext: 'mp4', mime: 'video/mp4',
      sizeLabel: sizeBytes > 0 ? `~${Math.round(sizeBytes / 1024 / 1024)} MB` : undefined,
      downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(f.url)}&title=${encodeURIComponent(title)}&ext=mp4`,
    });
  }

  // Adaptive video-only fallback
  if (formats.length === 0) {
    const adaptive = info.formats.filter(f => f.hasVideo && f.container === 'mp4').sort((a, b) => (b.height || 0) - (a.height || 0));
    for (const f of adaptive) {
      const h = f.height || 0;
      if (seenQualities.has(h)) continue;
      seenQualities.add(h);
      formats.push({
        id: `yt_${f.itag}`, quality: `${f.qualityLabel || `${h}p`} (video only)`, ext: 'mp4', mime: 'video/mp4',
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(f.url)}&title=${encodeURIComponent(title)}&ext=mp4`,
      });
    }
  }

  // Audio
  const audio = info.formats.filter(f => !f.hasVideo && f.hasAudio).sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));
  if (audio.length > 0) {
    const af = audio[0];
    formats.push({
      id: `yt_audio_${af.itag}`, quality: `Audio Only (${af.audioBitrate || 128}kbps)`, ext: 'mp3', mime: 'audio/mpeg',
      downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(af.url)}&title=${encodeURIComponent(title)}&ext=mp3`,
    });
  }

  if (formats.length === 0) throw new Error('ytdl-core: no playable formats');
  return { title, thumbnail, previewUrl: combined[combined.length - 1]?.url || '', formats };
}

// ── Method 2: youtubei.js ──────────────────────────────────────────────────
async function fetchViaYoutubei(url: string): Promise<ExtractorResult> {
  const urlObj = new URL(url);
  let videoId = urlObj.searchParams.get('v');
  if (!videoId) {
    const parts = urlObj.pathname.split('/').filter(Boolean);
    if (urlObj.hostname.includes('youtu.be')) videoId = parts[0];
    else if (parts.includes('shorts')) videoId = parts[parts.indexOf('shorts') + 1];
  }
  if (!videoId) throw new Error('Could not extract video ID');

  const yt = await Innertube.create({ retrieve_player: true, generate_session_locally: true });
  const info = await yt.getBasicInfo(videoId);

  const title = info.basic_info.title || 'YouTube Video';
  const thumbs = info.basic_info.thumbnail;
  const thumbnail = thumbs?.length ? thumbs[thumbs.length - 1].url : '';
  const sd = info.streaming_data;
  if (!sd) throw new Error('No streaming data from youtubei');

  const formats: VideoFormat[] = [];
  const combined = (sd.formats || []).sort((a, b) => (b.height || 0) - (a.height || 0));

  for (const f of combined) {
    try {
      const cdnUrl = await f.decipher(yt.session.player);
      if (!cdnUrl || typeof cdnUrl !== 'string') continue;
      const quality = f.quality_label || (f.height ? `${f.height}p` : 'Standard');
      const sizeBytes = f.content_length ? Number(f.content_length) : 0;
      formats.push({
        id: `yt_${f.itag}`, quality, ext: 'mp4', mime: 'video/mp4',
        sizeLabel: sizeBytes > 0 ? `~${Math.round(sizeBytes / 1024 / 1024)} MB` : undefined,
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp4`,
      });
    } catch { /* skip */ }
  }

  const audioFormats = (sd.adaptive_formats || []).filter(f => !f.has_video && f.has_audio).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  for (const f of audioFormats.slice(0, 1)) {
    try {
      const cdnUrl = await f.decipher(yt.session.player);
      if (!cdnUrl || typeof cdnUrl !== 'string') continue;
      formats.push({
        id: `yt_audio_${f.itag}`, quality: 'Audio Only', ext: 'mp3', mime: 'audio/mpeg',
        downloadPath: `/api/download?platform=yt&videoUrl=${encodeURIComponent(cdnUrl)}&title=${encodeURIComponent(title)}&ext=mp3`,
      });
    } catch { /* skip */ }
  }

  if (formats.length === 0) throw new Error('youtubei: no formats deciphered');
  return { title, thumbnail, previewUrl: '', formats };
}

// ── Method 3: oEmbed fallback (metadata only) ──────────────────────────────
async function fetchOembedFallback(url: string): Promise<ExtractorResult> {
  const urlObj = new URL(url);
  let videoId = urlObj.searchParams.get('v');
  if (!videoId) {
    const parts = urlObj.pathname.split('/').filter(Boolean);
    if (urlObj.hostname.includes('youtu.be')) videoId = parts[0];
    else if (parts.includes('shorts')) videoId = parts[parts.indexOf('shorts') + 1];
  }
  if (!videoId) throw new Error('Could not extract video ID');

  const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
  if (!res.ok) throw new Error(`YouTube rejected request (${res.status})`);
  const oembed = await res.json();

  const ytUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const ssUrl = `https://ssyoutube.com/watch?v=${videoId}`;

  return {
    title: oembed.title || 'YouTube Video',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    previewUrl: '',
    formats: [
      {
        id: 'yt_ss_download', quality: 'Download via SSYouTube', ext: 'mp4', mime: 'video/mp4',
        downloadPath: ssUrl,
      },
      {
        id: 'yt_embed', quality: 'Watch on YouTube', ext: 'mp4', mime: 'video/mp4',
        downloadPath: ytUrl,
      },
    ],
  };
}

// ── Extractor: triple fallback chain ───────────────────────────────────────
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
    // Try 0: yt-dlp (most reliable; needs the yt-dlp binary installed)
    try {
      console.log('[YouTube] Trying yt-dlp...');
      return toExtractorResult('yt', url, await ytdlpJson(url));
    } catch (e0: any) {
      console.error('[YouTube] yt-dlp failed:', e0?.message);
    }

    // Try 1: @distube/ytdl-core
    try {
      console.log('[YouTube] Trying ytdl-core...');
      return await fetchViaYtdlCore(url);
    } catch (e1: any) {
      console.error('[YouTube] ytdl-core failed:', e1?.message);
    }

    // Try 2: youtubei.js
    try {
      console.log('[YouTube] Trying youtubei.js...');
      return await fetchViaYoutubei(url);
    } catch (e2: any) {
      console.error('[YouTube] youtubei.js failed:', e2?.message);
    }

    // Try 3: oEmbed metadata fallback
    try {
      console.log('[YouTube] Falling back to oEmbed...');
      return await fetchOembedFallback(url);
    } catch (e3: any) {
      console.error('[YouTube] oEmbed failed:', e3?.message);
      throw new Error('All YouTube extraction methods failed. YouTube may be blocking this server.');
    }
  },
};
