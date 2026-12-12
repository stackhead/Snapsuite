'use client';

import { FetchResponse, Platform } from '@/lib/types';
import { Badge } from './ui/badge';
import { ImageIcon } from 'lucide-react';
import { useState } from 'react';

interface VideoMetaProps {
  data: FetchResponse;
}

const platformLabels: Record<Platform, string> = {
  yt: 'YouTube',
  tt: 'TikTok',
  ig: 'Instagram',
};

const platformColors: Record<Platform, string> = {
  yt: 'bg-red-500/20 text-red-600 border-red-500/30',
  tt: 'bg-cyan-500/20 text-cyan-600 border-cyan-500/30',
  ig: 'bg-purple-500/20 text-purple-600 border-purple-500/30',
};

function proxied(url: string) {
  return `/api/proxy-thumbnail?url=${encodeURIComponent(url)}`;
}

export function VideoMeta({ data }: VideoMetaProps) {
  const [imgError, setImgError] = useState(false);
  const src = proxied(data.thumbnail);

  return (
    <div className="flex gap-4 p-4 rounded-lg bg-muted/50 border border-border">
      <div className="relative w-32 h-32 flex-shrink-0 rounded-lg overflow-hidden bg-black/50 flex items-center justify-center">
        {imgError ? (
          <ImageIcon className="h-10 w-10 text-muted-foreground/80" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={data.title}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="text-lg font-semibold text-foreground line-clamp-2">{data.title}</h3>
          <Badge variant="outline" className={platformColors[data.platform]}>
            {platformLabels[data.platform]}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground truncate">{data.url}</p>
      </div>
    </div>
  );
}
