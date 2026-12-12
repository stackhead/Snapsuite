'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Download, Lock, Unlock } from 'lucide-react';

export function ImageResizer() {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [origW, setOrigW] = useState(0);
  const [origH, setOrigH] = useState(0);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [locked, setLocked] = useState(true);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [quality, setQuality] = useState(90);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadImage = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setOrigW(image.naturalWidth);
      setOrigH(image.naturalHeight);
      setWidth(image.naturalWidth);
      setHeight(image.naturalHeight);
      setFileName(file.name.replace(/\.[^.]+$/, ''));
      setPreviewUrl(url); // keep alive for preview
    };
    image.src = url;
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith('image/')) loadImage(file);
  }, [loadImage]);

  const handleWidthChange = (val: number) => {
    setWidth(val);
    if (locked && origW > 0) setHeight(Math.round(val * origH / origW));
  };
  const handleHeightChange = (val: number) => {
    setHeight(val);
    if (locked && origH > 0) setWidth(Math.round(val * origW / origH));
  };

  const handleDownload = () => {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);
    const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
    canvas.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName}_${width}x${height}.${ext}`;
      a.click();
    }, format, quality / 100);
  };

  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-foreground font-semibold text-lg">Image Resizer</h2>
        <p className="text-muted-foreground text-sm mt-0.5">Resize images client-side — nothing uploaded to any server</p>
      </div>

      {/* Drop zone */}
      <div
        className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-blue-500/50 hover:bg-blue-500/5 transition-colors"
        onDrop={handleDrop}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        {previewUrl ? (
          <div className="flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Preview" className="max-h-36 max-w-full object-contain rounded" />
            <p className="text-muted-foreground text-xs">{origW} × {origH}px — click to change</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground text-sm">Drop image here or click to upload</p>
            <p className="text-muted-foreground/80 text-xs">JPG, PNG, WebP, GIF</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) loadImage(e.target.files[0]); }} />
      </div>

      {img && (
        <div className="space-y-4">
          {/* Dimensions */}
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Width (px)</label>
              <input type="number" value={width} min={1} onChange={e => handleWidthChange(Number(e.target.value))}
                className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:border-primary" />
            </div>
            <button onClick={() => setLocked(v => !v)} className="mt-5 p-2 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground transition-colors">
              {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            </button>
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Height (px)</label>
              <input type="number" value={height} min={1} onChange={e => handleHeightChange(Number(e.target.value))}
                className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>

          {/* Format + Quality */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Format</label>
              <select value={format} onChange={e => setFormat(e.target.value as typeof format)}
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-foreground text-sm focus:outline-none focus:border-primary">
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
            </div>
            {format !== 'image/png' && (
              <div className="flex-1">
                <label className="text-xs text-muted-foreground mb-1 block">Quality: {quality}%</label>
                <input type="range" min={10} max={100} value={quality} onChange={e => setQuality(Number(e.target.value))}
                  className="w-full accent-blue-500 mt-2" />
              </div>
            )}
          </div>

          <button onClick={handleDownload}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <Download className="h-4 w-4" />
            Download {width}×{height}.{ext}
          </button>
        </div>
      )}
    </div>
  );
}

