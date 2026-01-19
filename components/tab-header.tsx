'use client';

import { Platform } from '@/lib/types';
import { Video, History } from 'lucide-react';
import { Button } from './ui/button';

interface TabHeaderProps {
  activeTab: Platform;
  onTabChange: (tab: Platform) => void;
  onHistoryClick: () => void;
}

const tabs: { id: Platform; label: string; color: string }[] = [
  { id: 'yt', label: 'SnapYT', color: 'rgb(255, 0, 0)' },
  { id: 'tt', label: 'SnapTik', color: 'rgb(37, 244, 238)' },
  { id: 'ig', label: 'SnapInsta', color: 'rgb(131, 58, 180)' }
];

export function TabHeader({ activeTab, onTabChange, onHistoryClick }: TabHeaderProps) {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#0B0F19]/95 backdrop-blur supports-[backdrop-filter]:bg-[#0B0F19]/80">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Video className="h-6 w-6 text-white" />
            <h1 className="text-xl font-bold text-white">SnapSuite</h1>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`
                  relative px-6 py-2 rounded-md text-sm font-medium transition-all duration-200
                  ${activeTab === tab.id
                    ? 'text-white'
                    : 'text-gray-400 hover:text-white'
                  }
                `}
                style={{
                  backgroundColor: activeTab === tab.id
                    ? `${tab.color}20`
                    : 'transparent'
                }}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <div
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                    style={{ backgroundColor: tab.color }}
                  />
                )}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={onHistoryClick}
            className="text-gray-400 hover:text-white"
          >
            <History className="h-4 w-4 mr-2" />
            History
          </Button>
        </div>
      </div>
    </header>
  );
}
