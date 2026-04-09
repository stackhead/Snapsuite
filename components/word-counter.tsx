'use client';

import { useState } from 'react';
import { Type } from 'lucide-react';

const ACCENT = 'rgb(59,130,246)';

function countStats(text: string) {
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
  const chars = text.length;
  const charsNoSpaces = text.replace(/\s/g, '').length;
  const sentences = text.trim() === '' ? 0 : (text.match(/[^.!?]*[.!?]+/g) || []).length || (text.trim() ? 1 : 0);
  const paragraphs = text.trim() === '' ? 0 : text.split(/\n\s*\n/).filter(p => p.trim()).length || (text.trim() ? 1 : 0);
  const lines = text.trim() === '' ? 0 : text.split('\n').filter(l => l.trim()).length;
  const readingMins = words / 238;
  const speakingMins = words / 130;

  const formatTime = (mins: number) => {
    if (mins < 1) return '< 1 min';
    return `${Math.round(mins)} min`;
  };

  return {
    words,
    chars,
    charsNoSpaces,
    sentences,
    paragraphs,
    lines,
    readingTime: formatTime(readingMins),
    speakingTime: formatTime(speakingMins),
  };
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-white/5 rounded-xl p-3 border border-white/10 flex flex-col gap-1">
      <span className="text-xs text-gray-400">{label}</span>
      <span className="text-lg font-semibold text-white">{value}</span>
    </div>
  );
}

export function WordCounter() {
  const [text, setText] = useState('');
  const stats = countStats(text);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Type className="h-5 w-5" style={{ color: ACCENT }} />
          Word Counter
        </h2>
        <p className="text-sm text-gray-400 mt-1">Live word, character, sentence and reading stats.</p>
      </div>

      <div className="relative">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          rows={8}
          placeholder="Start typing or paste your text here…"
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors resize-none pr-16"
          style={{ '--tw-border-opacity': 1 } as React.CSSProperties}
          onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
          onBlur={e => (e.currentTarget.style.borderColor = '')}
        />
        {text && (
          <button
            onClick={() => setText('')}
            className="absolute top-2 right-2 text-xs px-2 py-1 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      <div className="grid grid-cols-4 gap-3">
        <StatBox label="Words" value={stats.words} />
        <StatBox label="Characters" value={stats.chars} />
        <StatBox label="Chars (no spaces)" value={stats.charsNoSpaces} />
        <StatBox label="Sentences" value={stats.sentences} />
      </div>
      <div className="grid grid-cols-4 gap-3">
        <StatBox label="Paragraphs" value={stats.paragraphs} />
        <StatBox label="Lines" value={stats.lines} />
        <StatBox label="Reading Time" value={stats.readingTime} />
        <StatBox label="Speaking Time" value={stats.speakingTime} />
      </div>
    </div>
  );
}
