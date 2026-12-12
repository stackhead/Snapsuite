'use client';

import { useId, useMemo, useState } from 'react';
import { Subtitles, Download, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, inputCls, downloadBlob } from './tool-ui';

const ACCENT = '#eab308';
type Fmt = 'srt' | 'vtt';
type Cue = { start: number; end: number; text: string; settings: string };

const TIME = /((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})(.*)/;

function toMs(t: string): number {
  const [hms, frac = '0'] = t.replace(',', '.').split('.');
  const parts = hms.split(':').map((p) => parseInt(p, 10) || 0);
  while (parts.length < 3) parts.unshift(0);
  return ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 1000 + parseInt(frac.padEnd(3, '0').slice(0, 3), 10);
}

function fromMs(ms: number, sep: ',' | '.'): string {
  const v = Math.max(0, Math.round(ms));
  const h = Math.floor(v / 3600000), m = Math.floor((v % 3600000) / 60000), s = Math.floor((v % 60000) / 1000), x = v % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(x).padStart(3, '0')}`;
}

function parseSubs(raw: string): { cues: Cue[]; detected: Fmt } {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const detected: Fmt = /^\s*WEBVTT/.test(text) ? 'vtt' : 'srt';
  const cues: Cue[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n');
    const idx = lines.findIndex((l) => TIME.test(l));
    if (idx < 0) continue;
    const m = lines[idx].match(TIME)!;
    const body = lines.slice(idx + 1).join('\n').trim();
    cues.push({ start: toMs(m[1]), end: toMs(m[2]), text: body, settings: m[3].trim() });
  }
  return { cues, detected };
}

function build(cues: Cue[], fmt: Fmt): string {
  if (fmt === 'srt') {
    return cues.map((c, i) => `${i + 1}\n${fromMs(c.start, ',')} --> ${fromMs(c.end, ',')}\n${c.text}`).join('\n\n') + '\n';
  }
  return 'WEBVTT\n\n' + cues.map((c) => `${fromMs(c.start, '.')} --> ${fromMs(c.end, '.')}${c.settings ? ' ' + c.settings : ''}\n${c.text}`).join('\n\n') + '\n';
}

const FPS = ['23.976', '24', '25', '29.97', '30', '50', '59.94', '60'];

export function SubtitleConverter() {
  const id = useId();
  const [input, setInput] = useState('');
  const [name, setName] = useState('subtitles');
  const [out, setOut] = useState<Fmt>('vtt');
  const [shift, setShift] = useState('0');
  const [fromFps, setFromFps] = useState('25');
  const [toFps, setToFps] = useState('25');

  const { cues, detected } = useMemo(() => parseSubs(input), [input]);

  const result = useMemo(() => {
    const sh = Math.max(-36000, Math.min(36000, parseFloat(shift) || 0)) * 1000;
    const a = parseFloat(fromFps), b = parseFloat(toFps);
    const ratio = a > 0 && b > 0 ? a / b : 1;
    const moved = cues
      .map((c) => ({ ...c, start: c.start * ratio + sh, end: c.end * ratio + sh }))
      .filter((c) => c.end > 0)
      .map((c) => ({ ...c, start: Math.max(0, c.start) }));
    return { text: moved.length ? build(moved, out) : '', dropped: cues.length - moved.length };
  }, [cues, out, shift, fromFps, toFps]);

  const load = async (f: File) => {
    if (f.size > 5 * 1024 * 1024) { toast.error('That file is too big for a subtitle file'); return; }
    const t = await f.text();
    setInput(t);
    setName(f.name.replace(/\.[^.]+$/, '') || 'subtitles');
    const det = /^\s*﻿?WEBVTT/.test(t) ? 'vtt' : 'srt';
    setOut(det === 'vtt' ? 'srt' : 'vtt');
  };

  const download = () => {
    const blob = new Blob([result.text], { type: out === 'vtt' ? 'text/vtt' : 'application/x-subrip' });
    downloadBlob(blob, `${name}.${out}`);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(result.text); toast.success('Copied'); } catch { toast.error('Could not copy'); }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Subtitles} color={ACCENT} title="Subtitle Converter" sub="Convert SRT ↔ VTT, shift all timings, or fix subtitles made for a different frame rate. Runs in your browser." />

      <DropZone accept=".srt,.vtt,text/vtt,application/x-subrip" label="Load a .srt or .vtt file" color={ACCENT} onFiles={(f) => load(f[0])} />

      <div className="space-y-1">
        <label htmlFor={`${id}-in`} className="text-xs text-muted-foreground">…or paste subtitles</label>
        <textarea id={`${id}-in`} className={`${inputCls} font-mono h-40 resize-y`} value={input} onChange={(e) => setInput(e.target.value)} placeholder={'1\n00:00:01,000 --> 00:00:03,500\nHello there'} spellCheck={false} />
        {input.trim() && (
          <p className="text-xs text-muted-foreground">
            {cues.length ? <>Found <span className="text-foreground">{cues.length}</span> cues · looks like {detected.toUpperCase()}</> : 'No subtitle timings found.'}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Convert to</p>
          <Chips value={out} onChange={setOut} color={ACCENT} options={[{ v: 'srt', label: 'SRT' }, { v: 'vtt', label: 'WebVTT' }]} />
        </div>

        <div className="space-y-1">
          <label htmlFor={`${id}-shift`} className="text-xs text-muted-foreground">Shift all times (seconds, negative = earlier)</label>
          <div className="flex flex-wrap gap-2">
            <input id={`${id}-shift`} type="number" step={0.1} className={`${inputCls} !w-32`} value={shift} onChange={(e) => setShift(e.target.value)} />
            {[-1, -0.5, 0.5, 1].map((d) => (
              <button key={d} type="button" onClick={() => setShift(String(Math.round(((parseFloat(shift) || 0) + d) * 10) / 10))} className="px-3 text-xs rounded-lg bg-muted text-foreground/80 hover:bg-muted">
                {d > 0 ? `+${d}` : d}s
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor={`${id}-from`} className="text-xs text-muted-foreground">Subtitles made for (fps)</label>
            <select id={`${id}-from`} className={inputCls} value={fromFps} onChange={(e) => setFromFps(e.target.value)}>
              {FPS.map((f) => <option key={f} value={f} className="bg-muted">{f}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-to`} className="text-xs text-muted-foreground">Your video is (fps)</label>
            <select id={`${id}-to`} className={inputCls} value={toFps} onChange={(e) => setToFps(e.target.value)}>
              {FPS.map((f) => <option key={f} value={f} className="bg-muted">{f}</option>)}
            </select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Only change frame rates if the subtitles drift more and more out of sync over time.</p>
      </div>

      {result.text && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <label htmlFor={`${id}-out`} className="text-xs text-muted-foreground">Result</label>
          <textarea id={`${id}-out`} readOnly className={`${inputCls} font-mono h-48 resize-y`} value={result.text} spellCheck={false} />
          {result.dropped > 0 && <p className="text-xs text-amber-600">{result.dropped} cue(s) moved before 0:00 and were removed.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={copy} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-muted text-foreground/80 hover:bg-muted">
              <Copy className="h-4 w-4" />Copy
            </button>
            <button onClick={download} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download .{out}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
