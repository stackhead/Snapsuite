'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Upload, Download, RotateCcw } from 'lucide-react';

interface Adjustments { brightness: number; contrast: number; saturation: number; sharpness: number; }
const defaults: Adjustments = { brightness: 100, contrast: 100, saturation: 100, sharpness: 0 };

export function ImageEnhancer() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState('image');
  const [adj, setAdj] = useState<Adjustments>(defaults);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadImage = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setFileName(file.name.replace(/\.[^.]+$/, ''));
      setAdj(defaults);
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }, []);

  useEffect(() => {
    if (!img || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%)`;
    ctx.drawImage(img, 0, 0);

    // Basic sharpness using unsharp mask via convolution
    if (adj.sharpness > 0) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { data, width, height } = imageData;
      const amount = adj.sharpness / 100;
      const center = 8 + 1 / amount;
      // Simple 3x3 sharpen kernel
      const kernel = [-1, -1, -1, -1, center, -1, -1, -1, -1];
      const output = new Uint8ClampedArray(data.length);
      // Copy alpha channel and border pixels unchanged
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
            const idx = (y * width + x) * 4 + c;
            output[idx] = Math.min(255, Math.max(0, sum));
          }
        }
      }
      const outData = ctx.createImageData(width, height);
      outData.data.set(output);
      ctx.putImageData(outData, 0, 0);
    }
  }, [img, adj]);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName}_enhanced.jpg`;
      a.click();
    }, 'image/jpeg', 0.95);
  };

  const sliders = [
    { key: 'brightness' as const, label: 'Brightness', min: 0, max: 200, color: 'accent-yellow-400' },
    { key: 'contrast' as const, label: 'Contrast', min: 0, max: 200, color: 'accent-blue-400' },
    { key: 'saturation' as const, label: 'Saturation', min: 0, max: 300, color: 'accent-pink-400' },
    { key: 'sharpness' as const, label: 'Sharpness', min: 0, max: 100, color: 'accent-orange-400' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-foreground font-semibold text-lg">Image Enhancer</h2>
        <p className="text-muted-foreground text-sm mt-0.5">Adjust brightness, contrast, saturation, and sharpness</p>
      </div>

      <div
        className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:border-orange-500/50 hover:bg-orange-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) loadImage(f); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        {img ? (
          <canvas ref={canvasRef} className="max-h-48 max-w-full mx-auto rounded object-contain" style={{ imageRendering: 'auto' }} />
        ) : (
          <div className="flex flex-col items-center gap-2 py-4">
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground text-sm">Drop image or click to upload</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) loadImage(e.target.files[0]); }} />
      </div>

      {img && (
        <div className="space-y-4">
          {sliders.map(s => (
            <div key={s.key}>
              <div className="flex justify-between mb-1">
                <label className="text-xs text-muted-foreground">{s.label}</label>
                <span className="text-xs text-foreground font-mono">{adj[s.key]}{s.key === 'sharpness' ? '' : '%'}</span>
              </div>
              <input type="range" min={s.min} max={s.max} value={adj[s.key]}
                onChange={e => setAdj(prev => ({ ...prev, [s.key]: Number(e.target.value) }))}
                className={`w-full ${s.color}`} />
            </div>
          ))}

          <div className="flex gap-3">
            <button onClick={() => setAdj(defaults)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground text-sm transition-colors">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button onClick={handleDownload}
              className="flex-1 flex items-center justify-center gap-2 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-lg py-2 text-sm transition-colors">
              <Download className="h-4 w-4" /> Download Enhanced
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

