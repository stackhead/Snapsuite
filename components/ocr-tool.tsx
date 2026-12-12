'use client';

import { useState } from 'react';
import { ScanText, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls } from './tool-ui';

const ACCENT = 'rgb(132,204,22)';

export function OcrTool() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [lang, setLang] = useState<'eng' | 'urd' | 'eng+urd'>('eng');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState('');

  const pick = (f: File) => { setFile(f); setText(''); if (preview) URL.revokeObjectURL(preview); setPreview(URL.createObjectURL(f)); };

  // Paste a screenshot with Ctrl+V
  const onPaste = (e: React.ClipboardEvent) => {
    const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith('image/'));
    if (f) pick(f);
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setProgress(0);
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker(lang, 1, {
        logger: (m: any) => { if (m.status === 'recognizing text') setProgress(Math.round(m.progress * 100)); },
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      setText(data.text.trim());
      if (!data.text.trim()) toast.info('No text found');
    } catch (e: any) { toast.error(e.message || 'OCR failed'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5" onPaste={onPaste}>
      <ToolHeader icon={ScanText} color={ACCENT} title="Image to Text" sub="Copy the text out of a screenshot, photo or scanned page. Tip: paste a screenshot with Ctrl+V." />
      <DropZone accept="image/*" label="Upload or paste an image" color={ACCENT} onFiles={(f) => pick(f[0])}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" className="max-h-56 mx-auto rounded" /> : undefined}
      </DropZone>
      <Chips value={lang} onChange={setLang} color={ACCENT} options={[{ v: 'eng', label: 'English' }, { v: 'urd', label: 'Urdu' }, { v: 'eng+urd', label: 'Both' }]} />
      <ActionButton onClick={run} busy={busy} disabled={!file} busyText={progress ? `Reading… ${progress}%` : 'Loading language…'} color={ACCENT}>
        <ScanText className="h-4 w-4" />Get text
      </ActionButton>
      {text && (
        <div className="space-y-2">
          <textarea dir="auto" className={`${inputCls} min-h-[180px]`} value={text} onChange={(e) => setText(e.target.value)} />
          <button onClick={() => { navigator.clipboard.writeText(text); toast.success('Copied'); }} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-black font-medium" style={{ backgroundColor: ACCENT }}><Copy className="h-4 w-4" />Copy</button>
        </div>
      )}
    </div>
  );
}
