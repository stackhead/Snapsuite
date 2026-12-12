'use client';

import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { FileImage, Download, X, FileArchive } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
}

const ACCENT = '#f59e0b';
const MAX_PIXELS = 36_000_000; // keep canvases within browser limits

type Fmt = 'png' | 'jpg';
type Scale = '1' | '2' | '3';

interface PageImg {
  page: number;
  url: string;
  blob: Blob;
  w: number;
  h: number;
}

// ---- tiny store-only ZIP writer (images are already compressed) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(d: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC_TABLE[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeZip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true); // 1980-01-01
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    parts.push(local, f.data);

    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + f.data.length;
  }
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end] as BlobPart[], { type: 'application/zip' });
}

function canvasToBlob(c: HTMLCanvasElement, type: string, q?: number) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, q));
}

export function PdfToImages() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [fmt, setFmt] = useState<Fmt>('png');
  const [scale, setScale] = useState<Scale>('2');
  const [quality, setQuality] = useState(90);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [images, setImages] = useState<PageImg[]>([]);
  const urlsRef = useRef<string[]>([]);

  const clearImages = () => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];
    setImages([]);
  };

  useEffect(() => () => urlsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const base = (file?.name || 'document').replace(/\.pdf$/i, '').replace(/[^\w.-]+/g, '-');

  const load = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    clearImages();
    setFile(f);
    setThumbs([]);
    setLoading(true);
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      setBytes(b);
      const pdf = await pdfjsLib.getDocument({ data: b.slice() }).promise;
      const out: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 140 / vp.width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        out.push(canvas.toDataURL('image/jpeg', 0.7));
        setThumbs([...out]);
      }
      await pdf.destroy();
    } catch (e: any) {
      console.error(e);
      toast.error(e?.name === 'PasswordException' ? 'This PDF is password-protected' : 'Could not read this PDF');
      setFile(null);
      setBytes(null);
    } finally {
      setLoading(false);
    }
  };

  const convert = async () => {
    if (!bytes) return;
    setBusy(true);
    clearImages();
    try {
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      const out: PageImg[] = [];
      let clamped = false;
      for (let i = 1; i <= pdf.numPages; i++) {
        setProgress(`Rendering page ${i} of ${pdf.numPages}…`);
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        let s = Number(scale);
        if (vp1.width * vp1.height * s * s > MAX_PIXELS) {
          s = Math.sqrt(MAX_PIXELS / (vp1.width * vp1.height));
          clamped = true;
        }
        const viewport = page.getViewport({ scale: s });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const blob = fmt === 'png'
          ? await canvasToBlob(canvas, 'image/png')
          : await canvasToBlob(canvas, 'image/jpeg', quality / 100);
        const url = URL.createObjectURL(blob);
        urlsRef.current.push(url);
        out.push({ page: i, url, blob, w: canvas.width, h: canvas.height });
        canvas.width = canvas.height = 0; // free memory
        page.cleanup();
      }
      await pdf.destroy();
      setImages(out);
      if (clamped) toast.info('Some large pages were rendered at a lower scale to stay within browser limits');
      toast.success(`${out.length} image${out.length === 1 ? '' : 's'} ready`);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Could not render pages');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const ext = fmt === 'png' ? 'png' : 'jpg';
  const nameFor = (p: number) => `${base}-page-${String(p).padStart(String(images.length).length, '0')}.${ext}`;

  const downloadAll = async () => {
    if (images.length === 1) { downloadBlob(images[0].blob, nameFor(1)); return; }
    const files = await Promise.all(images.map(async (im) => ({ name: nameFor(im.page), data: new Uint8Array(await im.blob.arrayBuffer()) })));
    downloadBlob(makeZip(files), `${base}-images.zip`);
  };

  const reset = () => { clearImages(); setFile(null); setBytes(null); setThumbs([]); };
  const total = images.reduce((s, i) => s + i.blob.size, 0);
  const shown = images.length ? images.map((i) => i.url) : thumbs;

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileImage} color={ACCENT} title="PDF → Images" sub="Turn every page of a PDF into a PNG or JPG image. Runs in your browser — nothing is uploaded." />

      {!file ? (
        <DropZone accept="application/pdf,.pdf" onFiles={load} label="Choose a PDF" color={ACCENT} />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <FileImage className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {formatBytes(file.size)}{thumbs.length ? ` · ${thumbs.length} page${thumbs.length === 1 ? '' : 's'}` : ''}</span>
          <button onClick={reset} aria-label="Remove PDF" className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button>
        </div>
      )}

      {file && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground" id="pti-fmt">Format</p>
              <div role="group" aria-labelledby="pti-fmt">
                <Chips value={fmt} onChange={(v) => { setFmt(v); clearImages(); }} color={ACCENT} options={[{ v: 'png', label: 'PNG (sharp, larger)' }, { v: 'jpg', label: 'JPG (smaller)' }]} />
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground" id="pti-scale">Scale</p>
              <div role="group" aria-labelledby="pti-scale">
                <Chips value={scale} onChange={(v) => { setScale(v); clearImages(); }} color={ACCENT} options={[{ v: '1', label: '1× (72 DPI)' }, { v: '2', label: '2× (144 DPI)' }, { v: '3', label: '3× (216 DPI)' }]} />
              </div>
            </div>
          </div>
          {fmt === 'jpg' && (
            <label className="block space-y-1 text-xs text-muted-foreground">
              JPG quality: <span className="text-foreground">{quality}%</span>
              <input type="range" min={40} max={100} step={5} value={quality} onChange={(e) => { setQuality(+e.target.value); clearImages(); }} className="w-full" style={{ accentColor: ACCENT }} />
            </label>
          )}

          <ActionButton onClick={convert} busy={busy} busyText={progress || 'Rendering…'} disabled={loading || !thumbs.length} color={ACCENT}>
            <FileImage className="h-4 w-4" />Convert {thumbs.length || ''} page{thumbs.length === 1 ? '' : 's'}
          </ActionButton>

          {images.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
              <span className="text-sm text-foreground/80 flex-1">{images.length} image{images.length === 1 ? '' : 's'} · {formatBytes(total)}</span>
              <button onClick={downloadAll} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}>
                {images.length > 1 ? <FileArchive className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                {images.length > 1 ? 'Download all (.zip)' : 'Download'}
              </button>
            </div>
          )}

          {loading && !thumbs.length && <p className="text-sm text-muted-foreground">Reading PDF…</p>}

          {shown.length > 0 && (
            <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {shown.map((src, i) => {
                const im = images[i];
                return (
                  <li key={i} className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
                    <div className="flex aspect-[1/1.3] items-center justify-center bg-muted/50 p-1.5">
                      <img src={src} alt={`Page ${i + 1}`} className="max-h-full max-w-full object-contain shadow" />
                    </div>
                    <div className="flex items-center gap-1 border-t border-border px-2 py-1.5">
                      <span className="flex-1 truncate text-[11px] text-muted-foreground">
                        {im ? `${im.w}×${im.h} · ${formatBytes(im.blob.size)}` : `Page ${i + 1}`}
                      </span>
                      {im && (
                        <button onClick={() => downloadBlob(im.blob, nameFor(im.page))} aria-label={`Download page ${im.page}`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {loading && thumbs.length > 0 && <p className="text-xs text-muted-foreground">Loading pages… {thumbs.length}</p>}
        </>
      )}
    </div>
  );
}
