import { NextRequest, NextResponse } from 'next/server';
import ytdl from '@distube/ytdl-core';
import { spawn } from 'child_process';
import { createReadStream, promises as fsp } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { YTDLP, baseArgs, formatSelector } from '@/lib/ytdlp';

// Download with yt-dlp into a temp folder, then stream the file and clean up.
async function ytdlpDownload(pageUrl: string, height: number, audio: boolean): Promise<{ file: string; dir: string }> {
  const dir = await fsp.mkdtemp(path.join(tmpdir(), 'snapsuite-'));
  const args = [...baseArgs(), ...formatSelector(height, audio), '-o', path.join(dir, 'media.%(ext)s'), pageUrl];
  try {
  await new Promise<void>((resolve, reject) => {
    let err = '';
    const p = spawn(YTDLP, args);
    const timer = setTimeout(() => p.kill('SIGKILL'), 10 * 60 * 1000);
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(new Error((err.match(/ERROR: (.*)/)?.[1] || `yt-dlp exited with ${code}`).slice(0, 300)));
    });
  });
  const files = (await fsp.readdir(dir)).filter((f) => !f.endsWith('.part'));
  if (!files.length) throw new Error('yt-dlp produced no file');
  return { file: path.join(dir, files[0]), dir };
  } catch (e) {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
    throw e;
  }
}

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
    // ── YouTube / Instagram via yt-dlp ───────────────────────────────────────
    if ((platform === 'yt' || platform === 'ig') && origUrl && (searchParams.has('h') || isAudio)) {
      const { file, dir } = await ytdlpDownload(origUrl, parseInt(searchParams.get('h') || '0') || 0, isAudio);
      const stat = await fsp.stat(file);
      const realExt = path.extname(file).slice(1) || ext;
      const cleanup = () => fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
      const node = createReadStream(file);
      const readable = new ReadableStream({
        start(controller) {
          node.on('data', (chunk) => controller.enqueue(chunk));
          node.on('end', () => { controller.close(); cleanup(); });
          node.on('error', (e) => { controller.error(e); cleanup(); });
        },
        cancel() { node.destroy(); cleanup(); },
      });
      const headers = new Headers();
      headers.set('Content-Type', isAudio ? (realExt === 'mp3' ? 'audio/mpeg' : 'audio/mp4') : 'video/mp4');
      headers.set('Content-Length', String(stat.size));
      if (!isPreview) headers.set('Content-Disposition', `attachment; filename="${safeTitle || 'download'}.${realExt}"`);
      return new NextResponse(readable, { status: 200, headers });
    }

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
