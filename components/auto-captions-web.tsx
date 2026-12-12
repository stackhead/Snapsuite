'use client';

import { useEffect, useState } from 'react';
import { Captions, Download, Wand2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';
import {
  decodeTo16kMono, transcribeWeb, splitCues, toSrt, burnCaptionsWeb, terminateWhisper,
  Cue, Lang, WhisperSize, Progress,
} from '@/lib/captions-web';

const ACCENT = 'rgb(250,204,21)';

export function AutoCaptionsWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [lang, setLang] = useState<Lang>('urdu');
  const [translate, setTranslate] = useState(false);
  const [model, setModel] = useState<WhisperSize>('small');
  const [words, setWords] = useState('4');
  const [cues, setCues] = useState<Cue[]>([]);
  const [size, setSize] = useState('20');
  const [position, setPosition] = useState<'lower' | 'middle' | 'top'>('lower');
  const [step, setStep] = useState<'' | 'listen' | 'burn'>('');
  const [prog, setProg] = useState<Progress | null>(null);
  const [result, setResult] = useState<{ url: string; blob: Blob } | null>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const pick = (f: File) => { setFile(f); setSrc(URL.createObjectURL(f)); setCues([]); setResult(null); };

  const listen = async () => {
    if (!file) return;
    setStep('listen'); setResult(null); setProg({ stage: 'decode-audio', progress: 0, detail: 'Reading audio' });
    try {
      const pcm = await decodeTo16kMono(file, setProg);
      if (pcm.length < 16000 * 0.5) throw new Error('No audio found in this file');
      const raw = await transcribeWeb(pcm, { model, language: lang, task: translate ? 'translate' : 'transcribe', onProgress: setProg });
      const out = splitCues(raw, parseInt(words) || 0);
      if (!out.length) throw new Error('No speech was recognised');
      setCues(out);
      toast.success(`${out.length} captions — fix any words, then burn`);
    } catch (e: any) { toast.error(e.message || 'Failed'); } finally { setStep(''); setProg(null); }
  };

  const burn = async () => {
    if (!file) return;
    setStep('burn'); setProg({ stage: 'burn', progress: 0, detail: 'Preparing' });
    try {
      const blob = await burnCaptionsWeb(file, cues, { size: parseInt(size) || 20, position, onProgress: setProg });
      setResult({ url: URL.createObjectURL(blob), blob });
      toast.success('Captions burned in');
    } catch (e: any) { toast.error(e.message || 'Burn failed'); } finally { setStep(''); setProg(null); }
  };

  const edit = (i: number, text: string) => setCues((c) => c.map((x, j) => (j === i ? { ...x, text } : x)));
  const base = file?.name.replace(/\.[^.]+$/, '') || 'video';
  const bar = step && prog && (
    <div className="space-y-1">
      <div className="h-1.5 rounded bg-muted overflow-hidden"><div className="h-full transition-all" style={{ width: `${Math.max(2, prog.progress)}%`, backgroundColor: ACCENT }} /></div>
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>{prog.detail} {Math.round(prog.progress)}%{step === 'burn' ? ' — runs in your browser, long videos take a while' : ''}</span>
        {step === 'listen' && <button onClick={() => { terminateWhisper(); setStep(''); setProg(null); }} className="underline">Cancel</button>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <ToolHeader icon={Captions} color={ACCENT} title="Auto Captions" sub="Upload a reel → captions are written for you → fix any word → burn them into the video. Everything runs inside your browser; the video never leaves your device." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>
      {src && <video src={src} controls className="w-full max-h-80 rounded-lg bg-black" />}
      {file && file.size > 400 * 1024 * 1024 && <p className="text-xs text-amber-600">This file is large; browser memory may run out. Trim it first if burning fails.</p>}

      {file && (
        <div className="space-y-3">
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Spoken language</p>
            <Chips value={lang} onChange={setLang} color={ACCENT} options={[{ v: 'urdu', label: 'Urdu' }, { v: 'english', label: 'English' }, { v: 'hindi', label: 'Hindi' }, { v: 'auto', label: 'Auto' }]} />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-foreground/80">
            <label className="flex items-center gap-2"><input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />English captions (translate)</label>
            <label className="flex items-center gap-2">Words per caption
              <select value={words} onChange={(e) => setWords(e.target.value)} className="bg-muted/50 border border-border rounded px-2 py-1 text-foreground">
                {['2', '3', '4', '6', '8', '0'].map((w) => <option key={w} value={w}>{w === '0' ? 'Full lines' : w}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">Model
              <select value={model} onChange={(e) => setModel(e.target.value as WhisperSize)} className="bg-muted/50 border border-border rounded px-2 py-1 text-foreground">
                <option value="small">Small (best)</option><option value="base">Base (faster)</option><option value="tiny">Tiny (fastest)</option>
              </select>
            </label>
          </div>
          <ActionButton onClick={listen} busy={step === 'listen'} disabled={!!step} busyText={prog ? `${prog.detail || 'Listening…'} ${Math.round(prog.progress)}%` : 'Listening…'} color={ACCENT}>
            <Wand2 className="h-4 w-4" />Write captions
          </ActionButton>
          {step === 'listen' && bar}
        </div>
      )}

      {cues.length > 0 && (
        <div className="space-y-3">
          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {cues.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono w-20 shrink-0">{c.start.toFixed(1)}–{c.end.toFixed(1)}s</span>
                <input dir="auto" value={c.text} onChange={(e) => edit(i, e.target.value)} className="flex-1 bg-muted/50 border border-border rounded px-2 py-1 text-sm text-foreground" />
                <button onClick={() => setCues((x) => x.filter((_, j) => j !== i))} className="text-muted-foreground/80 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-foreground/80">
            <label className="flex items-center gap-2">Size
              <select value={size} onChange={(e) => setSize(e.target.value)} className="bg-muted/50 border border-border rounded px-2 py-1 text-foreground">
                <option value="14">Small</option><option value="20">Medium</option><option value="26">Large</option><option value="32">Huge</option>
              </select>
            </label>
            <Chips value={position} onChange={setPosition} color={ACCENT} options={[{ v: 'lower', label: 'Bottom' }, { v: 'middle', label: 'Middle' }, { v: 'top', label: 'Top' }]} />
            <button onClick={() => downloadBlob(new Blob([toSrt(cues)], { type: 'application/x-subrip' }), `${base}.srt`)} className="text-xs underline text-muted-foreground">Download .srt</button>
          </div>
          <ActionButton onClick={burn} busy={step === 'burn'} disabled={!!step} busyText={prog ? `${prog.detail || 'Burning…'} ${Math.round(prog.progress)}%` : 'Burning captions…'} color={ACCENT}>
            <Captions className="h-4 w-4" />Burn into video
          </ActionButton>
          {step === 'burn' && bar}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <video src={result.url} controls className="w-full max-h-96 rounded bg-black" />
          <button onClick={() => downloadBlob(result.blob, `${base}_captions.mp4`)} className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium text-black" style={{ backgroundColor: ACCENT }}>
            <Download className="h-4 w-4" />Download video
          </button>
        </div>
      )}
    </div>
  );
}
