'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { GitCompare, ArrowLeftRight, Trash2 } from 'lucide-react';
import { diffLines, diffWords, diffChars } from 'diff';
import { ToolHeader, Chips, inputCls } from './tool-ui';

const ACCENT = '#f59e0b';

type Mode = 'line' | 'word' | 'char';

interface Part { value: string; added: boolean; removed: boolean }

function countUnits(text: string, mode: Mode) {
  if (!text) return 0;
  if (mode === 'line') {
    const lines = text.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    return lines.length;
  }
  if (mode === 'word') return text.split(/\s+/).filter(Boolean).length;
  return text.length;
}

function splitLines(text: string) {
  const lines = text.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

export function TextDiff() {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [mode, setMode] = useState<Mode>('line');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWs, setIgnoreWs] = useState(false);

  const a = useDeferredValue(left);
  const b = useDeferredValue(right);

  const parts: Part[] = useMemo(() => {
    if (!a && !b) return [];
    let x = a, y = b;
    if (ignoreCase && mode === 'line') { x = x.toLowerCase(); y = y.toLowerCase(); }
    let res: Part[] | undefined;
    if (mode === 'line') res = diffLines(x, y, { ignoreWhitespace: ignoreWs });
    else if (mode === 'word') res = diffWords(x, y, { ignoreCase });
    else res = diffChars(x, y, { ignoreCase });
    return (res || []).map((p) => ({ value: p.value, added: !!p.added, removed: !!p.removed }));
  }, [a, b, mode, ignoreCase, ignoreWs]);

  const stats = useMemo(() => {
    let added = 0, removed = 0, same = 0;
    for (const p of parts) {
      const n = countUnits(p.value, mode);
      if (p.added) added += n; else if (p.removed) removed += n; else same += n;
    }
    return { added, removed, same };
  }, [parts, mode]);

  const unit = mode === 'line' ? 'lines' : mode === 'word' ? 'words' : 'characters';
  const identical = parts.length > 0 && stats.added === 0 && stats.removed === 0;

  return (
    <div className="space-y-5">
      <ToolHeader icon={GitCompare} color={ACCENT} title="Text Diff" sub="Compare two texts and see exactly what was added or removed." />

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="diff-a" className="block text-xs text-muted-foreground mb-1">Original</label>
          <textarea id="diff-a" className={`${inputCls} min-h-[160px] font-mono`} value={left} onChange={(e) => setLeft(e.target.value)} placeholder="Paste the original text…" spellCheck={false} />
        </div>
        <div>
          <label htmlFor="diff-b" className="block text-xs text-muted-foreground mb-1">Changed</label>
          <textarea id="diff-b" className={`${inputCls} min-h-[160px] font-mono`} value={right} onChange={(e) => setRight(e.target.value)} placeholder="Paste the changed text…" spellCheck={false} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Chips<Mode> value={mode} onChange={setMode} color={ACCENT} options={[{ v: 'line', label: 'Lines' }, { v: 'word', label: 'Words' }, { v: 'char', label: 'Characters' }]} />
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} /> Ignore case
        </label>
        {mode === 'line' && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={ignoreWs} onChange={(e) => setIgnoreWs(e.target.checked)} /> Ignore whitespace
          </label>
        )}
        <div className="flex gap-2 ml-auto">
          <button onClick={() => { setLeft(right); setRight(left); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted"><ArrowLeftRight className="h-3.5 w-3.5" />Swap</button>
          <button onClick={() => { setLeft(''); setRight(''); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-foreground/80 bg-muted hover:bg-muted"><Trash2 className="h-3.5 w-3.5" />Clear</button>
        </div>
      </div>

      {parts.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-border bg-green-500/10 p-2"><p className="text-lg font-semibold text-green-600">+{stats.added}</p><p className="text-[11px] text-muted-foreground">{unit} added</p></div>
            <div className="rounded-lg border border-border bg-red-500/10 p-2"><p className="text-lg font-semibold text-red-600">−{stats.removed}</p><p className="text-[11px] text-muted-foreground">{unit} removed</p></div>
            <div className="rounded-lg border border-border bg-muted/50 p-2"><p className="text-lg font-semibold text-foreground/80">{stats.same}</p><p className="text-[11px] text-muted-foreground">{unit} unchanged</p></div>
          </div>

          {identical ? (
            <p className="text-sm text-green-600 bg-green-400/10 border border-green-400/20 rounded-lg px-3 py-2">The two texts are identical{ignoreCase || ignoreWs ? ' (with the chosen options)' : ''}.</p>
          ) : mode === 'line' ? (
            <div className="rounded-lg border border-border bg-muted overflow-auto max-h-[480px] text-xs font-mono" aria-label="Line differences">
              {parts.flatMap((p, i) =>
                splitLines(p.value).map((line, j) => (
                  <div
                    key={`${i}-${j}`}
                    className={`flex whitespace-pre-wrap break-all px-2 py-0.5 ${p.added ? 'bg-green-500/15 text-green-200' : p.removed ? 'bg-red-500/15 text-red-200' : 'text-foreground/80'}`}
                  >
                    <span className="w-4 shrink-0 select-none text-muted-foreground">{p.added ? '+' : p.removed ? '−' : ' '}</span>
                    <span>{line || ' '}</span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-muted p-3 overflow-auto max-h-[480px] text-sm font-mono whitespace-pre-wrap break-words text-foreground/80" aria-label="Inline differences">
              {parts.map((p, i) =>
                p.added ? <ins key={i} className="bg-green-500/25 text-green-200 no-underline rounded-sm">{p.value}</ins>
                : p.removed ? <del key={i} className="bg-red-500/25 text-red-200 rounded-sm">{p.value}</del>
                : <span key={i}>{p.value}</span>
              )}
            </div>
          )}
        </>
      )}
      {parts.length === 0 && <p className="text-xs text-muted-foreground">Paste text in both boxes to compare.</p>}
    </div>
  );
}
