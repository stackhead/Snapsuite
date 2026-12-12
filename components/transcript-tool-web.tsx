'use client';

import { useState } from 'react';
import { FileAudio, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import { decodeTo16kMono, transcribeWeb, splitCues, toSrt, terminateWhisper, Lang, WhisperSize, Progress } from '@/lib/captions-web';

const ACCENT = 'rgb(168,85,247)';

export function TranscriptToolWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [lang, setLang] = useState<Lang>('urdu');
  const [translate, setTranslate] = useState(false);
  const [model, setModel] = useState<WhisperSize>('small');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [out, setOut] = useState<{ text: string; srt: string } | null>(null);

  const run = async () => {
    if (!file) return;
    setBusy(true); setOut(null); setProg({ stage: 'decode-audio', progress: 0, detail: 'Reading audio' });
    try {
      const pcm = await decodeTo16kMono(file, setProg);
      if (pcm.length < 16000 * 0.5) throw new Error('No audio found in this file');
      const cues = await transcribeWeb(pcm, { model, language: lang, task: translate ? 'translate' : 'transcribe', onProgress: setProg });
      if (!cues.length) throw new Error('No speech was recognised');
      const srt = toSrt(splitCues(cues, 0));
      setOut({ text: cues.map((c) => c.text).join(' '), srt });
      toast.success(`Transcribed ${Math.round(pcm.length / 16000)}s of audio`);
    } catch (e: any) {
      toast.error(e.message || 'Transcription failed');
    } finally {
      setBusy(false); setProg(null);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileAudio} color={ACCENT} title="Transcript" sub="Get the words from your own audio/video file. Whisper runs inside your browser — the file never leaves your device." />

      <p className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 px-3 py-2">
        Pasting a YouTube / Instagram / TikTok link needs the PC version of Snapsuite. Here, upload the file instead.
      </p>

      <DropZone accept="audio/*,video/*" label="Upload audio or video" color={ACCENT} onFiles={(f) => setFile(f[0])}>
        {file ? <p className="text-sm text-foreground/80">{file.name} · {formatBytes(file.size)}</p> : undefined}
      </DropZone>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Spoken language</p>
        <Chips value={lang} onChange={setLang} color={ACCENT} options={[
          { v: 'urdu', label: 'Urdu' }, { v: 'english', label: 'English' }, { v: 'hindi', label: 'Hindi' }, { v: 'auto', label: 'Auto' },
        ]} />
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm text-foreground/80">
        <label className="flex items-center gap-2"><input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />Translate to English</label>
        <label className="flex items-center gap-2">Model
          <select value={model} onChange={(e) => setModel(e.target.value as WhisperSize)} className="bg-muted/50 border border-border rounded px-2 py-1 text-foreground">
            <option value="small">Small (best, ~250 MB download)</option>
            <option value="base">Base (faster, ~80 MB)</option>
            <option value="tiny">Tiny (fastest, ~40 MB, rough)</option>
          </select>
        </label>
      </div>

      <ActionButton onClick={run} busy={busy} disabled={!file} busyText={prog ? `${prog.detail || 'Working…'} ${Math.round(prog.progress)}%` : 'Working…'} color={ACCENT}>
        <FileAudio className="h-4 w-4" />Get transcript
      </ActionButton>
      {busy && prog && (
        <div className="space-y-1">
          <div className="h-1.5 rounded bg-muted overflow-hidden"><div className="h-full transition-all" style={{ width: `${Math.max(2, prog.progress)}%`, backgroundColor: ACCENT }} /></div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>First run downloads the model once; it is cached in your browser after that.</span>
            <button onClick={() => { terminateWhisper(); setBusy(false); setProg(null); }} className="underline">Cancel</button>
          </div>
        </div>
      )}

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
