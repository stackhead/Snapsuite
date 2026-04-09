'use client';

import { Tab } from '@/lib/types';
import { Video, History } from 'lucide-react';
import { Button } from './ui/button';

interface TabHeaderProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  onHistoryClick: () => void;
}

const videoTabs: { id: Tab; label: string; color: string }[] = [
  { id: 'yt', label: 'SnapYT', color: 'rgb(255, 0, 0)' },
  { id: 'tt', label: 'SnapTik', color: 'rgb(37, 244, 238)' },
  { id: 'ig', label: 'SnapInsta', color: 'rgb(131, 58, 180)' },
];

const imageTabs: { id: Tab; label: string; color: string }[] = [
  { id: 'ir', label: 'Resize', color: 'rgb(59, 130, 246)' },
  { id: 'ip', label: '→ PDF', color: 'rgb(234, 179, 8)' },
  { id: 'ibg', label: 'BG Remove', color: 'rgb(16, 185, 129)' },
  { id: 'iq', label: 'Enhance', color: 'rgb(249, 115, 22)' },
];

function TabGroup({ tabs, activeTab, onTabChange }: { tabs: typeof videoTabs; activeTab: Tab; onTabChange: (t: Tab) => void }) {
  return (
    <>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`relative px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 whitespace-nowrap ${
            activeTab === tab.id ? 'text-white' : 'text-gray-400 hover:text-white'
          }`}
          style={{ backgroundColor: activeTab === tab.id ? `${tab.color}20` : 'transparent' }}
        >
          {tab.label}
          {activeTab === tab.id && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" style={{ backgroundColor: tab.color }} />
          )}
        </button>
      ))}
    </>
  );
}

export function TabHeader({ activeTab, onTabChange, onHistoryClick }: TabHeaderProps) {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#0B0F19]/95 backdrop-blur supports-[backdrop-filter]:bg-[#0B0F19]/80">
      <div className="container mx-auto px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <Video className="h-5 w-5 text-white" />
            <h1 className="text-lg font-bold text-white">SnapSuite</h1>
          </div>

          {/* Tabs — scrollable */}
          <div className="flex-1 overflow-x-auto scrollbar-none">
            <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1 w-max">
              <TabGroup tabs={videoTabs} activeTab={activeTab} onTabChange={onTabChange} />
              <div className="w-px h-5 bg-white/15 mx-1" />
              <TabGroup tabs={imageTabs} activeTab={activeTab} onTabChange={onTabChange} />
            </div>
          </div>

          {/* History (video tabs only) */}
          {['yt', 'tt', 'ig'].includes(activeTab) && (
            <Button variant="ghost" size="sm" onClick={onHistoryClick} className="text-gray-400 hover:text-white shrink-0">
              <History className="h-4 w-4 mr-1.5" />
              History
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
