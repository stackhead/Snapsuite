'use client';

import { useEffect, useState } from 'react';
import { FileSignature, Download, Upload, X } from 'lucide-react';
import { PDFDocument, StandardFonts, rgb, PDFFont } from 'pdf-lib';
import { toast } from 'sonner';
import { ToolHeader, ActionButton, inputCls, downloadBlob } from './tool-ui';

const ACCENT = 'rgb(91,79,217)';
const LS_KEY = 'snapsuite.letterhead';

const SAMPLE = `# Content Creator Agreement

This agreement is made on **12 December 2026**.

## 1. Work
- The creator makes **20 videos per month**.
- Videos are sent as original files.

## 2. Payment
- Rs 25,000 per month.

Signature: ______________________`;

const hexToRgb = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

type Run = { text: string; bold: boolean };

// "**bold** text" → runs
function parseInline(s: string): Run[] {
  const parts = s.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((p) => (p.startsWith('**') && p.endsWith('**') ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
}

export function LetterheadPdf() {
  const [lh, setLh] = useState<{ name: string; data: string } | null>(null);
  const [text, setText] = useState(SAMPLE);
  const [top, setTop] = useState('150');
  const [bottom, setBottom] = useState('85');
  const [side, setSide] = useState('60');
  const [size, setSize] = useState('10.5');
  const [color, setColor] = useState('#5B4FD9');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    try { const v = localStorage.getItem(LS_KEY); if (v) setLh(JSON.parse(v)); } catch {}
  }, []);

  const loadLetterhead = async (f: File) => {
    const buf = new Uint8Array(await f.arrayBuffer());
    let bin = ''; buf.forEach((b) => (bin += String.fromCharCode(b)));
    const v = { name: f.name, data: btoa(bin) };
    setLh(v);
    try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch { toast.info('Letterhead too big to remember — it works for this session'); }
  };

  const build = async () => {
    setBusy(true);
    try {
      const doc = await PDFDocument.create();
      const fonts = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
      let bg: any = null, W = 595.28, H = 841.89;
      if (lh) {
        const src = await PDFDocument.load(Uint8Array.from(atob(lh.data), (c) => c.charCodeAt(0)));
        [bg] = await doc.embedPdf(src, [0]);
        W = bg.width; H = bg.height;
      }
      const T = +top || 150, B = +bottom || 85, S = +side || 60, fs = +size || 10.5;
      const ink = rgb(0.06, 0.09, 0.16), accent = hexToRgb(color);
      const maxW = W - 2 * S;
      let page = doc.addPage([W, H]);
      if (bg) page.drawPage(bg, { x: 0, y: 0, width: W, height: H });
      let y = H - T;

      const okChar = new Map<string, boolean>();
      const clean = (s: string, f: PDFFont) => Array.from(s).map((ch) => {
        if (!okChar.has(ch)) { try { f.encodeText(ch); okChar.set(ch, true); } catch { okChar.set(ch, false); } }
        return okChar.get(ch) ? ch : '?';
      }).join('');

      const newPageIfNeeded = (need: number) => {
        if (y - need < B) {
          page = doc.addPage([W, H]);
          if (bg) page.drawPage(bg, { x: 0, y: 0, width: W, height: H });
          y = H - T;
        }
      };

      const drawRuns = (runs: Run[], opt: { size: number; color: any; indent?: number; center?: boolean; lineGap?: number }) => {
        const words: Run[] = [];
        runs.forEach((r) => r.text.split(/(\s+)/).forEach((w) => { if (w) words.push({ text: w, bold: r.bold }); }));
        const lh2 = opt.size * (opt.lineGap || 1.42);
        const x0 = S + (opt.indent || 0);
        const width = maxW - (opt.indent || 0);
        let line: Run[] = [], lw = 0;
        const flush = () => {
          while (line.length && !line[line.length - 1].text.trim()) line.pop();
          newPageIfNeeded(lh2);
          let x = opt.center ? S + (maxW - lw) / 2 : x0;
          for (const w of line) {
            const f = w.bold ? fonts.bold : fonts.reg, t = clean(w.text, f);
            page.drawText(t, { x, y: y - opt.size, size: opt.size, font: f, color: opt.color });
            x += f.widthOfTextAtSize(t, opt.size);
          }
          y -= lh2; line = []; lw = 0;
        };
        for (const w of words) {
          const f = w.bold ? fonts.bold : fonts.reg;
          const ww = f.widthOfTextAtSize(clean(w.text, f), opt.size);
          if (lw + ww > width && line.length && w.text.trim()) { lw = lw; flush(); }
          if (!line.length && !w.text.trim()) continue;
          line.push(w); lw += ww;
        }
        if (line.length) flush();
      };

      for (const raw of text.split('\n')) {
        const l = raw.trimEnd();
        if (!l.trim()) { y -= fs * 0.8; continue; }
        if (l.startsWith('# ')) { y -= 4; drawRuns([{ text: l.slice(2), bold: true }], { size: fs * 1.75, color: ink, center: true }); y -= 6; continue; }
        if (l.startsWith('## ')) { y -= 6; drawRuns([{ text: l.slice(3), bold: true }], { size: fs * 1.15, color: accent }); y -= 1; continue; }
        if (/^[-*] /.test(l)) {
          newPageIfNeeded(fs * 1.4);
          page.drawText('•', { x: S + 4, y: y - fs, size: fs, font: fonts.reg, color: ink });
          drawRuns(parseInline(l.slice(2)), { size: fs, color: ink, indent: 16 });
          continue;
        }
        drawRuns(parseInline(l), { size: fs, color: ink });
        y -= 2;
      }

      const bytes = await doc.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(blob));
      const title = (text.match(/^# (.+)$/m)?.[1] || 'document').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      downloadBlob(blob, `${title}.pdf`);
      toast.success(`${doc.getPageCount()} page PDF ready`);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Could not build PDF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileSignature} color={ACCENT} title="Letterhead PDF" sub="Type a letter or agreement and get it on your letterhead. Supports # Title, ## Heading, - bullets and **bold**." />

      <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
        <Upload className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm text-foreground/80 flex-1 truncate">{lh ? `Letterhead: ${lh.name}` : 'No letterhead (plain A4) — upload a 1-page PDF letterhead'}</span>
        <label className="text-xs px-3 py-1.5 rounded-md bg-muted text-foreground/80 cursor-pointer">
          {lh ? 'Change' : 'Upload'}
          <input type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && loadLetterhead(e.target.files[0])} />
        </label>
        {lh && <button onClick={() => { setLh(null); localStorage.removeItem(LS_KEY); }} className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button>}
      </div>

      <textarea className={`${inputCls} min-h-[260px] font-mono text-[13px] leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-muted-foreground">
        <label className="space-y-1">Top space<input className={inputCls} value={top} onChange={(e) => setTop(e.target.value)} /></label>
        <label className="space-y-1">Bottom space<input className={inputCls} value={bottom} onChange={(e) => setBottom(e.target.value)} /></label>
        <label className="space-y-1">Side margin<input className={inputCls} value={side} onChange={(e) => setSide(e.target.value)} /></label>
        <label className="space-y-1">Text size<input className={inputCls} value={size} onChange={(e) => setSize(e.target.value)} /></label>
        <label className="space-y-1">Heading color<input type="color" className="w-full h-[38px] rounded-lg bg-transparent" value={color} onChange={(e) => setColor(e.target.value)} /></label>
      </div>

      <ActionButton onClick={build} busy={busy} color={ACCENT}><Download className="h-4 w-4" />Make PDF</ActionButton>
      {preview && <iframe src={preview} className="w-full h-[520px] rounded-lg border border-border bg-white" title="PDF preview" />}
    </div>
  );
}
