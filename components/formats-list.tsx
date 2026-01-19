'use client';

import { useState } from 'react';
import { VideoFormat, Platform } from '@/lib/types';
import { Button } from './ui/button';
import { Download, Loader2, FileVideo, Music } from 'lucide-react';
import { toast } from 'sonner';

interface FormatsListProps {
  formats: VideoFormat[];
  platform: Platform;
  previewUrl: string;
}

const platformColors: Record<Platform, string> = {
  yt: 'rgb(255, 0, 0)',
  tt: 'rgb(37, 244, 238)',
  ig: 'rgb(131, 58, 180)'
};

export function FormatsList({ formats, platform, previewUrl }: FormatsListProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownload = async (format: VideoFormat) => {
    try {
      setDownloadingId(format.id);
      toast.info('Download started...');

      const response = await fetch(format.downloadPath);
      if (!response.ok) throw new Error('Download failed');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `video_${Date.now()}.${format.ext}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success('Download completed!');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg overflow-hidden bg-black/50 border border-white/10">
        <video
          src={previewUrl}
          controls
          className="w-full aspect-video"
          preload="metadata"
        >
          Your browser does not support video playback.
        </video>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium text-gray-400 uppercase tracking-wide">
          Available Formats
        </h4>
        <div className="space-y-2">
          {formats.map((format) => {
            const isAudio = format.ext === 'mp3';
            const isDownloading = downloadingId === format.id;

            return (
              <div
                key={format.id}
                className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center gap-3 flex-1">
                  {isAudio ? (
                    <Music className="h-5 w-5 text-gray-400" />
                  ) : (
                    <FileVideo className="h-5 w-5 text-gray-400" />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white">
                        {format.quality}
                      </span>
                      <span className="text-xs text-gray-500">
                        {format.ext.toUpperCase()}
                      </span>
                    </div>
                    {format.sizeLabel && (
                      <span className="text-xs text-gray-400">
                        {format.sizeLabel}
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleDownload(format)}
                  disabled={isDownloading}
                  className="ml-4"
                  style={{
                    backgroundColor: platformColors[platform],
                    color: 'white'
                  }}
                >
                  {isDownloading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Downloading
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-4 w-4" />
                      Download
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
