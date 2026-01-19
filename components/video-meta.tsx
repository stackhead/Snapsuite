'use client';

import { FetchResponse, Platform } from '@/lib/types';
import { Badge } from './ui/badge';
import Image from 'next/image';

interface VideoMetaProps {
  data: FetchResponse;
}

const platformLabels: Record<Platform, string> = {
  yt: 'YouTube',
  tt: 'TikTok',
  ig: 'Instagram'
};

const platformColors: Record<Platform, string> = {
  yt: 'bg-red-500/20 text-red-400 border-red-500/30',
  tt: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  ig: 'bg-purple-500/20 text-purple-400 border-purple-500/30'
};

export function VideoMeta({ data }: VideoMetaProps) {
  return (
    <div className="flex gap-4 p-4 rounded-lg bg-white/5 border border-white/10">
      <div className="relative w-32 h-32 flex-shrink-0 rounded-lg overflow-hidden bg-black/50">
        <Image
          src={data.thumbnail}
          alt={data.title}
          fill
          className="object-cover"
          unoptimized
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="text-lg font-semibold text-white line-clamp-2">
            {data.title}
          </h3>
          <Badge
            variant="outline"
            className={platformColors[data.platform]}
          >
            {platformLabels[data.platform]}
          </Badge>
        </div>
        <p className="text-sm text-gray-400 truncate">
          {data.url}
        </p>
      </div>
    </div>
  );
}
