'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Download, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { ActionButton, downloadBlob } from './tool-ui';

// Real AI upscaling (ESRGAN) running in the browser with TensorFlow.js.
// The model (~1 MB) downloads from a CDN the first time.
const SCALES = [2, 3, 4] as const;
type Scale = typeof SCALES[number];
const MAX_INPUT_PIXELS = 1_200_000; // keeps memory sane in the browser

export function ImageUpscaler() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileName, setFileName] = useState('image');
  const [scale, setScale] = useState<Scale>(2);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; blob: Blob; w: number; h: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { setImg(image); setPreviewUrl(url); setFileName(file.name.replace(/\.[^.]+$/, '')); setResult(null); };
    image.src = url;
  }, []);

  const run = async () => {
    if (!img) return;
    setBusy(true); setProgress(0); setResult(null);
    try {
      const px = img.naturalWidth * img.naturalHeight;
      if (px > MAX_INPUT_PIXELS) throw new Error(`Image is too big for the browser (${img.naturalWidth}×${img.naturalHeight}). Resize it to about 1000px first.`);
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const { default: Upscaler } = await import('upscaler');
      const model = scale === 2 ? (await import('@upscalerjs/esrgan-slim/2x')).default
        : scale === 3 ? (await import('@upscalerjs/esrgan-slim/3x')).default
        : (await import('@upscalerjs/esrgan-slim/4x')).default;
      const upscaler = new Upscaler({ model });
      const dataUrl = (await upscaler.upscale(img, {
        patchSize: 64, padding: 4, output: 'base64',
        progress: (p: number) => setProgress(Math.round(p * 100)),
      } as any)) as unknown as string;
      await upscaler.dispose();
      const blob = await (await fetch(dataUrl)).blob();
      setResult({ url: URL.createObjectURL(blob), blob, w: img.naturalWidth * scale, h: img.naturalHeight * scale });
      toast.success(`${scale}× AI upscale done`);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Upscaling failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-foreground font-semibold text-lg flex items-center gap-2"><Sparkles className="h-5 w-5 text-orange-500" />AI Image Upscaler</h2>
        <p className="text-muted-foreground text-sm mt-0.5">Real AI upscaling (ESRGAN) — adds detail instead of just stretching. Runs in your browser.</p>
      </div>

      <div
        className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:border-orange-500/50 hover:bg-orange-500/5 transition-colors"
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) handleFile(f); }}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => !busy && inputRef.current?.click()}
      >
        {previewUrl ? (
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Original" className="max-h-40 max-w-full object-contain rounded" />
            {img && <p className="text-muted-foreground text-xs">{img.naturalWidth} × {img.naturalHeight}px — click to change</p>}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4">
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground text-sm">Drop image or click to upload</p>
            <p className="text-muted-foreground/80 text-xs">Best for small images (up to ~1000px)</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
      </div>

      {img && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {SCALES.map((s) => (
              <button key={s} onClick={() => setScale(s)}
                className={`py-2 rounded-lg text-sm font-semibold transition-colors border ${scale === s ? 'bg-orange-600 border-orange-600 text-white' : 'bg-muted/50 border-border text-muted-foreground hover:text-white'}`}>
                {s}×
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Output: <span className="text-foreground font-mono">{img.naturalWidth * scale} × {img.naturalHeight * scale}px</span></p>
          <ActionButton onClick={run} busy={busy} busyText={progress ? `Upscaling… ${progress}%` : 'Loading AI model…'} color="rgb(234,88,12)">
            <Sparkles className="h-4 w-4" />Upscale {scale}×
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result.url} alt="Upscaled" className="max-h-80 mx-auto rounded" />
          <button onClick={() => downloadBlob(result.blob, `${fileName}_${scale}x.png`)} className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium text-white bg-orange-600">
            <Download className="h-4 w-4" />Download {result.w}×{result.h} PNG
          </button>
        </div>
      )}
    </div>
  );
}
