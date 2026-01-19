import { NextRequest, NextResponse } from 'next/server';
import { VerifyRequest, VerifyResponse } from '@/lib/types';
import { youtubeExtractor } from '@/lib/extractors/youtube';
import { tiktokExtractor } from '@/lib/extractors/tiktok';
import { instagramExtractor } from '@/lib/extractors/instagram';

export async function POST(request: NextRequest) {
  try {
    const body: VerifyRequest = await request.json();
    const { platform, url } = body;

    if (!platform || !url) {
      return NextResponse.json(
        { valid: false, reason: 'Missing platform or URL' },
        { status: 400 }
      );
    }

    let result: VerifyResponse;

    switch (platform) {
      case 'yt':
        result = youtubeExtractor.verifyUrl(url);
        break;
      case 'tt':
        result = tiktokExtractor.verifyUrl(url);
        break;
      case 'ig':
        result = instagramExtractor.verifyUrl(url);
        break;
      default:
        return NextResponse.json(
          { valid: false, reason: 'Invalid platform' },
          { status: 400 }
        );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Verify error:', error);
    return NextResponse.json(
      { valid: false, reason: 'Server error during verification' },
      { status: 500 }
    );
  }
}
