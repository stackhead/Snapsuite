'use client';

import { HistoryItem, Platform } from '@/lib/types';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from './ui/sheet';
import { Badge } from './ui/badge';
import { Clock, Trash2, ExternalLink } from 'lucide-react';
import { Button } from './ui/button';
import { formatDistanceToNow } from 'date-fns';

interface HistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  history: HistoryItem[];
  onSelectItem: (item: HistoryItem) => void;
  onClearHistory: () => void;
}

const platformLabels: Record<Platform, string> = {
  yt: 'YouTube',
  tt: 'TikTok',
  ig: 'Instagram'
};

const platformColors: Record<Platform, string> = {
  yt: 'bg-red-500/20 text-red-600 border-red-500/30',
  tt: 'bg-cyan-500/20 text-cyan-600 border-cyan-500/30',
  ig: 'bg-purple-500/20 text-purple-600 border-purple-500/30'
};

export function HistoryDrawer({
  open,
  onOpenChange,
  history,
  onSelectItem,
  onClearHistory
}: HistoryDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md bg-card border-border">
        <SheetHeader>
          <div className="flex items-center justify-between">
            <SheetTitle className="text-foreground">Download History</SheetTitle>
            {history.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearHistory}
                className="text-red-600 hover:text-red-700 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear All
              </Button>
            )}
          </div>
          <SheetDescription className="text-muted-foreground">
            Your last {Math.min(20, history.length)} downloads
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-3">
          {history.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No download history yet</p>
            </div>
          ) : (
            history.map((item, index) => (
              <button
                key={`${item.url}-${item.timestamp}`}
                onClick={() => {
                  onSelectItem(item);
                  onOpenChange(false);
                }}
                className="w-full text-left p-3 rounded-lg bg-muted/50 border border-border hover:bg-muted transition-colors group"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="text-sm font-medium text-foreground line-clamp-2 flex-1 group-hover:text-blue-600 transition-colors">
                    {item.title}
                  </h4>
                  <Badge
                    variant="outline"
                    className={`${platformColors[item.platform]} flex-shrink-0`}
                  >
                    {platformLabels[item.platform]}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDistanceToNow(item.timestamp, { addSuffix: true })}
                  </span>
                  <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </button>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
