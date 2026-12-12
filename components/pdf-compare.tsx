'use client';

import { useEffect, useState } from 'react';
import { diffWords } from 'diff';
import { GitCompareArrows, X, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips } from './tool-ui';
import { isPdfFile, loadPdfFile, getTextBoxes, groupIntoLines, linesToText, renderPage, type LoadedPdf } from '@/lib/pdf-client';

const ACCENT = '#f97316';
const VIS_W = 1000; // compare width in pixels

interface PageDiff { page: number; parts: { value: string; added?: boolean; removed?: boolean }[]; added: number; removed: number; missing?: 'a' | 'b' }

async function pageTexts(p: LoadedPdf): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= p.doc.numPages; i++) {
    const page = await p.doc.getPage(i);
    out.push(linesToText(groupIntoLines(await getTextBoxes(page))));
  }
  return out;
}

const words = (s: string) => (s.match(/\S+/g) || []).length;

function Slot({ label, file, onFile, onClear }: { label: string; file: LoadedPdf | null; onFile: (f: File) => void; onClear: () => void }) {
  return file ? (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2 min-w-0">
      <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-muted text-foreground/80">{label}</span>
      <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {file.pages.length}p</span>
      <button onClick={onClear} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${label}`}><X className="h-4 w-4" /></button>
    </div>
  ) : (
    <DropZone accept=".pdf,application/pdf" onFiles={(f) => onFile(f[0])} color={ACCENT} label={label === 'A' ? 'Original PDF (A)' : 'Changed PDF (B)'} />
  );
}

export function PdfCompare() {
  const [a, setA] = useState<LoadedPdf | null>(null);
  const [b, setB] = useState<LoadedPdf | null>(null);
  const [mode, setMode] = useState<'text' | 'visual'>('text');
  const [diffs, setDiffs] = useState<PageDiff[] | null>(null);
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [textBusy, setTextBusy] = useState(false);
  const [pageNo, setPageNo] = useState(1);
  const [view, setView] = useState<'overlay' | 'side'>('overlay');
  const [vis, setVis] = useState<{ pct: number; overlay: string; imgA: string; imgB: string; sizeNote: string } | null>(null);
  const [visBusy, setVisBusy] = useState(false);

  useEffect(() => () => { a?.doc.destroy(); }, [a]);
  useEffect(() => () => { b?.doc.destroy(); }, [b]);

  const load = async (f: File, set: (p: LoadedPdf) => void) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try { set(await loadPdfFile(f)); setDiffs(null); setVis(null); } catch (e: any) { toast.error(e.message); }
  };

  const maxPages = Math.max(a?.pages.length || 0, b?.pages.length || 0);

  // text diff
  useEffect(() => {
    if (!a || !b || mode !== 'text') return;
    let dead = false;
    setTextBusy(true);
    (async () => {
      const [ta, tb] = await Promise.all([pageTexts(a), pageTexts(b)]);
      const out: PageDiff[] = [];
      for (let i = 0; i < Math.max(ta.length, tb.length); i++) {
        const x = ta[i], y = tb[i];
        if (x === undefined) { out.push({ page: i + 1, parts: [{ value: y, added: true }], added: words(y), removed: 0, missing: 'a' }); continue; }
        if (y === undefined) { out.push({ page: i + 1, parts: [{ value: x, removed: true }], added: 0, removed: words(x), missing: 'b' }); continue; }
        const parts = diffWords(x, y);
        let added = 0, removed = 0;
        parts.forEach((p) => { if (p.added) added += words(p.value); if (p.removed) removed += words(p.value); });
        out.push({ page: i + 1, parts, added, removed });
      }
      if (!dead) setDiffs(out);
    })().catch((e) => toast.error(e.message || 'Could not read the text')).finally(() => { if (!dead) setTextBusy(false); });
    return () => { dead = true; };
  }, [a, b, mode]);

  // visual diff
  useEffect(() => {
    if (!a || !b || mode !== 'visual') return;
    let dead = false;
    setVisBusy(true);
    (async () => {
      const n = pageNo;
      if (n > a.pages.length || n > b.pages.length) {
        if (!dead) setVis(null);
        return;
      }
      const pa = await a.doc.getPage(n), pb = await b.doc.getPage(n);
      const ia = a.pages[n - 1], ib = b.pages[n - 1];
      const s = VIS_W / ia.w;
      const ca = await renderPage(pa, s);
      const cbRaw = await renderPage(pb, VIS_W / ib.w);
      const W = ca.width, H = ca.height;
      // draw B into A's pixel size so they line up
      const cb = document.createElement('canvas');
      cb.width = W; cb.height = H;
      const cbx = cb.getContext('2d')!;
      cbx.fillStyle = '#fff'; cbx.fillRect(0, 0, W, H);
      cbx.drawImage(cbRaw, 0, 0, W, Math.round(cbRaw.height * (W / cbRaw.width)));
      const da = ca.getContext('2d')!.getImageData(0, 0, W, H).data;
      const db = cbx.getImageData(0, 0, W, H).data;
      const ov = document.createElement('canvas');
      ov.width = W; ov.height = H;
      const ox = ov.getContext('2d')!;
      const od = ox.createImageData(W, H);
      const o = od.data;
      let diff = 0;
      for (let i = 0; i < da.length; i += 4) {
        const dd = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        if (dd > 48) {
          diff++;
          const inA = da[i] + da[i + 1] + da[i + 2] < db[i] + db[i + 1] + db[i + 2];
          // darker in A → removed (red); darker in B → added (green)
          o[i] = inA ? 239 : 22; o[i + 1] = inA ? 68 : 163; o[i + 2] = inA ? 68 : 74; o[i + 3] = 255;
        } else {
          const g = 255 - (255 - (da[i] * 0.3 + da[i + 1] * 0.59 + da[i + 2] * 0.11)) * 0.25; // faded A
          o[i] = o[i + 1] = o[i + 2] = g; o[i + 3] = 255;
        }
      }
      ox.putImageData(od, 0, 0);
      const sizeNote = Math.abs(ia.w - ib.w) > 1 || Math.abs(ia.h - ib.h) > 1 ? `Page sizes differ (A ${Math.round(ia.w)}×${Math.round(ia.h)} pt, B ${Math.round(ib.w)}×${Math.round(ib.h)} pt) — B was scaled to A’s width.` : '';
      const res = { pct: (diff / (W * H)) * 100, overlay: ov.toDataURL('image/png'), imgA: ca.toDataURL('image/jpeg', 0.85), imgB: cb.toDataURL('image/jpeg', 0.85), sizeNote };
      [ca, cbRaw, cb, ov].forEach((c) => { c.width = c.height = 0; });
      if (!dead) setVis(res);
    })().catch((e) => toast.error(e.message || 'Could not render the pages')).finally(() => { if (!dead) setVisBusy(false); });
    return () => { dead = true; };
  }, [a, b, mode, pageNo]);

  const shown = diffs ? diffs.filter((d) => !onlyChanged || d.added || d.removed) : [];
  const changedCount = diffs ? diffs.filter((d) => d.added || d.removed).length : 0;
  const navBtn = 'p-2 rounded-lg border border-border text-foreground/80 hover:bg-muted/50 disabled:opacity-30';

  return (
    <div className="space-y-5">
      <ToolHeader icon={GitCompareArrows} color={ACCENT} title="Compare PDFs" sub="Find what changed between two versions of a PDF — text changes word by word, or a visual difference overlay." />

      <div className="grid sm:grid-cols-2 gap-3">
        <Slot label="A" file={a} onFile={(f) => load(f, setA)} onClear={() => { setA(null); setDiffs(null); setVis(null); }} />
        <Slot label="B" file={b} onFile={(f) => load(f, setB)} onClear={() => { setB(null); setDiffs(null); setVis(null); }} />
      </div>

      {a && b && (
        <>
          <Chips value={mode} onChange={setMode} color={ACCENT} options={[{ v: 'text', label: 'Text changes' }, { v: 'visual', label: 'Visual difference' }]} />

          {mode === 'text' && (
            <div className="space-y-3">
              {textBusy && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Reading text…</p>}
              {diffs && !textBusy && (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-foreground/80">{changedCount === 0 ? 'No text differences found.' : `${changedCount} of ${diffs.length} page${diffs.length > 1 ? 's' : ''} changed`}</span>
                    <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" className="accent-orange-500" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />Only changed pages
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground"><span className="bg-red-500/25 text-red-200 line-through px-1 rounded">removed</span> <span className="bg-green-500/25 text-green-200 px-1 rounded">added</span> · Scanned pages have no text — use Visual difference for them.</p>
                  {shown.map((d) => (
                    <article key={d.page} className="rounded-lg border border-border bg-muted/50">
                      <header className="flex items-center justify-between px-3 py-2 border-b border-border text-xs">
                        <span className="text-foreground/80 font-medium">Page {d.page}</span>
                        <span className="text-muted-foreground">
                          {d.missing === 'a' ? 'only in B' : d.missing === 'b' ? 'only in A' : d.added || d.removed ? `+${d.added} / −${d.removed} words` : 'identical'}
                        </span>
                      </header>
                      <p dir="auto" className="px-3 py-2 text-sm text-foreground/80 whitespace-pre-wrap leading-relaxed max-h-96 overflow-auto">
                        {d.parts.map((p, i) => (
                          <span key={i} className={p.added ? 'bg-green-500/25 text-green-100 rounded' : p.removed ? 'bg-red-500/25 text-red-200 line-through rounded' : ''}>{p.value}</span>
                        ))}
                      </p>
                    </article>
                  ))}
                </>
              )}
            </div>
          )}

          {mode === 'visual' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button className={navBtn} disabled={pageNo <= 1} onClick={() => setPageNo((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
                <span className="text-sm text-foreground/80">Page {pageNo} of {maxPages}</span>
                <button className={navBtn} disabled={pageNo >= maxPages} onClick={() => setPageNo((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
                {visBusy && <Loader2 className="h-4 w-4 text-muted-foreground animate-spin" />}
                <div className="ml-auto"><Chips value={view} onChange={setView} color={ACCENT} options={[{ v: 'overlay', label: 'Overlay' }, { v: 'side', label: 'Side by side' }]} /></div>
              </div>
              {(pageNo > a.pages.length || pageNo > b.pages.length) ? (
                <p className="text-sm text-muted-foreground">Page {pageNo} exists only in {pageNo > a.pages.length ? 'B' : 'A'}.</p>
              ) : vis && (
                <>
                  <p className="text-sm">
                    <span className="font-semibold" style={{ color: vis.pct > 0.01 ? ACCENT : '#22c55e' }}>{vis.pct < 0.005 ? 'No visible difference' : `${vis.pct.toFixed(2)}% of the page differs`}</span>
                    {vis.pct >= 0.005 && <span className="text-xs text-muted-foreground"> · red = only in A, green = only in B</span>}
                  </p>
                  {vis.sizeNote && <p className="text-xs text-amber-700">{vis.sizeNote}</p>}
                  {view === 'overlay' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={vis.overlay} alt={`Difference overlay for page ${pageNo}`} className="w-full max-w-3xl mx-auto rounded border border-border" />
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {[['A', vis.imgA], ['B', vis.imgB]].map(([l, src]) => (
                        <figure key={l} className="space-y-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt={`Page ${pageNo} of ${l}`} className="w-full rounded border border-border" />
                          <figcaption className="text-xs text-muted-foreground text-center">{l}</figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
