'use client';

import { useState, useMemo } from 'react';
import { SearchCode } from 'lucide-react';

const ACCENT = 'rgb(20,184,166)';
const FLAGS = ['g', 'i', 'm'] as const;
type Flag = typeof FLAGS[number];

interface MatchInfo {
  value: string;
  index: number;
}

export function RegexTester() {
  const [pattern, setPattern] = useState('');
  const [activeFlags, setActiveFlags] = useState<Set<Flag>>(new Set<Flag>(['g']));
  const [testString, setTestString] = useState('');

  const toggleFlag = (f: Flag) => {
    setActiveFlags(prev => {
      const next = new Set(prev);
      next.has(f) ? next.delete(f) : next.add(f);
      return next;
    });
  };

  const { matches, regexError, highlighted } = useMemo(() => {
    if (!pattern) return { matches: [], regexError: '', highlighted: testString };

    let regex: RegExp;
    const flagStr = Array.from(activeFlags).join('');
    try {
      regex = new RegExp(pattern, flagStr.includes('g') ? flagStr : flagStr + 'g');
    } catch (e) {
      return { matches: [], regexError: (e as Error).message, highlighted: testString };
    }

    const found: MatchInfo[] = [];
    let m: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((m = regex.exec(testString)) !== null) {
      found.push({ value: m[0], index: m.index });
      if (!flagStr.includes('g')) break;
      if (m[0].length === 0) { regex.lastIndex++; }
    }

    // Build highlighted HTML
    let last = 0;
    let html = '';
    const escHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    // Re-run for highlight (need fresh regex with g)
    const highlightRegex = new RegExp(pattern, flagStr.includes('g') ? flagStr : flagStr + 'g');
    highlightRegex.lastIndex = 0;
    let hm: RegExpExecArray | null;
    while ((hm = highlightRegex.exec(testString)) !== null) {
      html += escHtml(testString.slice(last, hm.index));
      html += `<mark style="background:${ACCENT}33;color:${ACCENT};border-radius:2px;padding:0 1px;">${escHtml(hm[0])}</mark>`;
      last = hm.index + hm[0].length;
      if (!flagStr.includes('g')) break;
      if (hm[0].length === 0) { highlightRegex.lastIndex++; }
    }
    html += escHtml(testString.slice(last));

    return { matches: found, regexError: '', highlighted: html };
  }, [pattern, activeFlags, testString]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <SearchCode className="h-5 w-5" style={{ color: ACCENT }} />
          Regex Tester
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Test regular expressions with live match highlighting.</p>
      </div>

      {/* Pattern + Flags */}
      <div className="flex gap-3 items-center">
        <div className="flex-1">
          <input
            value={pattern}
            onChange={e => setPattern(e.target.value)}
            placeholder="Enter regex pattern…"
            className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors font-mono"
            onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
            onBlur={e => (e.currentTarget.style.borderColor = '')}
          />
        </div>
        <div className="flex gap-1.5">
          {FLAGS.map(f => (
            <button
              key={f}
              onClick={() => toggleFlag(f)}
              className="px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors border"
              style={
                activeFlags.has(f)
                  ? { backgroundColor: `${ACCENT}20`, color: ACCENT, borderColor: `${ACCENT}50` }
                  : { backgroundColor: 'transparent', color: '#6b7280', borderColor: 'hsl(var(--border))' }
              }
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {regexError && (
        <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{regexError}</p>
      )}

      {/* Test string */}
      <div>
        <label className="text-xs text-muted-foreground uppercase tracking-wider mb-1.5 block">Test String</label>
        <textarea
          value={testString}
          onChange={e => setTestString(e.target.value)}
          rows={5}
          placeholder="Enter test string…"
          className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors resize-none"
          onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
          onBlur={e => (e.currentTarget.style.borderColor = '')}
        />
      </div>

      {/* Results */}
      {pattern && !regexError && (
        <div className="space-y-3">
          {/* Match count badge */}
          <div className="flex items-center gap-2">
            <span
              className="text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: `${ACCENT}20`, color: ACCENT }}
            >
              {matches.length} match{matches.length !== 1 ? 'es' : ''}
            </span>
          </div>

          {/* Match chips */}
          {matches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {matches.map((m, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border font-mono"
                  style={{ backgroundColor: `${ACCENT}15`, color: ACCENT, borderColor: `${ACCENT}30` }}
                >
                  <span className="opacity-60">@{m.index}</span>
                  <span>{m.value || '(empty)'}</span>
                </span>
              ))}
            </div>
          )}

          {/* Highlighted preview */}
          {testString && (
            <div className="bg-muted/50 rounded-xl p-3 border border-border">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Preview</p>
              <p
                className="text-sm text-foreground font-mono whitespace-pre-wrap break-all"
                dangerouslySetInnerHTML={{ __html: highlighted }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
