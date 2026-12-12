'use client';

import { useState, useRef, useEffect } from 'react';
import { QrCode, Download } from 'lucide-react';
import QRCode from 'qrcode';

const ACCENT = 'rgb(20,184,166)';

export function QrGenerator() {
  const [text, setText] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasQr, setHasQr] = useState(false);

  const normalizeText = (raw: string) => {
    const t = raw.trim();
    if (!t) return t;
    // Auto-prepend https:// if it looks like a domain/URL but has no protocol
    if (/^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(\/|$)/.test(t) && !/^https?:\/\//i.test(t)) {
      return 'https://' + t;
    }
    return t;
  };

  useEffect(() => {
    const value = normalizeText(text);
    if (!value || !canvasRef.current) {
      setHasQr(false);
      return;
    }
    QRCode.toCanvas(canvasRef.current, value, {
      width: 256,
      margin: 2,
      color: { dark: '#ffffff', light: '#111827' },
    }).then(() => setHasQr(true)).catch(() => setHasQr(false));
  }, [text]);

  const download = () => {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'qrcode.png';
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <QrCode className="h-5 w-5" style={{ color: ACCENT }} />
          QR Code Generator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Generate a QR code for any text or URL</p>
      </div>

      <input
        type="text"
        placeholder="Enter text or URL…"
        value={text}
        onChange={e => setText(e.target.value)}
        className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(20,184,166)]/40 transition-colors"
      />

      <div className="flex flex-col items-center gap-4">
        <div
          className="rounded-xl overflow-hidden border border-border"
          style={{ display: hasQr ? 'block' : 'none' }}
        >
          <canvas ref={canvasRef} />
        </div>

        {!hasQr && (
          <div className="w-64 h-64 rounded-xl border border-border bg-muted/50 flex items-center justify-center">
            <QrCode className="h-16 w-16 text-foreground" />
          </div>
        )}

        {hasQr && (
          <button
            onClick={download}
            className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium text-foreground transition-colors"
            style={{ backgroundColor: ACCENT }}
          >
            <Download className="h-4 w-4" />
            Download PNG
          </button>
        )}
      </div>
    </div>
  );
}
