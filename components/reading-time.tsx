'use client';

import { useState } from 'react';
import { BookOpen, RotateCcw } from 'lucide-react';

export function ReadingTime() {
  const [text, setText] = useState('');

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = text.length;
  const sentences = text.split(/[.!?]+/).filter(s => s.trim()).length;
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim()).length;

  const fmt = (mins: number) =>
    mins < 1 ? '< 1 min' : mins === 1 ? '1 min' : `${mins} mins`;

  const slow = Math.ceil(words / 150);
  const avg  = Math.ceil(words / 238);
  const fast = Math.ceil(words / 350);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-blue-600" />
          Reading Time Estimator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Paste any text to get reading time instantly</p>
      </div>

      <div className="relative">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Paste your article, essay, or any text here…"
          rows={7}
          className="w-full bg-muted/50 border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-sm resize-none focus:outline-none focus:border-blue-500/40 transition-colors"
        />
        {text && (
          <button
            onClick={() => setText('')}
            className="absolute top-2 right-2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {words > 0 && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Words',      value: words.toLocaleString() },
              { label: 'Characters', value: chars.toLocaleString() },
              { label: 'Sentences',  value: sentences.toLocaleString() },
              { label: 'Paragraphs', value: paragraphs.toLocaleString() },
            ].map(s => (
              <div key={s.label} className="bg-muted/50 rounded-xl p-3 border border-border text-center">
                <p className="text-xl font-bold text-foreground">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Estimated Reading Time</p>
            {[
              { label: 'Slow reader',    wpm: '150 wpm', time: fmt(slow), color: 'rgb(251,191,36)' },
              { label: 'Average reader', wpm: '238 wpm', time: fmt(avg),  color: 'rgb(59,130,246)', best: true },
              { label: 'Fast reader',    wpm: '350 wpm', time: fmt(fast), color: 'rgb(34,197,94)' },
            ].map(r => (
              <div
                key={r.label}
                className="flex items-center justify-between rounded-xl px-4 py-3 border border-border bg-muted/50"
              >
                <div>
                  <p className="text-sm text-foreground font-medium">{r.label}</p>
                  <p className="text-xs text-muted-foreground">{r.wpm}</p>
                </div>
                <span className="text-xl font-bold" style={{ color: r.color }}>{r.time}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
