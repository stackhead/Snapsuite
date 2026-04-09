import { NextRequest, NextResponse } from 'next/server';
import ytdl from '@distube/ytdl-core';

// ytdl-core requires Node.js runtime (not Edge)
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const platform = searchParams.get('platform');
  const origUrl = searchParams.get('url');         // original page URL (YouTube)
  const videoUrl = searchParams.get('videoUrl');   // direct CDN URL (TikTok / Instagram)
  const itag = searchParams.get('itag');
  const isAudio = searchParams.get('audio') === '1';
  const ext = searchParams.get('ext') || 'mp4';
  const rawTitle = searchParams.get('title') || 'video';
  const isPreview = searchParams.get('preview') === '1';

  const safeTitle = rawTitle.slice(0, 60).replace(/[^a-z0-9\-_\s]/gi, '').trim().replace(/\s+/g, '_');
  const filename = `${safeTitle || 'download'}.${isAudio ? 'mp3' : ext}`;

  try {
    // ── YouTube ──────────────────────────────────────────────────────────────
    if (platform === 'yt' && origUrl && itag) {
      const stream = ytdl(origUrl, { quality: parseInt(itag) });

      const readable = new ReadableStream({
        start(controller) {
          stream.on('data', (chunk: Buffer) => controller.enqueue(chunk));
          stream.on('end', () => controller.close());
          stream.on('error', (err: Error) => controller.error(err));
        },
        cancel() {
          stream.destroy();
        },
      });

      const headers = new Headers();
      headers.set('Content-Type', isAudio ? 'audio/mpeg' : 'video/mp4');
      if (!isPreview) {
        headers.set('Content-Disposition', `attachment; filename="${filename}"`);
      }

      return new NextResponse(readable, { status: 200, headers });
    }

    // ── TikTok / Instagram — proxy CDN URL ───────────────────────────────────
    if (videoUrl) {
      const decoded = decodeURIComponent(videoUrl);

      const upstream = await fetch(decoded, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          Referer: platform === 'tt' ? 'https://www.tiktok.com/' : 'https://www.instagram.com/',
        },
      });

      if (!upstream.ok) {
        throw new Error(`Upstream responded with ${upstream.status}`);
      }

      const contentType =
        upstream.headers.get('content-type') ||
        (ext === 'mp3' ? 'audio/mpeg' : 'video/mp4');
      const contentLength = upstream.headers.get('content-length');

      const headers = new Headers();
      headers.set('Content-Type', contentType);
      if (!isPreview) {
        headers.set('Content-Disposition', `attachment; filename="${filename}"`);
      }
      if (contentLength) headers.set('Content-Length', contentLength);

      return new NextResponse(upstream.body, { status: 200, headers });
    }

    return NextResponse.json({ error: 'Invalid download parameters' }, { status: 400 });
  } catch (err) {
    console.error('[download] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Download failed' },
      { status: 500 }
    );
  }
}
