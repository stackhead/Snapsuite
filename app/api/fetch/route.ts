import { NextRequest, NextResponse } from 'next/server';
import { FetchRequest, FetchResponse } from '@/lib/types';
import { youtubeExtractor } from '@/lib/extractors/youtube';
import { tiktokExtractor } from '@/lib/extractors/tiktok';
import { instagramExtractor } from '@/lib/extractors/instagram';

const PLATFORM_NAMES: Record<string, string> = {
  yt: 'YouTube',
  tt: 'TikTok',
  ig: 'Instagram',
};

function classifyError(err: any): { status: number; error: string; code: string } {
  const msg = (err?.message || '').toLowerCase();

  // Rate limiting
  if (msg.includes('rate') || msg.includes('429') || msg.includes('too many'))
    return { status: 429, error: err.message, code: 'RATE_LIMITED' };

  // Auth / login required
  if (msg.includes('login') || msg.includes('auth') || msg.includes('sign in') || msg.includes('401'))
    return { status: 401, error: err.message, code: 'AUTH_REQUIRED' };

  // Forbidden / geo-blocked / age-restricted
  if (msg.includes('private') || msg.includes('403') || msg.includes('age') || msg.includes('restricted') || msg.includes('unavailable'))
    return { status: 403, error: err.message, code: 'FORBIDDEN' };

  // Not found
  if (msg.includes('not found') || msg.includes('404') || msg.includes('no video') || msg.includes('no media') || msg.includes('does not exist'))
    return { status: 404, error: err.message, code: 'NOT_FOUND' };

  // Network / timeout
  if (msg.includes('timeout') || msg.includes('econnrefused') || msg.includes('enotfound') || msg.includes('fetch failed') || msg.includes('network'))
    return { status: 502, error: err.message, code: 'NETWORK_ERROR' };

  // Default: internal error
  return { status: 500, error: err.message || 'Unknown error', code: 'INTERNAL_ERROR' };
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    let body: FetchRequest;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body', code: 'BAD_REQUEST', status: 400 },
        { status: 400 }
      );
    }

    const { platform, url } = body;

    if (!platform || !url) {
      return NextResponse.json(
        { error: 'Missing platform or URL', code: 'BAD_REQUEST', status: 400 },
        { status: 400 }
      );
    }

    if (!['yt', 'tt', 'ig'].includes(platform)) {
      return NextResponse.json(
        { error: `Invalid platform "${platform}". Use: yt, tt, ig`, code: 'BAD_REQUEST', status: 400 },
        { status: 400 }
      );
    }

    const platformName = PLATFORM_NAMES[platform] || platform;
    const extractor = platform === 'yt' ? youtubeExtractor : platform === 'tt' ? tiktokExtractor : instagramExtractor;

    // Verify URL first
    const verify = extractor.verifyUrl(url);
    if (!verify.valid) {
      return NextResponse.json(
        { error: verify.reason || `Invalid ${platformName} URL`, code: 'INVALID_URL', status: 400 },
        { status: 400 }
      );
    }

    // Fetch video info
    const extractorResult = await extractor.fetchInfo(url);

    const response: FetchResponse = {
      platform,
      url,
      ...extractorResult,
    };

    const elapsed = Date.now() - startTime;
    console.log(`[${platformName}] Fetched OK in ${elapsed}ms — ${extractorResult.title}`);

    return NextResponse.json(response);

  } catch (error: any) {
    const elapsed = Date.now() - startTime;
    const { status, error: errorMsg, code } = classifyError(error);

    console.error(`[FETCH ERROR] ${code} (${status}) in ${elapsed}ms:`, error?.message || error);

    return NextResponse.json(
      {
        error: errorMsg,
        code,
        status,
        elapsed: `${elapsed}ms`,
      },
      { status }
    );
  }
}
