'use client';

import { useEffect, useState } from 'react';
import { Captions, Download, Wand2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes, postForBlob } from './tool-ui';
import { requestTranscript, Cue, Lang } from './transcript-tool';

const ACCENT = 'rgb(250,204,21)';

const ts = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
const toSrt = (cues: Cue[]) => cues.filter((c) => c.text.trim()).map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text.trim()}\n`).join('\n');

export function AutoCaptions() {
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState('');
  const [lang, setLang] = useState<Lang>('urdu');
  const [translate, setTranslate] = useState(false);
  const [words, setWords] = useState('4');
  const [cues, setCues] = useState<Cue[]>([]);
  const [size, setSize] = useState('20');
  const [position, setPosition] = useState<'lower' | 'middle' | 'top'>('lower');
  const [step, setStep] = useState<'' | 'listen' | 'burn'>('');
  const [result, setResult] = useState<{ url: string; blob: Blob } | null>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  const pick = (f: File) => { setFile(f); setSrc(URL.createObjectURL(f)); setCues([]); setResult(null); };

  const listen = async () => {
    if (!file) return;
    setStep('listen'); setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('language', lang);
      form.append('task', translate ? 'translate' : 'transcribe');
      form.append('maxWords', words);
      const r = await requestTranscript(form);
      setCues(r.cues);
      toast.success(`${r.cues.length} captions — fix any words, then burn`);
    } catch (e: any) { toast.error(e.message); } finally { setStep(''); }
  };

  const burn = async () => {
    if (!file) return;
    setStep('burn');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('op', 'burn');
      form.append('srt', toSrt(cues));
      form.append('size', size);
      form.append('position', position);
      const blob = await postForBlob('/api/video', form);
      setResult({ url: URL.createObjectURL(blob), blob });
      toast.success('Captions burned in');
    } catch (e: any) { toast.error(e.message); } finally { setStep(''); }
  };

  const edit = (i: number, text: string) => setCues((c) => c.map((x, j) => (j === i ? { ...x, text } : x)));
  const base = file?.name.replace(/\.[^.]+$/, '') || 'video';

  return (
    <div className="space-y-5">
      <ToolHeader icon={Captions} color={ACCENT} title="Auto Captions" sub="Upload a reel → captions are written for you → fix any word → burn them into the video. Runs on your machine." />

      <DropZone accept="video/*" label="Upload a video" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {file ? <p className="text-sm text-foreground/80">{file.name} · {formatBytes(file.size)} — click to change</p> : undefined}
      </DropZone>
      {src && <video src={src} controls className="w-full max-h-80 rounded-lg bg-black" />}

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
          </div>
          <ActionButton onClick={listen} busy={step === 'listen'} disabled={!!step} busyText="Listening… first run downloads the model" color={ACCENT}>
            <Wand2 className="h-4 w-4" />Write captions
          </ActionButton>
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
          <ActionButton onClick={burn} busy={step === 'burn'} disabled={!!step} busyText="Burning captions…" color={ACCENT}>
            <Captions className="h-4 w-4" />Burn into video
          </ActionButton>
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
