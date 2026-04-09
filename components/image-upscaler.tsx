'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Download, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

const SCALES = [2, 4, 8, 16] as const;
type Scale = typeof SCALES[number];

export function ImageUpscaler() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileName, setFileName] = useState('image');
  const [scale, setScale] = useState<Scale>(4);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setPreviewUrl(url);
      setFileName(file.name.replace(/\.[^.]+$/, ''));
    };
    image.src = url;
  }, []);

  const applySharpening = (ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) => {
    const imageData = ctx.getImageData(0, 0, width, height);
    const { data } = imageData;
    const center = 8 + 1 / amount;
    const kernel = [-1, -1, -1, -1, center, -1, -1, -1, -1];
    const output = new Uint8ClampedArray(data.length);
    for (let i = 0; i < data.length; i++) output[i] = data[i];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              const idx = ((y + ky) * width + (x + kx)) * 4 + c;
              sum += data[idx] * kernel[(ky + 1) * 3 + (kx + 1)];
            }
          }
          output[(y * width + x) * 4 + c] = Math.min(255, Math.max(0, sum));
        }
      }
    }
    const outData = ctx.createImageData(width, height);
    outData.data.set(output);
    ctx.putImageData(outData, 0, 0);
  };

  const handleUpscale = async () => {
    if (!img) return;
    setIsProcessing(true);
    try {
      const passes = Math.log2(scale);
      let currentCanvas = document.createElement('canvas');
      currentCanvas.width = img.naturalWidth;
      currentCanvas.height = img.naturalHeight;
      const initCtx = currentCanvas.getContext('2d')!;
      initCtx.drawImage(img, 0, 0);

      for (let pass = 0; pass < passes; pass++) {
        setProgress(`Upscaling… pass ${pass + 1} of ${passes}`);
        await new Promise(r => setTimeout(r, 0));

        const nextCanvas = document.createElement('canvas');
        nextCanvas.width = currentCanvas.width * 2;
        nextCanvas.height = currentCanvas.height * 2;
        const ctx = nextCanvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(currentCanvas, 0, 0, nextCanvas.width, nextCanvas.height);
        applySharpening(ctx, nextCanvas.width, nextCanvas.height, pass < passes - 1 ? 0.3 : 0.5);
        currentCanvas = nextCanvas;
      }

      setProgress('Preparing download…');
      await new Promise(r => setTimeout(r, 0));

      currentCanvas.toBlob(blob => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${fileName}_${scale}x.png`;
        a.click();
        toast.success(`${scale}× upscale complete!`);
        setProgress('');
        setIsProcessing(false);
      }, 'image/png');
    } catch (e) {
      toast.error('Upscaling failed');
      console.error(e);
      setProgress('');
      setIsProcessing(false);
    }
  };

  const outW = img ? img.naturalWidth * scale : 0;
  const outH = img ? img.naturalHeight * scale : 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">AI Image Upscaler</h2>
        <p className="text-gray-400 text-sm mt-0.5">Upscale images up to 16× with multi-pass quality enhancement</p>
      </div>

      <div
        className="border-2 border-dashed border-white/10 rounded-xl p-6 text-center cursor-pointer hover:border-orange-500/50 hover:bg-orange-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) handleFile(f); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => !isProcessing && inputRef.current?.click()}
      >
        {previewUrl ? (
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Original" className="max-h-40 max-w-full object-contain rounded" />
            {img && <p className="text-gray-500 text-xs">{img.naturalWidth} × {img.naturalHeight}px — click to change</p>}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4">
            <Upload className="h-8 w-8 text-gray-500" />
            <p className="text-gray-400 text-sm">Drop image or click to upload</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
      </div>

      {img && (
        <div className="space-y-4">
          <div>
            <label className="text-xs text-gray-400 mb-2 block">Scale Factor</label>
            <div className="grid grid-cols-4 gap-2">
              {SCALES.map(s => (
                <button key={s} onClick={() => setScale(s)}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors border ${
                    scale === s
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                  }`}>
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-gray-500">
            Output: <span className="text-white font-mono">{outW} × {outH}px</span>
            {' '}· {(outW * outH / 1_000_000).toFixed(1)} MP
          </p>

          <button onClick={handleUpscale} disabled={isProcessing}
            className="w-full flex items-center justify-center gap-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            {isProcessing
              ? <><Loader2 className="h-4 w-4 animate-spin" />{progress || 'Processing…'}</>
              : <><Sparkles className="h-4 w-4" />Upscale {scale}×</>}
          </button>
        </div>
      )}
    </div>
  );
}
