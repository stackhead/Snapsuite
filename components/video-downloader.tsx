'use client';

import { useEffect, useState } from 'react';
import { History, Play, Music2, Camera } from 'lucide-react';
import { toast } from 'sonner';
import type { Platform, FetchResponse, HistoryItem, VerifyResponse } from '@/lib/types';
import { UrlInputCard } from '@/components/url-input-card';
import { VideoMeta } from '@/components/video-meta';
import { FormatsList } from '@/components/formats-list';
import { HistoryDrawer } from '@/components/history-drawer';

const HISTORY_KEY = 'snapsuite_history';
const MAX_HISTORY = 20;

const PLATFORMS: { id: Platform; label: string; Icon: typeof Play; color: string }[] = [
  { id: 'yt', label: 'YouTube', Icon: Play, color: '#ff0000' },
  { id: 'tt', label: 'TikTok', Icon: Music2, color: '#25f4ee' },
  { id: 'ig', label: 'Instagram', Icon: Camera, color: '#833ab4' },
];

function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex gap-3 items-start">
        <div className="w-[132px] h-[132px] rounded-lg bg-muted shrink-0" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-4 bg-muted rounded w-3/4" />
          <div className="h-4 bg-muted rounded w-1/2" />
        </div>
      </div>
      <div className="rounded-lg bg-muted aspect-video w-full" />
    </div>
  );
}

export function VideoDownloader() {
  const [platform, setPlatform] = useState<Platform>('yt');
  const [isLoading, setIsLoading] = useState(false);
  const [validationStatus, setValidationStatus] = useState<VerifyResponse | null>(null);
  const [videoData, setVideoData] = useState<FetchResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lastUrl, setLastUrl] = useState('');
  const [pendingUrl, setPendingUrl] = useState('');

  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_KEY);
      if (stored) setHistory(JSON.parse(stored));
    } catch {}
  }, []);

  const switchPlatform = (p: Platform) => {
    setPlatform(p);
    setValidationStatus(null);
    setVideoData(null);
  };

  const addToHistory = (item: Omit<HistoryItem, 'timestamp'>) => {
    const next = [{ ...item, timestamp: Date.now() }, ...history.filter(h => h.url !== item.url)].slice(0, MAX_HISTORY);
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch {}
  };

  const handleVerify = async (url: string, p: Platform = platform) => {
    setIsLoading(true);
    setValidationStatus(null);
    setVideoData(null);
    setLastUrl(url);
    try {
      const verifyRes = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: p, url }),
      });
      if (!verifyRes.ok) throw new Error('Verification service unavailable');
      const verifyData: VerifyResponse = await verifyRes.json();
      setValidationStatus(verifyData);
      if (!verifyData.valid) {
        toast.error(verifyData.reason || 'Invalid URL');
        return;
      }
      const fetchRes = await fetch('/api/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: p, url }),
      });
      if (!fetchRes.ok) {
        const err = await fetchRes.json().catch(() => ({}));
        throw new Error(err.error || `Server error (${fetchRes.status})`);
      }
      const data: FetchResponse = await fetchRes.json();
      if (!data.formats?.length) throw new Error('No downloadable formats found for this video.');
      setVideoData(data);
      addToHistory({ platform: p, url, title: data.title });
      toast.success(`${data.formats.length} format${data.formats.length > 1 ? 's' : ''} found`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch video';
      toast.error(message);
      setValidationStatus({ valid: false, reason: message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 flex-wrap">
        {PLATFORMS.map(({ id, label, Icon, color }) => (
          <button
            key={id}
            onClick={() => switchPlatform(id)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm border transition-colors ${
              platform === id ? 'border-input bg-muted text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="h-4 w-4" style={{ color }} />
            {label}
          </button>
        ))}
        <button
          onClick={() => setHistoryOpen(true)}
          className="ml-auto flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <History className="h-4 w-4" /> History
        </button>
      </div>

      <UrlInputCard
        platform={platform}
        onVerify={u => handleVerify(u)}
        isLoading={isLoading}
        validationStatus={validationStatus}
        onRetry={lastUrl ? () => handleVerify(lastUrl) : undefined}
        externalUrl={pendingUrl}
        onPlatformDetect={(detected, url) => {
          setPendingUrl(url);
          switchPlatform(detected);
          toast.info(`Switched to ${PLATFORMS.find(p => p.id === detected)?.label}`);
        }}
      />
      {isLoading && <LoadingSkeleton />}
      {!isLoading && videoData && (
        <>
          <VideoMeta data={videoData} />
          <FormatsList formats={videoData.formats} platform={videoData.platform} previewUrl={videoData.previewUrl} />
        </>
      )}

      <HistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        history={history}
        onSelectItem={item => {
          switchPlatform(item.platform);
          setPendingUrl(item.url);
          handleVerify(item.url, item.platform);
        }}
        onClearHistory={() => {
          setHistory([]);
          try { localStorage.removeItem(HISTORY_KEY); } catch {}
          toast.success('History cleared');
        }}
      />
    </div>
  );
}
