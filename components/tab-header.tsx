'use client';

import { useState } from 'react';
import { Tab } from '@/lib/types';
import { Video, History, Menu, Play, Music2, Camera, Maximize2, FileText, Wand2, Sparkles, ChefHat, Brain, KeyRound, Users, ArrowLeftRight, Moon, Activity, Shuffle } from 'lucide-react';
import { Sheet, SheetContent } from './ui/sheet';

interface TabHeaderProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  onHistoryClick: () => void;
}

const allTabs = [
  { id: 'yt' as Tab, label: 'SnapYT',    Icon: Play,      color: 'rgb(255,0,0)',       group: 'Video' },
  { id: 'tt' as Tab, label: 'SnapTik',   Icon: Music2,    color: 'rgb(37,244,238)',    group: 'Video' },
  { id: 'ig' as Tab, label: 'SnapInsta', Icon: Camera,    color: 'rgb(131,58,180)',    group: 'Video' },
  { id: 'ir' as Tab, label: 'Resize',    Icon: Maximize2, color: 'rgb(59,130,246)',    group: 'Image' },
  { id: 'ip' as Tab, label: 'To PDF',    Icon: FileText,  color: 'rgb(234,179,8)',     group: 'Image' },
  { id: 'ibg' as Tab,label: 'BG Remove', Icon: Wand2,     color: 'rgb(16,185,129)',   group: 'Image' },
  { id: 'iq' as Tab,   label: 'Upscale',     Icon: Sparkles,  color: 'rgb(249,115,22)',   group: 'Image' },
  { id: 'food' as Tab, label: 'What to Eat', Icon: ChefHat,        color: 'rgb(234,88,12)',    group: 'AI' },
  { id: 'pers' as Tab, label: 'Personality', Icon: Brain,          color: 'rgb(139,92,246)',   group: 'AI' },
  { id: 'pass' as Tab,  label: 'Password',   Icon: KeyRound,       color: 'rgb(59,130,246)',   group: 'Utils' },
  { id: 'bill' as Tab,  label: 'Bill Split', Icon: Users,          color: 'rgb(16,185,129)',   group: 'Utils' },
  { id: 'conv' as Tab,  label: 'Converter',  Icon: ArrowLeftRight, color: 'rgb(20,184,166)',   group: 'Utils' },
  { id: 'sleep' as Tab, label: 'Sleep',      Icon: Moon,           color: 'rgb(99,102,241)',   group: 'Utils' },
  { id: 'bmi' as Tab,   label: 'BMI',        Icon: Activity,       color: 'rgb(236,72,153)',   group: 'Utils' },
  { id: 'spin' as Tab,  label: 'Decisions',  Icon: Shuffle,        color: 'rgb(239,68,68)',    group: 'Utils' },
];

const VIDEO_TAB_IDS = ['yt', 'tt', 'ig'];

export function TabHeader({ activeTab, onTabChange, onHistoryClick }: TabHeaderProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleTabClick = (tab: Tab) => {
    onTabChange(tab);
    setSidebarOpen(false);
  };

  const isVideoTab = VIDEO_TAB_IDS.includes(activeTab);
  const activeInfo = allTabs.find(t => t.id === activeTab);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#0B0F19]/95 backdrop-blur supports-[backdrop-filter]:bg-[#0B0F19]/80">
      <div className="container mx-auto px-4 py-3">

        {/* ── Mobile ── */}
        <div className="flex md:hidden items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Video className="h-5 w-5 text-white" />
            <h1 className="text-lg font-bold text-white">SnapSuite</h1>
          </div>
          <div className="flex items-center gap-2">
            {activeInfo && (
              <div
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium"
                style={{ backgroundColor: `${activeInfo.color}20` }}
              >
                <activeInfo.Icon className="h-3.5 w-3.5" style={{ color: activeInfo.color }} />
                <span style={{ color: activeInfo.color }}>{activeInfo.label}</span>
              </div>
            )}
            <button
              onClick={onHistoryClick}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-300 border border-white/20 hover:text-white hover:border-white/40 hover:bg-white/10 transition-colors shrink-0"
            >
              <History className="h-3.5 w-3.5" />
              History
            </button>
          </div>
        </div>

        {/* ── Desktop ── */}
        <div className="hidden md:flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <Video className="h-5 w-5 text-white" />
            <h1 className="text-lg font-bold text-white">SnapSuite</h1>
          </div>

          <div className="flex-1 overflow-x-auto scrollbar-none">
            <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1 w-max">
              {allTabs.slice(0, 3).map(tab => (
                <DesktopTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => onTabChange(tab.id)} />
              ))}
              <div className="w-px h-5 bg-white/15 mx-1" />
              {allTabs.slice(3, 7).map(tab => (
                <DesktopTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => onTabChange(tab.id)} />
              ))}
              <div className="w-px h-5 bg-white/15 mx-1" />
              {allTabs.slice(7, 9).map(tab => (
                <DesktopTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => onTabChange(tab.id)} />
              ))}
              <div className="w-px h-5 bg-white/15 mx-1" />
              {allTabs.slice(9).map(tab => (
                <DesktopTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => onTabChange(tab.id)} />
              ))}
            </div>
          </div>

          <button
            onClick={onHistoryClick}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-gray-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <History className="h-4 w-4" />
            History
          </button>
        </div>
      </div>

      {/* ── Mobile sidebar ── */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-64 bg-[#0B0F19] border-white/10 p-0 flex flex-col">
          <div className="flex items-center gap-2 px-4 py-4 border-b border-white/10">
            <Video className="h-5 w-5 text-white" />
            <h1 className="text-lg font-bold text-white">SnapSuite</h1>
          </div>
          <nav className="p-3 overflow-y-auto flex-1">
            <p className="text-xs text-gray-500 uppercase tracking-wider px-3 py-2">Video</p>
            {allTabs.slice(0, 3).map(tab => (
              <SidebarTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => handleTabClick(tab.id)} />
            ))}
            <div className="my-2 border-t border-white/10" />
            <p className="text-xs text-gray-500 uppercase tracking-wider px-3 py-2">Image Tools</p>
            {allTabs.slice(3, 7).map(tab => (
              <SidebarTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => handleTabClick(tab.id)} />
            ))}
            <div className="my-2 border-t border-white/10" />
            <p className="text-xs text-gray-500 uppercase tracking-wider px-3 py-2">AI Tools</p>
            {allTabs.slice(7, 9).map(tab => (
              <SidebarTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => handleTabClick(tab.id)} />
            ))}
            <div className="my-2 border-t border-white/10" />
            <p className="text-xs text-gray-500 uppercase tracking-wider px-3 py-2">Utilities</p>
            {allTabs.slice(9).map(tab => (
              <SidebarTab key={tab.id} tab={tab} active={activeTab === tab.id} onClick={() => handleTabClick(tab.id)} />
            ))}
            <div className="my-2 border-t border-white/10" />
            <button
              onClick={() => { onHistoryClick(); setSidebarOpen(false); }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              <History className="h-4 w-4 shrink-0" />
              History
            </button>
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}

function DesktopTab({ tab, active, onClick }: { tab: typeof allTabs[0]; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 whitespace-nowrap ${
        active ? 'text-white' : 'text-gray-400 hover:text-white'
      }`}
      style={{ backgroundColor: active ? `${tab.color}20` : 'transparent' }}
    >
      <tab.Icon className="h-3.5 w-3.5 shrink-0" style={{ color: active ? tab.color : undefined }} />
      {tab.label}
      {active && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" style={{ backgroundColor: tab.color }} />
      )}
    </button>
  );
}

function SidebarTab({ tab, active, onClick }: { tab: typeof allTabs[0]; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
        active ? 'text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
      }`}
      style={{ backgroundColor: active ? `${tab.color}18` : undefined }}
    >
      <tab.Icon className="h-4 w-4 shrink-0" style={{ color: active ? tab.color : undefined }} />
      <span className="flex-1 text-left">{tab.label}</span>
      {active && <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: tab.color }} />}
    </button>
  );
}
