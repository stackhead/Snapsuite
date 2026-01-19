'use client';

import { useState } from 'react';
import { Platform } from '@/lib/types';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Loader2, Search, CheckCircle2, XCircle } from 'lucide-react';

interface UrlInputCardProps {
  platform: Platform;
  onVerify: (url: string) => Promise<void>;
  isLoading: boolean;
  validationStatus: { valid: boolean; reason?: string } | null;
}

const placeholders: Record<Platform, string> = {
  yt: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  tt: 'https://www.tiktok.com/@user/video/1234567890',
  ig: 'https://www.instagram.com/reel/ABC123/'
};

const colors: Record<Platform, string> = {
  yt: 'rgb(255, 0, 0)',
  tt: 'rgb(37, 244, 238)',
  ig: 'rgb(131, 58, 180)'
};

export function UrlInputCard({ platform, onVerify, isLoading, validationStatus }: UrlInputCardProps) {
  const [url, setUrl] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) {
      await onVerify(url.trim());
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex gap-2">
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={placeholders[platform]}
            className="flex-1 bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-white/20"
            disabled={isLoading}
          />
          <Button
            type="submit"
            disabled={isLoading || !url.trim()}
            className="px-6"
            style={{
              backgroundColor: colors[platform],
              color: 'white'
            }}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Fetching...
              </>
            ) : (
              <>
                <Search className="mr-2 h-4 w-4" />
                Verify
              </>
            )}
          </Button>
        </div>
      </form>

      {validationStatus && (
        <div
          className={`flex items-start gap-2 p-3 rounded-lg border ${
            validationStatus.valid
              ? 'bg-green-500/10 border-green-500/20 text-green-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          }`}
        >
          {validationStatus.valid ? (
            <CheckCircle2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
          )}
          <div className="text-sm">
            <p className="font-medium">
              {validationStatus.valid ? 'Valid URL' : 'Invalid URL'}
            </p>
            {validationStatus.reason && (
              <p className="text-xs opacity-80 mt-1">{validationStatus.reason}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
