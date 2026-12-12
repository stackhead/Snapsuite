'use client';

import { useState } from 'react';
import { FileAudio, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = 'rgb(168,85,247)';
export type Lang = 'urdu' | 'english' | 'hindi' | 'auto';
export interface Cue { start: number; end: number; text: string }

export async function requestTranscript(form: FormData): Promise<{ text: string; srt: string; cues: Cue[]; duration: number }> {
  const res = await fetch('/api/transcribe', { method: 'POST', body: form });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Failed (${res.status})`);
  return j;
}

export function TranscriptTool() {
  const [mode, setMode] = useState<'link' | 'file'>('link');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState<Lang>('urdu');
  const [translate, setTranslate] = useState(false);
  const [model, setModel] = useState<'small' | 'base'>('small');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ text: string; srt: string } | null>(null);

  const run = async () => {
    setBusy(true); setOut(null);
    try {
      const form = new FormData();
      if (mode === 'link') form.append('url', url.trim()); else if (file) form.append('file', file);
      form.append('language', lang);
      form.append('task', translate ? 'translate' : 'transcribe');
      form.append('model', model);
      const r = await requestTranscript(form);
      setOut({ text: r.text, srt: r.srt });
      toast.success(`Transcribed ${Math.round(r.duration)}s of audio`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const ready = mode === 'link' ? /^https?:\/\//.test(url.trim()) : !!file;

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileAudio} color={ACCENT} title="Transcript" sub="Get the words from a YouTube / Instagram / TikTok link or your own audio/video file. Whisper runs on your machine." />

      <Chips value={mode} onChange={setMode} color={ACCENT} options={[{ v: 'link', label: 'Paste link' }, { v: 'file', label: 'Upload file' }]} />
      {mode === 'link'
        ? <input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/reel/…" />
        : <DropZone accept="audio/*,video/*" label="Upload audio or video" color={ACCENT} onFiles={(f) => setFile(f[0])}>
            {file ? <p className="text-sm text-foreground/80">{file.name} · {formatBytes(file.size)}</p> : undefined}
          </DropZone>}

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Spoken language</p>
        <Chips value={lang} onChange={setLang} color={ACCENT} options={[
          { v: 'urdu', label: 'Urdu' }, { v: 'english', label: 'English' }, { v: 'hindi', label: 'Hindi' }, { v: 'auto', label: 'Auto' },
        ]} />
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm text-foreground/80">
        <label className="flex items-center gap-2"><input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />Translate to English</label>
        <label className="flex items-center gap-2">Model
          <select value={model} onChange={(e) => setModel(e.target.value as any)} className="bg-muted/50 border border-border rounded px-2 py-1 text-foreground">
            <option value="small">Small (better)</option><option value="base">Base (faster)</option>
          </select>
        </label>
      </div>

      <ActionButton onClick={run} busy={busy} disabled={!ready} busyText="Transcribing… first run downloads the model" color={ACCENT}>
        <FileAudio className="h-4 w-4" />Get transcript
      </ActionButton>

      {out && (
        <div className="space-y-3">
          <textarea readOnly value={out.text} dir="auto" className={`${inputCls} min-h-[160px] leading-relaxed`} />
          <div className="flex flex-wrap gap-2">
            <button onClick={() => { navigator.clipboard.writeText(out.text); toast.success('Copied'); }} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-white" style={{ backgroundColor: ACCENT }}><Copy className="h-4 w-4" />Copy text</button>
            <button onClick={() => downloadBlob(new Blob([out.text], { type: 'text/plain' }), 'transcript.txt')} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-foreground/80 bg-muted"><Download className="h-4 w-4" />.txt</button>
            <button onClick={() => downloadBlob(new Blob([out.srt], { type: 'application/x-subrip' }), 'captions.srt')} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-foreground/80 bg-muted"><Download className="h-4 w-4" />.srt</button>
          </div>
        </div>
      )}
    </div>
  );
}
