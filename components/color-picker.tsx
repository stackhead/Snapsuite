'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Palette, Copy, Check, ImagePlus, X } from 'lucide-react';

const ACCENT = 'rgb(236,72,153)';
const MAX_PALETTE = 10;
const STORAGE_KEY = 'snapkit_color_palette';

function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b, str: `rgb(${r}, ${g}, ${b})` };
}

function hexToHsl(hex: string) {
  let { r, g, b } = hexToRgb(hex);
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <button
      onClick={copy}
      className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs transition-colors"
      style={{ backgroundColor: copied ? `${ACCENT}20` : 'hsl(var(--muted) / 0.5)', color: copied ? ACCENT : '#9ca3af' }}
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

export function ColorPicker() {
  const [color, setColor] = useState('#3b82f6');
  const [palette, setPalette] = useState<string[]>([]);
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [eyedropper, setEyedropper] = useState(false);
  const imgCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setPalette(JSON.parse(stored));
    } catch {}
  }, []);

  const saveToPalette = (hex: string) => {
    const updated = [hex, ...palette.filter(c => c !== hex)].slice(0, MAX_PALETTE);
    setPalette(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const handleChange = (hex: string) => {
    setColor(hex);
    saveToPalette(hex);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setImgSrc(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const drawImageToCanvas = useCallback((src: string) => {
    const canvas = imgCanvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      const maxW = 400, maxH = 260;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = src;
  }, []);

  useEffect(() => { if (imgSrc) drawImageToCanvas(imgSrc); }, [imgSrc, drawImageToCanvas]);

  const pickFromCanvas = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = imgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor((e.clientX - rect.left) * scaleX);
    const y = Math.floor((e.clientY - rect.top) * scaleY);
    const data = canvas.getContext('2d')!.getImageData(x, y, 1, 1).data;
    const r = data[0], g = data[1], b = data[2];
    const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    handleChange(hex);
  };

  const rgb = hexToRgb(color);
  const hsl = hexToHsl(color);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Palette className="h-5 w-5" style={{ color: ACCENT }} />
          Color Picker
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Pick a color and copy in any format</p>
      </div>

      {/* Image picker */}
      <div>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
        {!imgSrc ? (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 w-full px-3 py-2.5 rounded-lg border border-dashed border-input text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors justify-center"
          >
            <ImagePlus className="h-4 w-4" />
            Pick color from image
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Click anywhere on image to pick color</p>
              <button onClick={() => { setImgSrc(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} className="text-muted-foreground/80 hover:text-red-600 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <canvas
              ref={imgCanvasRef}
              onClick={pickFromCanvas}
              className="rounded-xl border border-border w-full cursor-crosshair"
              style={{ maxHeight: 260, objectFit: 'contain' }}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <input
            type="color"
            value={color}
            onChange={e => handleChange(e.target.value)}
            className="w-32 h-32 rounded-2xl border-4 border-border cursor-pointer bg-transparent p-0"
            style={{ appearance: 'none' }}
          />
          <div
            className="absolute inset-0 rounded-2xl pointer-events-none border-4 border-border"
            style={{ backgroundColor: color }}
          />
        </div>
        <p className="text-lg font-mono text-foreground">{color.toUpperCase()}</p>
      </div>

      <div className="space-y-2">
        {[
          { label: 'HEX', value: color.toUpperCase() },
          { label: 'RGB', value: rgb.str },
          { label: 'HSL', value: hsl },
        ].map(({ label, value }) => (
          <div key={label} className="bg-muted/50 rounded-xl p-3 border border-border flex items-center gap-3">
            <span className="text-xs font-semibold text-muted-foreground w-8">{label}</span>
            <span className="flex-1 text-sm font-mono text-foreground">{value}</span>
            <CopyButton value={value} />
          </div>
        ))}
      </div>

      {palette.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Recent colors</p>
          <div className="flex flex-wrap gap-2">
            {palette.map(c => (
              <button
                key={c}
                title={c}
                onClick={() => setColor(c)}
                className="w-8 h-8 rounded-lg border-2 transition-transform hover:scale-110"
                style={{ backgroundColor: c, borderColor: c === color ? 'white' : 'transparent' }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
