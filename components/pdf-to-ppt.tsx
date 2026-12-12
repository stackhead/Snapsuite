'use client';

import { useEffect, useState } from 'react';
import { Presentation, X, Download, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes } from './tool-ui';
import { isPdfFile, loadPdfFile, renderPage, renderThumb, getTextBoxes, groupIntoLines, linesToText, baseName, type LoadedPdf } from '@/lib/pdf-client';

const ACCENT = '#ea580c';

export function PdfToPpt() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [quality, setQuality] = useState<'standard' | 'high'>('standard');
  const [notes, setNotes] = useState(true);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      setPdf(p); setThumbs([]); setResult('');
      const t: string[] = [];
      for (let i = 1; i <= Math.min(p.doc.numPages, 12); i++) { t.push(await renderThumb(p.doc, i, 200)); setThumbs(t.slice()); }
    } catch (e: any) { toast.error(e.message); }
  };

  const convert = async () => {
    if (!pdf) return;
    setBusy('Starting…'); setResult('');
    try {
      const mod: any = await import('pptxgenjs');
      const PptxGenJS = mod.default || mod;
      const pptx = new PptxGenJS();
      // slide size follows the first page's shape (landscape 13.33 in wide, portrait 7.5 in wide; PowerPoint allows 1–56 in)
      const first = pdf.pages[0];
      const r = first.h / first.w;
      let W = r <= 1 ? 13.333 : 7.5;
      let H = W * r;
      if (H > 56) { H = 56; W = H / r; }
      if (H < 1) { H = 1; W = Math.min(56, H / r); }
      pptx.defineLayout({ name: 'PDF', width: W, height: H });
      pptx.layout = 'PDF';
      pptx.title = baseName(pdf.name);

      const dpi = quality === 'high' ? 220 : 150;
      for (let i = 0; i < pdf.pages.length; i++) {
        setBusy(`Slide ${i + 1} of ${pdf.pages.length}…`);
        const page = await pdf.doc.getPage(i + 1);
        const { w, h } = pdf.pages[i];
        const scale = Math.min(dpi / 72, 3000 / Math.max(w, h));
        const c = await renderPage(page, scale);
        const data = c.toDataURL('image/jpeg', quality === 'high' ? 0.9 : 0.82);
        c.width = c.height = 0;
        const slide = pptx.addSlide();
        slide.background = { color: 'FFFFFF' };
        // fit the page inside the slide (pages with a different shape get white bars)
        const k = Math.min(W / w, H / h);
        const iw = w * k, ih = h * k;
        slide.addImage({ data, x: (W - iw) / 2, y: (H - ih) / 2, w: iw, h: ih });
        if (notes) {
          const text = linesToText(groupIntoLines(await getTextBoxes(page)));
          if (text.trim()) slide.addNotes(text.slice(0, 20000));
        }
      }
      setBusy('Packing .pptx…');
      const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
      downloadBlob(blob, `${baseName(pdf.name)}.pptx`);
      setResult(`${pdf.pages.length} slides · ${formatBytes(blob.size)}`);
      toast.success('PowerPoint downloaded');
    } catch (e: any) { toast.error(e.message || 'Could not create the presentation'); } finally { setBusy(''); }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Presentation} color={ACCENT} title="PDF → PowerPoint" sub="Turn each PDF page into a slide (.pptx) — great for presenting a PDF in PowerPoint, Keynote or Google Slides." />
      <p className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
        <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        Each slide shows the page as a picture, so it looks exactly like the PDF; the text isn’t editable on the slide. You can put the page’s text in the speaker notes.
      </p>

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF" />
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
            <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
            <button onClick={() => { setPdf(null); setThumbs([]); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
          </div>
          {thumbs.length > 0 && (
            <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2" aria-label="Slides preview">
              {thumbs.map((t, i) => (
                <li key={i} className="rounded border border-border bg-muted/50 p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t} alt={`Page ${i + 1}`} className="w-full" />
                  <p className="text-[10px] text-muted-foreground text-center mt-0.5">{i + 1}</p>
                </li>
              ))}
              {pdf.pages.length > thumbs.length && thumbs.length >= 12 && <li className="flex items-center justify-center text-xs text-muted-foreground">+{pdf.pages.length - thumbs.length} more</li>}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Image quality</span>
              <Chips value={quality} onChange={setQuality} color={ACCENT} options={[{ v: 'standard', label: 'Standard' }, { v: 'high', label: 'High' }]} />
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground/80"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={notes} onChange={(e) => setNotes(e.target.checked)} />Add page text as speaker notes</label>
          </div>
          <ActionButton onClick={convert} busy={!!busy} busyText={busy} color={ACCENT}><Download className="h-4 w-4" />Download .pptx</ActionButton>
          {result && <p className="text-sm text-muted-foreground text-center">Done: {result}</p>}
        </>
      )}
    </div>
  );
}
