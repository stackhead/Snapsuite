'use client';

import { useState, useEffect } from 'react';
import { Platform } from '@/lib/types';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Loader2, Search, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

interface UrlInputCardProps {
  platform: Platform;
  onVerify: (url: string) => Promise<void>;
  isLoading: boolean;
  validationStatus: { valid: boolean; reason?: string } | null;
  onRetry?: () => void;
  externalUrl?: string;
  onPlatformDetect?: (platform: Platform, url: string) => void;
}

function detectPlatform(url: string): Platform | null {
  if (/youtube\.com|youtu\.be/i.test(url)) return 'yt';
  if (/tiktok\.com/i.test(url)) return 'tt';
  if (/instagram\.com/i.test(url)) return 'ig';
  return null;
}

const placeholders: Record<Platform, string> = {
  yt: 'https://www.youtube.com/watch?v=...',
  tt: 'https://www.tiktok.com/@user/video/...',
  ig: 'https://www.instagram.com/reel/...',
};

const colors: Record<Platform, string> = {
  yt: 'rgb(255, 0, 0)',
  tt: 'rgb(37, 244, 238)',
  ig: 'rgb(131, 58, 180)',
};

export function UrlInputCard({ platform, onVerify, isLoading, validationStatus, onRetry, externalUrl, onPlatformDetect }: UrlInputCardProps) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (externalUrl) setUrl(externalUrl);
  }, [externalUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) await onVerify(url.trim());
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <Input
          type="url"
          value={url}
          onChange={(e) => {
            const val = e.target.value;
            setUrl(val);
            const detected = detectPlatform(val);
            if (detected && detected !== platform) onPlatformDetect?.(detected, val);
          }}
          placeholder={placeholders[platform]}
          className="flex-1 bg-muted/50 border-border text-foreground placeholder:text-muted-foreground focus:border-primary"
          disabled={isLoading}
        />
        <Button
          type="submit"
          disabled={isLoading || !url.trim()}
          className="px-6 shrink-0"
          style={{ backgroundColor: colors[platform], color: 'white' }}
        >
          {isLoading ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Fetching…</>
          ) : (
            <><Search className="mr-2 h-4 w-4" />Fetch</>
          )}
        </Button>
      </form>

      {validationStatus && !isLoading && (
        <div className={`flex items-start gap-2 p-3 rounded-lg border text-sm ${
          validationStatus.valid
            ? 'bg-green-500/10 border-green-500/20 text-green-600'
            : 'bg-red-500/10 border-red-500/20 text-red-600'
        }`}>
          {validationStatus.valid
            ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            : <XCircle className="h-4 w-4 shrink-0 mt-0.5" />}
          <div className="flex-1">
            <p className="font-medium">{validationStatus.valid ? 'URL valid' : 'Error'}</p>
            {validationStatus.reason && (
              <p className="text-xs opacity-80 mt-0.5">{validationStatus.reason}</p>
            )}
          </div>
          {!validationStatus.valid && onRetry && (
            <button onClick={onRetry} className="shrink-0 flex items-center gap-1 text-xs opacity-70 hover:opacity-100 transition-opacity mt-0.5">
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
