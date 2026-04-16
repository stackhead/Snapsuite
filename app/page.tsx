'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Platform, Tab, FetchResponse, HistoryItem, VerifyResponse } from '@/lib/types';
import { TabHeader } from '@/components/tab-header';
import { UrlInputCard } from '@/components/url-input-card';
import { VideoMeta } from '@/components/video-meta';
import { FormatsList } from '@/components/formats-list';
import { HistoryDrawer } from '@/components/history-drawer';
import { ImageResizer } from '@/components/image-resizer';
import { ImageToPdf } from '@/components/image-to-pdf';
import { ImageBgRemove } from '@/components/image-bg-remove';
import { FormatConverter } from '@/components/format-converter';
import { VideoAudio } from '@/components/video-audio';
import { HtmlPreview } from '@/components/html-preview';
import { ImageUpscaler } from '@/components/image-upscaler';
import { FoodTool } from '@/components/food-tool';
import { PersonalityTool } from '@/components/personality-tool';
import { PasswordGen } from '@/components/password-gen';
import { BillSplitter } from '@/components/bill-splitter';
import { UnitConverter } from '@/components/unit-converter';
import { SleepCalc } from '@/components/sleep-calc';
import { BmiCalc } from '@/components/bmi-calc';
import { DecisionSpinner } from '@/components/decision-spinner';
import { PomodoroTimer } from '@/components/pomodoro-timer';
import { Notepad } from '@/components/notepad';
import { ReadingTime } from '@/components/reading-time';
import { HabitTracker } from '@/components/habit-tracker';
import { TipCalculator } from '@/components/tip-calculator';
import { LoanCalc } from '@/components/loan-calc';
import { SavingsGoal } from '@/components/savings-goal';
import { WaterTracker } from '@/components/water-tracker';
import { CalorieEst } from '@/components/calorie-est';
import { AgeCalc } from '@/components/age-calc';
import { WorldClock } from '@/components/world-clock';
import { Countdown } from '@/components/countdown';
import { NamePicker } from '@/components/name-picker';
import { QrGenerator } from '@/components/qr-generator';
import { ColorPicker } from '@/components/color-picker';
import { WordCounter } from '@/components/word-counter';
import { JsonFormatter } from '@/components/json-formatter';
import { Base64Tool } from '@/components/base64-tool';
import { RegexTester } from '@/components/regex-tester';
import { CoinDice } from '@/components/coin-dice';
import { NumberGuess } from '@/components/number-guess';
import { ZodiacFinder } from '@/components/zodiac';
import { PdfOrganizer } from '@/components/pdf-organizer';
import { toast } from 'sonner';

const HISTORY_KEY = 'snapsuite_history';
const MAX_HISTORY = 20;
const VIDEO_TABS: Tab[] = ['yt', 'tt', 'ig'];

function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex gap-3 items-start">
        <div className="w-[132px] h-[132px] rounded-lg bg-white/10 shrink-0" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-4 bg-white/10 rounded w-3/4" />
          <div className="h-4 bg-white/10 rounded w-1/2" />
          <div className="h-3 bg-white/10 rounded w-1/3 mt-2" />
        </div>
      </div>
      <div className="rounded-lg bg-white/10 aspect-video w-full" />
      <div className="space-y-2">
        <div className="h-3 bg-white/10 rounded w-24" />
        {[1, 2, 3].map(i => (
          <div key={i} className="h-12 bg-white/10 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>('yt');
  const ALL_TABS: Tab[] = ['yt', 'tt', 'ig', 'ir', 'ip', 'ibg', 'iq', 'imgconv', 'pdforg', 'food', 'pers', 'pass', 'bill', 'conv', 'sleep', 'bmi', 'spin', 'pomo', 'notes', 'read', 'habit', 'tip', 'emi', 'save', 'age', 'vaudio', 'water', 'cal', 'wclock', 'cdown', 'namepick', 'qr', 'color', 'wc', 'json', 'b64', 'regex', 'html', 'coindice', 'numguess', 'zodiac'];
  const [isLoading, setIsLoading] = useState(false);
  const [validationStatus, setValidationStatus] = useState<VerifyResponse | null>(null);
  const [videoData, setVideoData] = useState<FetchResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lastUrl, setLastUrl] = useState('');
  const [pendingUrl, setPendingUrl] = useState('');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['yt', 'tt', 'ig', 'ir', 'ip', 'ibg', 'iq', 'food', 'pers', 'pass', 'bill', 'conv', 'sleep', 'bmi', 'spin'].includes(tab)) {
      setActiveTab(tab as Tab);
    }
  }, [searchParams]);

  useEffect(() => {
    const stored = localStorage.getItem(HISTORY_KEY);
    if (stored) {
      try { setHistory(JSON.parse(stored)); } catch {}
    }
  }, []);

  const handleTabChange = (tab: Tab) => {
    setActiveTab(tab);
    window.history.pushState(null, '', `?tab=${tab}`);
    setValidationStatus(null);
    setVideoData(null);
  };

  const addToHistory = (item: Omit<HistoryItem, 'timestamp'>) => {
    const newItem: HistoryItem = { ...item, timestamp: Date.now() };
    const updatedHistory = [newItem, ...history.filter(h => h.url !== item.url)].slice(0, MAX_HISTORY);
    setHistory(updatedHistory);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updatedHistory));
  };

  const handleVerify = async (url: string) => {
    setIsLoading(true);
    setValidationStatus(null);
    setVideoData(null);
    setLastUrl(url);

    try {
      const verifyRes = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: activeTab as Platform, url }),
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
        body: JSON.stringify({ platform: activeTab as Platform, url }),
      });

      if (!fetchRes.ok) {
        const errData = await fetchRes.json().catch(() => ({}));
        throw new Error(errData.error || `Server error (${fetchRes.status})`);
      }

      const fetchData: FetchResponse = await fetchRes.json();
      if (!fetchData.formats || fetchData.formats.length === 0) {
        throw new Error('No downloadable formats found for this video.');
      }

      setVideoData(fetchData);
      addToHistory({ platform: activeTab as Platform, url, title: fetchData.title });
      toast.success(`${fetchData.formats.length} format${fetchData.formats.length > 1 ? 's' : ''} found`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch video';
      toast.error(message);
      setValidationStatus({ valid: false, reason: message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleHistorySelect = (item: HistoryItem) => {
    if (item.platform !== activeTab) handleTabChange(item.platform);
    setPendingUrl(item.url);
    handleVerify(item.url);
  };

  const handleClearHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
    toast.success('History cleared');
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const isVideoTab = VIDEO_TABS.includes(activeTab);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B0F19] via-[#0F1419] to-[#0B0F19]">
      <TabHeader activeTab={activeTab} onTabChange={handleTabChange} onHistoryClick={() => setHistoryOpen(true)} />

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-3xl mx-auto">
          <div className="bg-[#111827] rounded-xl border border-white/10 shadow-2xl p-6 space-y-6">
            {isVideoTab ? (
              <>
                <UrlInputCard
                  platform={activeTab as Platform}
                  onVerify={handleVerify}
                  isLoading={isLoading}
                  validationStatus={validationStatus}
                  onRetry={lastUrl ? () => handleVerify(lastUrl) : undefined}
                  externalUrl={pendingUrl}
                  onPlatformDetect={(detected, url) => {
                    setPendingUrl(url);
                    handleTabChange(detected);
                    toast.info(`Switched to ${detected === 'yt' ? 'YouTube' : detected === 'tt' ? 'TikTok' : 'Instagram'}`);
                  }}
                />
                {isLoading && <LoadingSkeleton />}
                {!isLoading && videoData && (
                  <>
                    <VideoMeta data={videoData} />
                    <FormatsList formats={videoData.formats} platform={videoData.platform} previewUrl={videoData.previewUrl} />
                  </>
                )}
              </>
            ) : activeTab === 'ir' ? (
              <ImageResizer />
            ) : activeTab === 'ip' ? (
              <ImageToPdf />
            ) : activeTab === 'ibg' ? (
              <ImageBgRemove />
            ) : activeTab === 'food' ? (
              <FoodTool />
            ) : activeTab === 'pers' ? (
              <PersonalityTool />
            ) : activeTab === 'pass' ? (
              <PasswordGen />
            ) : activeTab === 'bill' ? (
              <BillSplitter />
            ) : activeTab === 'conv' ? (
              <UnitConverter />
            ) : activeTab === 'sleep' ? (
              <SleepCalc />
            ) : activeTab === 'bmi' ? (
              <BmiCalc />
            ) : activeTab === 'spin' ? (
              <DecisionSpinner />
            ) : activeTab === 'pomo' ? (
              <PomodoroTimer />
            ) : activeTab === 'notes' ? (
              <Notepad />
            ) : activeTab === 'read' ? (
              <ReadingTime />
            ) : activeTab === 'habit' ? (
              <HabitTracker />
            ) : activeTab === 'tip' ? (
              <TipCalculator />
            ) : activeTab === 'emi' ? (
              <LoanCalc />
            ) : activeTab === 'save' ? (
              <SavingsGoal />
            ) : activeTab === 'water' ? (
              <WaterTracker />
            ) : activeTab === 'cal' ? (
              <CalorieEst />
            ) : activeTab === 'age' ? (
              <AgeCalc />
            ) : activeTab === 'wclock' ? (
              <WorldClock />
            ) : activeTab === 'cdown' ? (
              <Countdown />
            ) : activeTab === 'namepick' ? (
              <NamePicker />
            ) : activeTab === 'qr' ? (
              <QrGenerator />
            ) : activeTab === 'color' ? (
              <ColorPicker />
            ) : activeTab === 'wc' ? (
              <WordCounter />
            ) : activeTab === 'json' ? (
              <JsonFormatter />
            ) : activeTab === 'b64' ? (
              <Base64Tool />
            ) : activeTab === 'regex' ? (
              <RegexTester />
            ) : activeTab === 'coindice' ? (
              <CoinDice />
            ) : activeTab === 'numguess' ? (
              <NumberGuess />
            ) : activeTab === 'zodiac' ? (
              <ZodiacFinder />
            ) : activeTab === 'imgconv' ? (
              <FormatConverter />
            ) : activeTab === 'pdforg' ? (
              <PdfOrganizer />
            ) : activeTab === 'vaudio' ? (
              <VideoAudio />
            ) : activeTab === 'html' ? (
              <HtmlPreview />
            ) : (
              <ImageUpscaler />
            )}
          </div>

          <footer className="mt-8 flex items-center justify-center gap-4 text-sm text-gray-500">
            <span>Private tool • For personal use only</span>
            <button onClick={handleLogout} className="text-gray-600 hover:text-gray-400 transition-colors underline underline-offset-2">
              Logout
            </button>
          </footer>
        </div>
      </main>

      <HistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} history={history} onSelectItem={handleHistorySelect} onClearHistory={handleClearHistory} />
    </div>
  );
}
