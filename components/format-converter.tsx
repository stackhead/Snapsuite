'use client';

import { useState, useRef, useCallback } from 'react';
import { ImageIcon, Upload, Download } from 'lucide-react';
import { toast } from 'sonner';

type OutputFormat = 'png' | 'jpeg' | 'webp';

interface ImageInfo {
  file: File;
  url: string;
  width: number;
  height: number;
}

export function FormatConverter() {
  const [imageInfo, setImageInfo] = useState<ImageInfo | null>(null);
  const [format, setFormat] = useState<OutputFormat>('png');
  const [quality, setQuality] = useState(92);
  const [outputSize, setOutputSize] = useState<string | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadImage = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageInfo({ file, url, width: img.naturalWidth, height: img.naturalHeight });
      setOutputSize(null);
    };
    img.src = url;
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) loadImage(file);
    else toast.error('Please drop an image file');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImage(file);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleConvert = () => {
    if (!imageInfo) return;
    setIsConverting(true);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d')!.drawImage(img, 0, 0);
      canvas.toBlob(blob => {
        if (!blob) { toast.error('Conversion failed'); setIsConverting(false); return; }
        setOutputSize(formatBytes(blob.size));
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const baseName = imageInfo.file.name.replace(/\.[^.]+$/, '');
        a.href = url;
        a.download = `${baseName}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Image downloaded!');
        setIsConverting(false);
      }, `image/${format}`, quality / 100);
    };
    img.src = imageInfo.url;
  };

  const formats: { id: OutputFormat; label: string }[] = [
    { id: 'png', label: 'PNG' },
    { id: 'jpeg', label: 'JPEG' },
    { id: 'webp', label: 'WEBP' },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <ImageIcon className="h-5 w-5" style={{ color: 'rgb(99,102,241)' }} />
        Image Convert
      </h2>

      {/* Drop zone */}
      <div
        className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-colors"
        onDrop={handleDrop}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-muted-foreground text-sm">Drop an image or click to select</p>
        <p className="text-muted-foreground/80 text-xs mt-1">Supports all image formats</p>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
      </div>

      {/* File info */}
      {imageInfo && (
        <div className="bg-muted/50 rounded-xl p-3 border border-border">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageInfo.url} alt="" className="w-12 h-12 object-cover rounded" />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-foreground truncate">{imageInfo.file.name}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {imageInfo.width} × {imageInfo.height}px · {formatBytes(imageInfo.file.size)}
              </p>
            </div>
          </div>
        </div>
      )}

      {imageInfo && (
        <>
          {/* Format selector */}
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">Output Format</label>
            <div className="flex gap-2">
              {formats.map(f => (
                <button
                  key={f.id}
                  onClick={() => setFormat(f.id)}
                  className="px-4 py-1.5 rounded-lg text-sm font-medium transition-colors"
                  style={
                    format === f.id
                      ? { backgroundColor: 'rgb(99,102,241)', color: '#fff' }
                      : { backgroundColor: 'hsl(var(--muted) / 0.5)', color: '#9ca3af' }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quality slider — only for JPEG/WEBP */}
          {(format === 'jpeg' || format === 'webp') && (
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Quality: {quality}%</label>
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                onChange={e => setQuality(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>
          )}

          {/* Output size estimate */}
          {outputSize && (
            <p className="text-xs text-muted-foreground">Estimated output size: <span className="text-foreground">{outputSize}</span></p>
          )}

          <button
            onClick={handleConvert}
            disabled={isConverting}
            className="w-full flex items-center justify-center gap-2 font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50 text-foreground"
            style={{ backgroundColor: 'rgb(99,102,241)' }}
          >
            <Download className="h-4 w-4" />
            {isConverting ? 'Converting…' : `Convert & Download as ${format.toUpperCase()}`}
          </button>
        </>
      )}
    </div>
  );
}
