'use client';

import { useState, useRef, useCallback } from 'react';
import { Download, Loader2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';

export function ImageBgRemove() {
  const [originalUrl, setOriginalUrl] = useState('');
  const [resultUrl, setResultUrl] = useState('');
  const [fileName, setFileName] = useState('image');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState('');
  const [mode, setMode] = useState<'ai' | 'white'>('ai');
  const [threshold, setThreshold] = useState(240);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<File | null>(null);

  const handleFile = useCallback((file: File) => {
    setOriginalUrl(URL.createObjectURL(file));
    setResultUrl('');
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    fileRef.current = file;
  }, []);

  const removeWhiteBackground = (file: File, thresh: number): Promise<string> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imageData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r >= thresh && g >= thresh && b >= thresh) d[i + 3] = 0;
        }
        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob(blob => blob ? resolve(URL.createObjectURL(blob)) : reject(), 'image/png');
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });

  const handleRemove = async () => {
    if (!fileRef.current) return;
    setIsProcessing(true);
    try {
      if (mode === 'white') {
        setProgress('Removing white background…');
        const url = await removeWhiteBackground(fileRef.current, threshold);
        setResultUrl(url);
        setProgress('');
        toast.success('Background removed!');
      } else {
        setProgress('Loading model…');
        const { removeBackground } = await import('@imgly/background-removal');
        setProgress('Removing background…');
        const blob = await removeBackground(fileRef.current, {
          debug: false,
          progress: (key: string, current: number, total: number) => {
            if (key.includes('fetch')) setProgress(`Downloading model… ${Math.round(current / total * 100)}%`);
          },
        });
        setResultUrl(URL.createObjectURL(blob));
        setProgress('');
        toast.success('Background removed!');
      }
    } catch (e) {
      toast.error('Failed to remove background');
      console.error(e);
      setProgress('');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-foreground font-semibold text-lg">Background Remove</h2>
        <p className="text-muted-foreground text-sm mt-0.5">AI-powered background removal — runs in your browser</p>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-2">
        {(['ai', 'white'] as const).map(m => (
          <button
            key={m}
            onClick={() => { setMode(m); setResultUrl(''); }}
            className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors border"
            style={{
              backgroundColor: mode === m ? 'rgba(16,185,129,0.15)' : 'hsl(var(--muted) / 0.5)',
              borderColor: mode === m ? 'rgba(16,185,129,0.4)' : 'hsl(var(--border))',
              color: mode === m ? 'rgb(52,211,153)' : '#9ca3af',
            }}
          >
            {m === 'ai' ? '✦ AI Remove (photos)' : '◻ Remove White BG (graphics/QR)'}
          </button>
        ))}
      </div>

      {mode === 'white' && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Threshold (how white counts as background)</span>
            <span>{threshold}</span>
          </div>
          <input
            type="range" min={180} max={255} value={threshold}
            onChange={e => { setThreshold(Number(e.target.value)); setResultUrl(''); }}
            className="w-full accent-emerald-500"
          />
          <div className="flex justify-between text-xs text-muted-foreground/80">
            <span>Strict (only pure white)</span>
            <span>Loose (light grays too)</span>
          </div>
        </div>
      )}

      <div
        className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) handleFile(f); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => !isProcessing && inputRef.current?.click()}
      >
        {originalUrl ? (
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={originalUrl} alt="Original" className="max-h-32 max-w-full object-contain rounded" />
            <p className="text-muted-foreground text-xs">{fileName} — click to change</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Wand2 className="h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground text-sm">Drop image or click to upload</p>
            <p className="text-muted-foreground/80 text-xs">First run downloads AI model (~40 MB, cached)</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
      </div>

      {originalUrl && (
        <button onClick={handleRemove} disabled={isProcessing}
          className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
          {isProcessing ? <><Loader2 className="h-4 w-4 animate-spin" />{progress || 'Processing…'}</> : <><Wand2 className="h-4 w-4" />Remove Background</>}
        </button>
      )}

      {resultUrl && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Result</p>
          <div className="rounded-xl overflow-hidden border border-border bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjEwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjNDA0MDQwIi8+PHJlY3QgeD0iMTAiIHk9IjEwIiB3aWR0aD0iMTAiIGhlaWdodD0iMTAiIGZpbGw9IiM0MDQwNDAiLz48cmVjdCB4PSIxMCIgd2lkdGg9IjEwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjMmEyYTJhIi8+PHJlY3QgeT0iMTAiIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCIgZmlsbD0iIzJhMmEyYSIvPjwvc3ZnPg==')] bg-repeat">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resultUrl} alt="Result" className="w-full object-contain max-h-64" />
          </div>
          <a href={resultUrl} download={`${fileName}_no_bg.png`}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <Download className="h-4 w-4" />
            Download PNG (transparent)
          </a>
        </div>
      )}
    </div>
  );
}

