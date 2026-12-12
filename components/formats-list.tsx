'use client';

import { useState } from 'react';
import { VideoFormat, Platform } from '@/lib/types';
import { Download, FileVideo, Music, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

interface FormatsListProps {
  formats: VideoFormat[];
  platform: Platform;
  previewUrl: string;
}

const platformColors: Record<Platform, string> = {
  yt: 'rgb(255, 0, 0)',
  tt: 'rgb(37, 244, 238)',
  ig: 'rgb(131, 58, 180)',
};

const platformText: Record<Platform, string> = {
  yt: 'text-red-600',
  tt: 'text-cyan-600',
  ig: 'text-purple-600',
};

function qualityBadgeColor(quality: string): string {
  if (quality.includes('1080') || quality.includes('2160') || quality.includes('1440'))
    return 'bg-purple-500/20 text-purple-700 border-purple-500/30';
  if (quality.includes('720'))
    return 'bg-blue-500/20 text-blue-700 border-blue-500/30';
  if (quality.includes('480') || quality.includes('360'))
    return 'bg-green-500/20 text-green-700 border-green-500/30';
  if (quality.toLowerCase().includes('audio') || quality.includes('mp3'))
    return 'bg-yellow-500/20 text-yellow-700 border-yellow-500/30';
  return 'bg-muted text-foreground/80 border-border';
}

export function FormatsList({ formats, platform, previewUrl }: FormatsListProps) {
  const [clickedId, setClickedId] = useState<string | null>(null);

  const videoFormats = formats.filter(f => f.ext !== 'mp3' && f.mime?.startsWith('video'));
  const audioFormats = formats.filter(f => f.ext === 'mp3' || f.mime?.startsWith('audio'));

  const handleDownload = (format: VideoFormat) => {
    setClickedId(format.id);
    toast.success(`Downloading ${format.quality}…`);
    // Let browser handle it natively via <a> click
    setTimeout(() => setClickedId(null), 2000);
  };

  const renderFormat = (format: VideoFormat) => {
    const isAudio = format.ext === 'mp3' || format.mime?.startsWith('audio');
    const isVideoOnly = format.quality.includes('(video only)');
    const isClicked = clickedId === format.id;
    const color = platformColors[platform];

    return (
      <div
        key={format.id}
        className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border hover:bg-muted/50 transition-colors group"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {isAudio ? (
            <Music className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <FileVideo className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-foreground truncate">
                {format.quality.replace(' (video only)', '')}
              </span>
              {isVideoOnly && (
                <span className="text-[10px] px-1.5 py-0.5 rounded border bg-orange-500/10 text-orange-700 border-orange-500/20 shrink-0">
                  video only
                </span>
              )}
              <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${qualityBadgeColor(format.quality)}`}>
                {format.ext.toUpperCase()}
              </span>
            </div>
            {format.sizeLabel && (
              <p className="text-xs text-muted-foreground mt-0.5">{format.sizeLabel}</p>
            )}
          </div>
        </div>

        <a
          href={format.downloadPath}
          download
          onClick={() => handleDownload(format)}
          className="ml-3 shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium text-foreground transition-opacity hover:opacity-80 active:opacity-60"
          style={{ backgroundColor: color }}
        >
          <Download className="h-3.5 w-3.5" />
          {isClicked ? 'Starting…' : 'Download'}
        </a>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Video preview */}
      {previewUrl ? (
        <div className="rounded-lg overflow-hidden bg-black/50 border border-border">
          <video
            src={previewUrl}
            controls
            className="w-full aspect-video"
            preload="metadata"
          >
            Your browser does not support video playback.
          </video>
        </div>
      ) : (
        <div className="rounded-lg bg-muted border border-border aspect-video flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <AlertCircle className="h-8 w-8" />
            <p className="text-sm">Preview unavailable</p>
          </div>
        </div>
      )}

      {/* Format sections */}
      <div className="space-y-4">
        {videoFormats.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
              Video — {videoFormats.length} {videoFormats.length === 1 ? 'option' : 'options'}
            </h4>
            <div className="space-y-2">
              {videoFormats.map(renderFormat)}
            </div>
          </div>
        )}

        {audioFormats.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
              Audio
            </h4>
            <div className="space-y-2">
              {audioFormats.map(renderFormat)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
