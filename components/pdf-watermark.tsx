'use client';

import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFPage, type PDFFont } from 'pdf-lib';
import { Stamp, Download, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import {
  isPdfFile, readBytes, openPdfLib, openPdfjs, renderThumb, pdfBlob, baseName, parsePageSet, pageDisplaySize, placeBox,
  hexToRgb01, loadImage, canvasToBytes,
} from '@/lib/pdf-client';

const ACCENT = '#0ea5e9';

type Mode = 'text' | 'image';
type Pos = 'center' | 'tiled' | 'tl' | 'tr' | 'bl' | 'br';

interface Opts {
  mode: Mode; text: string; color: string; fontSize: number; opacity: number; rotation: number; pos: Pos; imgPct: number;
}

interface Assets { font?: PDFFont; textImg?: PDFImage; img?: PDFImage }

/** Draw a watermark on the given pages (0-based indices) of `doc`. */
async function applyWatermark(doc: PDFDocument, idxs: number[], o: Opts, imageBytes: { png?: Uint8Array; jpg?: Uint8Array } | null) {
  const a: Assets = {};
  let textVector = false;
  if (o.mode === 'text') {
    a.font = await doc.embedFont(StandardFonts.HelveticaBold);
    try { a.font.encodeText(o.text); textVector = true; } catch { textVector = false; }
    if (!textVector) a.textImg = await doc.embedPng(await textToPng(o.text, o.color));
  } else if (imageBytes) {
    a.img = imageBytes.png ? await doc.embedPng(imageBytes.png) : await doc.embedJpg(imageBytes.jpg!);
  }
  const { r, g, b } = hexToRgb01(o.color);
  const opacity = o.opacity / 100;

  for (const i of idxs) {
    const page = doc.getPage(i);
    const { w: pw, h: ph } = pageDisplaySize(page);
    // size of the (unrotated) watermark box in points
    let bw: number, bh: number;
    if (o.mode === 'text') {
      if (textVector) { bw = a.font!.widthOfTextAtSize(o.text, o.fontSize); bh = o.fontSize * 0.72; }
      else { bh = o.fontSize * 1.2; bw = bh * (a.textImg!.width / a.textImg!.height); }
    } else {
      if (!a.img) return;
      bw = (pw * o.imgPct) / 100; bh = bw * (a.img.height / a.img.width);
    }
    const rad = (o.rotation * Math.PI) / 180;
    const ex = (Math.abs(bw * Math.cos(rad)) + Math.abs(bh * Math.sin(rad))) / 2;
    const ey = (Math.abs(bw * Math.sin(rad)) + Math.abs(bh * Math.cos(rad))) / 2;
    const m = Math.min(36, pw * 0.06);
    const centres: [number, number][] = [];
    switch (o.pos) {
      case 'tl': centres.push([m + ex, m + ey]); break;
      case 'tr': centres.push([pw - m - ex, m + ey]); break;
      case 'bl': centres.push([m + ex, ph - m - ey]); break;
      case 'br': centres.push([pw - m - ex, ph - m - ey]); break;
      case 'tiled': {
        const gap = Math.max(24, Math.min(bw, bh * 3));
        const sx = ex * 2 + gap, sy = ey * 2 + gap;
        let row = 0;
        for (let y = ey * 0.5; y < ph + ey; y += sy, row++) {
          for (let x = (row % 2 ? sx / 2 : 0) + ex * 0.5; x < pw + ex; x += sx) centres.push([x, y]);
        }
        break;
      }
      default: centres.push([pw / 2, ph / 2]);
    }
    for (const [cx, cy] of centres) drawOne(page, cx, cy, bw, bh, o, a, textVector, rgb(r, g, b), opacity);
  }
}

function drawOne(page: PDFPage, cx: number, cy: number, bw: number, bh: number, o: Opts, a: Assets, textVector: boolean, color: ReturnType<typeof rgb>, opacity: number) {
  const p = placeBox(page, cx - bw / 2, cy - bh / 2, bw, bh, o.rotation);
  if (o.mode === 'text' && textVector) {
    page.drawText(o.text, { x: p.x, y: p.y, size: o.fontSize, font: a.font, color, opacity, rotate: p.rotate });
  } else {
    const img = o.mode === 'text' ? a.textImg! : a.img!;
    page.drawImage(img, { ...p, opacity });
  }
}

/** Text in any script (e.g. Urdu) → transparent PNG, used when the built-in PDF font can't encode it. */
async function textToPng(text: string, color: string): Promise<Uint8Array> {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const px = 160;
  const font = `bold ${px}px "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", system-ui, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  c.width = Math.max(1, w); c.height = Math.ceil(px * 1.5);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 10, c.height / 2);
  return canvasToBytes(c, 'image/png');
}

export function PdfWatermark() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; lib: PDFDocument; count: number } | null>(null);
  const [o, setO] = useState<Opts>({ mode: 'text', text: 'CONFIDENTIAL', color: '#ef4444', fontSize: 60, opacity: 25, rotation: 45, pos: 'center', imgPct: 40 });
  const [range, setRange] = useState('');
  const [image, setImage] = useState<{ name: string; png?: Uint8Array; jpg?: Uint8Array; url: string } | null>(null);
  const [preview, setPreview] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setO((p) => ({ ...p, [k]: v }));
  const imgUrl = useRef('');

  useEffect(() => () => { if (imgUrl.current) URL.revokeObjectURL(imgUrl.current); }, []);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const bytes = await readBytes(f);
      const lib = await openPdfLib(bytes);
      setFile({ name: f.name, bytes, lib, count: lib.getPageCount() });
    } catch (e: any) { toast.error(e.message); }
  };

  const pickImage = async (f: File) => {
    if (imgUrl.current) URL.revokeObjectURL(imgUrl.current);
    const url = URL.createObjectURL(f);
    imgUrl.current = url;
    try {
      const raw = await readBytes(f);
      if (f.type === 'image/png') setImage({ name: f.name, png: raw, url });
      else if (f.type === 'image/jpeg') setImage({ name: f.name, jpg: raw, url });
      else {
        // convert other formats (webp, gif, svg…) to PNG
        const img = await loadImage(url);
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 600; c.height = img.naturalHeight || 600;
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        setImage({ name: f.name, png: await canvasToBytes(c, 'image/png'), url });
      }
    } catch (e: any) { toast.error(e.message || 'Could not read that image'); }
  };

  let rangeError = '';
  let pageList: number[] = [];
  if (file) { try { pageList = parsePageSet(range, file.count); } catch (e: any) { rangeError = e.message; } }
  const ready = !!file && !rangeError && pageList.length > 0 && (o.mode === 'text' ? !!o.text.trim() : !!image);

  // live preview of the first affected page
  useEffect(() => {
    if (!file || !ready) { setPreview(''); return; }
    let dead = false;
    const t = setTimeout(async () => {
      setPreviewBusy(true);
      try {
        const d = await PDFDocument.create();
        const [p] = await d.copyPages(file.lib, [pageList[0] - 1]);
        d.addPage(p);
        await applyWatermark(d, [0], o, image);
        const js = await openPdfjs(await d.save());
        const url = await renderThumb(js, 1, 520, 0.85);
        js.destroy();
        if (!dead) setPreview(url);
      } catch { if (!dead) setPreview(''); } finally { if (!dead) setPreviewBusy(false); }
    }, 350);
    return () => { dead = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, o, image, range, ready]);

  const run = async () => {
    if (!file || !ready) return;
    setBusy(true);
    try {
      const doc = await openPdfLib(file.bytes);
      await applyWatermark(doc, pageList.map((n) => n - 1), o, image);
      const bytes = await doc.save();
      downloadBlob(pdfBlob(bytes), `${baseName(file.name)}-watermarked.pdf`);
      toast.success(`Watermarked ${pageList.length} page${pageList.length > 1 ? 's' : ''} · ${formatBytes(bytes.length)}`);
    } catch (e: any) { toast.error(e.message || 'Could not add the watermark'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Stamp} color={ACCENT} title="PDF Watermark" sub="Stamp text or a logo on your PDF pages — choose opacity, angle, size and position." />

      {!file ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF" />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {file.count} pages</span>
          <button onClick={() => { setFile(null); setPreview(''); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
        </div>
      )}

      {file && (
        <div className="grid md:grid-cols-[1fr_minmax(0,260px)] gap-5">
          <div className="space-y-4">
            <Chips value={o.mode} onChange={(v) => set('mode', v)} color={ACCENT} options={[{ v: 'text', label: 'Text' }, { v: 'image', label: 'Image / logo' }]} />
            {o.mode === 'text' ? (
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <label className="text-xs text-muted-foreground space-y-1 block">
                  <span>Watermark text</span>
                  <input className={inputCls} dir="auto" value={o.text} onChange={(e) => set('text', e.target.value)} />
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">
                  <span>Colour</span>
                  <input type="color" className="block w-12 h-[38px] rounded-lg bg-transparent" value={o.color} onChange={(e) => set('color', e.target.value)} />
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block col-span-2">
                  <span>Text size: {o.fontSize} pt</span>
                  <input type="range" min={10} max={160} value={o.fontSize} onChange={(e) => set('fontSize', +e.target.value)} className="w-full accent-sky-500" />
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2 cursor-pointer focus-within:ring-2 focus-within:ring-primary/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {image ? <img src={image.url} alt="" className="h-10 w-10 object-contain bg-muted rounded" /> : null}
                  <span className="text-sm text-foreground/80 flex-1 truncate">{image ? image.name : 'Choose an image (PNG with transparency works best)'}</span>
                  <span className="text-xs px-2 py-1 rounded bg-muted text-foreground/80">{image ? 'Change' : 'Choose'}</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) pickImage(f); e.target.value = ''; }} />
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">
                  <span>Image width: {o.imgPct}% of page</span>
                  <input type="range" min={5} max={100} value={o.imgPct} onChange={(e) => set('imgPct', +e.target.value)} className="w-full accent-sky-500" />
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-muted-foreground space-y-1 block">
                <span>Opacity: {o.opacity}%</span>
                <input type="range" min={5} max={100} value={o.opacity} onChange={(e) => set('opacity', +e.target.value)} className="w-full accent-sky-500" />
              </label>
              <label className="text-xs text-muted-foreground space-y-1 block">
                <span>Rotation: {o.rotation}°</span>
                <input type="range" min={-90} max={90} step={5} value={o.rotation} onChange={(e) => set('rotation', +e.target.value)} className="w-full accent-sky-500" />
              </label>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Position</p>
              <Chips value={o.pos} onChange={(v) => set('pos', v)} color={ACCENT} options={[
                { v: 'center', label: 'Center' }, { v: 'tiled', label: 'Tiled' }, { v: 'tl', label: 'Top left' },
                { v: 'tr', label: 'Top right' }, { v: 'bl', label: 'Bottom left' }, { v: 'br', label: 'Bottom right' },
              ]} />
            </div>

            <label className="text-xs text-muted-foreground space-y-1 block">
              <span>Pages (empty = all {file.count})</span>
              <input className={inputCls} placeholder="e.g. 1-3, 5, 8-" value={range} onChange={(e) => setRange(e.target.value)} aria-invalid={!!rangeError} />
              {rangeError && <span className="text-red-600 block">{rangeError}</span>}
            </label>

            <ActionButton onClick={run} busy={busy} busyText="Adding watermark…" disabled={!ready} color={ACCENT}>
              <Download className="h-4 w-4" />Download watermarked PDF
            </ActionButton>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Preview {pageList.length ? `(page ${pageList[0]})` : ''}</p>
            <div className="relative rounded-lg border border-border bg-muted/50 min-h-[200px] flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview ? <img src={preview} alt="Watermark preview" className="w-full" /> : <span className="text-xs text-muted-foreground/80 p-4 text-center">{ready ? 'Rendering…' : 'Set up the watermark to see a preview'}</span>}
              {previewBusy && <Loader2 className="absolute top-2 right-2 h-4 w-4 text-muted-foreground animate-spin" />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
