import { NextRequest, NextResponse } from 'next/server';
import { FetchRequest, FetchResponse } from '@/lib/types';
import { youtubeExtractor } from '@/lib/extractors/youtube';
import { tiktokExtractor } from '@/lib/extractors/tiktok';
import { instagramExtractor } from '@/lib/extractors/instagram';

export async function POST(request: NextRequest) {
  try {
    const body: FetchRequest = await request.json();
    const { platform, url } = body;

    if (!platform || !url) {
      return NextResponse.json(
        { error: 'Missing platform or URL' },
        { status: 400 }
      );
    }

    let extractorResult;

    switch (platform) {
      case 'yt':
        extractorResult = await youtubeExtractor.fetchInfo(url);
        break;
      case 'tt':
        extractorResult = await tiktokExtractor.fetchInfo(url);
        break;
      case 'ig':
        extractorResult = await instagramExtractor.fetchInfo(url);
        break;
      default:
        return NextResponse.json(
          { error: 'Invalid platform' },
          { status: 400 }
        );
    }

    const response: FetchResponse = {
      platform,
      url,
      ...extractorResult
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch video information' },
      { status: 500 }
    );
  }
}
