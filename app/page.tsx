'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Platform, FetchResponse, HistoryItem, VerifyResponse } from '@/lib/types';
import { TabHeader } from '@/components/tab-header';
import { UrlInputCard } from '@/components/url-input-card';
import { VideoMeta } from '@/components/video-meta';
import { FormatsList } from '@/components/formats-list';
import { HistoryDrawer } from '@/components/history-drawer';
import { toast } from 'sonner';

const HISTORY_KEY = 'snapsuite_history';
const MAX_HISTORY = 20;

export default function Home() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<Platform>('yt');
  const [isLoading, setIsLoading] = useState(false);
  const [validationStatus, setValidationStatus] = useState<VerifyResponse | null>(null);
  const [videoData, setVideoData] = useState<FetchResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['yt', 'tt', 'ig'].includes(tab)) {
      setActiveTab(tab as Platform);
    }
  }, [searchParams]);

  useEffect(() => {
    const stored = localStorage.getItem(HISTORY_KEY);
    if (stored) {
      try {
        setHistory(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to parse history:', e);
      }
    }
  }, []);

  const handleTabChange = (tab: Platform) => {
    setActiveTab(tab);
    router.push(`?tab=${tab}`);
    setValidationStatus(null);
    setVideoData(null);
  };

  const addToHistory = (item: Omit<HistoryItem, 'timestamp'>) => {
    const newItem: HistoryItem = {
      ...item,
      timestamp: Date.now()
    };

    const updatedHistory = [newItem, ...history.filter(h => h.url !== item.url)].slice(0, MAX_HISTORY);
    setHistory(updatedHistory);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updatedHistory));
  };

  const handleVerify = async (url: string) => {
    setIsLoading(true);
    setValidationStatus(null);
    setVideoData(null);

    try {
      const verifyRes = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: activeTab, url })
      });

      const verifyData: VerifyResponse = await verifyRes.json();
      setValidationStatus(verifyData);

      if (!verifyData.valid) {
        toast.error(verifyData.reason || 'Invalid URL');
        return;
      }

      const fetchRes = await fetch('/api/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: activeTab, url })
      });

      if (!fetchRes.ok) {
        throw new Error('Failed to fetch video data');
      }

      const fetchData: FetchResponse = await fetchRes.json();
      setVideoData(fetchData);

      addToHistory({
        platform: activeTab,
        url,
        title: fetchData.title
      });

      toast.success('Video loaded successfully!');
    } catch (error) {
      console.error('Error:', error);
      toast.error('Failed to fetch video information');
      setValidationStatus({ valid: false, reason: 'Failed to fetch video information' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleHistorySelect = (item: HistoryItem) => {
    if (item.platform !== activeTab) {
      handleTabChange(item.platform);
    }
    handleVerify(item.url);
  };

  const handleClearHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
    toast.success('History cleared');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B0F19] via-[#0F1419] to-[#0B0F19]">
      <TabHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onHistoryClick={() => setHistoryOpen(true)}
      />

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-3xl mx-auto">
          <div className="bg-[#111827] rounded-xl border border-white/10 shadow-2xl p-6 space-y-6">
            <UrlInputCard
              platform={activeTab}
              onVerify={handleVerify}
              isLoading={isLoading}
              validationStatus={validationStatus}
            />

            {videoData && (
              <>
                <VideoMeta data={videoData} />
                <FormatsList
                  formats={videoData.formats}
                  platform={videoData.platform}
                  previewUrl={videoData.previewUrl}
                />
              </>
            )}
          </div>

          <footer className="mt-8 text-center text-sm text-gray-500">
            Private tool • For personal use only
          </footer>
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        history={history}
        onSelectItem={handleHistorySelect}
        onClearHistory={handleClearHistory}
      />
    </div>
  );
}
