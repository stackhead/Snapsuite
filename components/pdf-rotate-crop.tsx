'use client';

import { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
import { Crop, RotateCw, RotateCcw, Download, X, Check } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
}

const ACCENT = '#06b6d4';
const MM = 72 / 25.4;
const MIN_SIDE = 36; // pt — smallest page side we allow after cropping

interface PageInfo {
  w: number; // visible width in pt, as currently displayed (original /Rotate applied)
  h: number;
  thumb: string;
}

type Scope = 'all' | 'selected';
type Margins = { t: string; r: string; b: string; l: string };

const norm = (a: number) => ((Math.round(a / 90) * 90) % 360 + 360) % 360;

/** Visual margins (top, right, bottom, left in pt) → margins on the page's unrotated sides, for a page shown at `rot`°. */
function toPageSides(vis: [number, number, number, number], rot: number) {
  const k = norm(rot) / 90;
  // rotating clockwise by k quarter-turns moves unrotated side s to visual side (s + k) % 4
  const [t, r, b, l] = [0, 1, 2, 3].map((s) => vis[(s + k) % 4]);
  return { t, r, b, l };
}

export function PdfRotateCrop() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [delta, setDelta] = useState<number[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [scope, setScope] = useState<Scope>('all');
  const [m, setM] = useState<Margins>({ t: '0', r: '0', b: '0', l: '0' });
  const [loading, setLoading] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    setFile(f);
    setPages([]);
    setLoading('Reading PDF…');
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: b.slice() }).promise;
      const out: PageInfo[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        setLoading(`Loading page ${i} of ${pdf.numPages}…`);
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 220 / Math.max(vp.width, vp.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        out.push({ w: vp.width, h: vp.height, thumb: canvas.toDataURL('image/jpeg', 0.7) });
      }
      await pdf.destroy();
      setBytes(b);
      setPages(out);
      setDelta(out.map(() => 0));
      setSelected(out.map(() => false));
    } catch (e: any) {
      console.error(e);
      toast.error(e?.name === 'PasswordException' ? 'This PDF is password-protected' : 'Could not read this PDF');
      setFile(null);
    } finally {
      setLoading('');
    }
  };

  const selCount = selected.filter(Boolean).length;
  const inScope = (i: number) => scope === 'all' || selected[i];
  const marginsPt = [m.t, m.r, m.b, m.l].map((v) => Math.max(0, parseFloat(v) || 0) * MM) as [number, number, number, number];
  const hasCrop = marginsPt.some((v) => v > 0);

  const rotate = (i: number, by: number) => setDelta((d) => d.map((v, j) => (j === i ? norm(v + by) : v)));
  const rotateScope = (by: number) => {
    if (scope === 'selected' && !selCount) { toast.info('Select some pages first (tap a thumbnail)'); return; }
    setDelta((d) => d.map((v, j) => (inScope(j) ? norm(v + by) : v)));
  };
  const toggle = (i: number) => setSelected((s) => s.map((v, j) => (j === i ? !v : v)));
  const setAllSel = (v: boolean) => setSelected((s) => s.map(() => v));

  const tooSmall = (i: number) => {
    const p = pages[i];
    const swap = delta[i] % 180 !== 0;
    const vw = swap ? p.h : p.w, vh = swap ? p.w : p.h;
    return vw - marginsPt[1] - marginsPt[3] < MIN_SIDE || vh - marginsPt[0] - marginsPt[2] < MIN_SIDE;
  };

  const save = async () => {
    if (!bytes) return;
    if (hasCrop && scope === 'selected' && !selCount) { toast.error('Select the pages to crop, or choose "All pages"'); return; }
    const bad = pages.findIndex((_, i) => hasCrop && inScope(i) && tooSmall(i));
    if (bad >= 0) { toast.error(`The crop margins are larger than page ${bad + 1}`); return; }
    setBusy(true);
    try {
      const doc = await PDFDocument.load(bytes);
      doc.getPages().forEach((page, i) => {
        const rot = norm(page.getRotation().angle + (delta[i] || 0));
        if (delta[i]) page.setRotation(degrees(rot));
        if (hasCrop && inScope(i)) {
          const s = toPageSides(marginsPt, rot);
          const cb = page.getCropBox();
          page.setCropBox(cb.x + s.l, cb.y + s.b, cb.width - s.l - s.r, cb.height - s.t - s.b);
        }
      });
      const out = await doc.save();
      const base = (file?.name || 'document').replace(/\.pdf$/i, '');
      downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), `${base}-edited.pdf`);
      toast.success('PDF ready');
    } catch (e: any) {
      console.error(e);
      toast.error(/encrypt/i.test(e?.message || '') ? 'This PDF is encrypted and can’t be edited' : e?.message || 'Could not save PDF');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { setFile(null); setBytes(null); setPages([]); setDelta([]); setSelected([]); };
  const changed = delta.some(Boolean) || hasCrop;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Crop} color={ACCENT} title="Rotate & Crop PDF" sub="Turn pages the right way up and trim their margins. Runs in your browser — nothing is uploaded." />

      {!file ? (
        <DropZone accept="application/pdf,.pdf" onFiles={load} label="Choose a PDF" color={ACCENT} />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <Crop className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {formatBytes(file.size)}{pages.length ? ` · ${pages.length} page${pages.length === 1 ? '' : 's'}` : ''}</span>
          <button onClick={reset} aria-label="Remove PDF" className="text-muted-foreground hover:text-red-600"><X className="h-4 w-4" /></button>
        </div>
      )}

      {loading && <p className="text-sm text-muted-foreground">{loading}</p>}

      {pages.length > 0 && (
        <>
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground" id="prc-scope">Apply to</span>
              <div role="group" aria-labelledby="prc-scope">
                <Chips value={scope} onChange={setScope} color={ACCENT} options={[{ v: 'all', label: 'All pages' }, { v: 'selected', label: `Selected (${selCount})` }]} />
              </div>
              {scope === 'selected' && (
                <div className="flex gap-2 text-xs">
                  <button onClick={() => setAllSel(true)} className="text-muted-foreground underline hover:text-foreground">Select all</button>
                  <button onClick={() => setAllSel(false)} className="text-muted-foreground underline hover:text-foreground">None</button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground w-full sm:w-auto">Rotate clockwise</span>
              {[90, 180, 270].map((d) => (
                <button key={d} onClick={() => rotateScope(d)} className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-foreground/80 hover:bg-muted">
                  <RotateCw className="h-3.5 w-3.5" />{d}°
                </button>
              ))}
              <button onClick={() => setDelta((x) => x.map(() => 0))} className="ml-auto text-xs text-muted-foreground underline hover:text-foreground">Reset rotation</button>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs text-muted-foreground">Crop margins (mm, as the page is shown)</legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted-foreground">
                {([['t', 'Top'], ['r', 'Right'], ['b', 'Bottom'], ['l', 'Left']] as const).map(([k, label]) => (
                  <label key={k} className="space-y-1">
                    {label}
                    <input type="number" min={0} step={1} inputMode="decimal" className={inputCls} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} />
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">Cropping hides the margins (sets the page’s CropBox); the content outside is not deleted.</p>
            </fieldset>
          </div>

          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {pages.map((p, i) => {
              const d = delta[i] || 0;
              const swap = d % 180 !== 0;
              const vw = swap ? p.h : p.w, vh = swap ? p.w : p.h;
              const imgStyle = swap
                ? { width: `${(vh / vw) * 100}%`, height: `${(vw / vh) * 100}%` }
                : { width: '100%', height: '100%' };
              const showCrop = hasCrop && inScope(i);
              const sel = selected[i];
              return (
                <li key={i} className="flex flex-col overflow-hidden rounded-lg border bg-card" style={{ borderColor: sel ? ACCENT : 'hsl(var(--border))' }}>
                  <button
                    type="button"
                    onClick={() => toggle(i)}
                    aria-pressed={!!sel}
                    aria-label={`Page ${i + 1}${sel ? ', selected' : ''}. Tap to ${sel ? 'deselect' : 'select'}`}
                    className="relative flex aspect-square items-center justify-center bg-muted/50 p-2"
                  >
                    <span className="relative block overflow-hidden bg-white shadow" style={{ aspectRatio: `${vw} / ${vh}`, width: vw >= vh ? '100%' : `${(vw / vh) * 100}%` }}>
                      <img
                        src={p.thumb}
                        alt=""
                        className="absolute left-1/2 top-1/2 max-w-none transition-transform"
                        style={{ ...imgStyle, transform: `translate(-50%, -50%) rotate(${d}deg)` }}
                      />
                      {showCrop && (
                        <span
                          className="absolute border border-dashed"
                          style={{
                            borderColor: ACCENT,
                            top: `${Math.min(100, (marginsPt[0] / vh) * 100)}%`,
                            right: `${Math.min(100, (marginsPt[1] / vw) * 100)}%`,
                            bottom: `${Math.min(100, (marginsPt[2] / vh) * 100)}%`,
                            left: `${Math.min(100, (marginsPt[3] / vw) * 100)}%`,
                            boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
                          }}
                        />
                      )}
                    </span>
                    {sel && (
                      <span className="absolute right-1.5 top-1.5 rounded-full p-0.5 text-white" style={{ backgroundColor: ACCENT }}>
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-1 border-t border-border px-2 py-1.5">
                    <span className="flex-1 text-[11px] text-muted-foreground">
                      {i + 1}{d ? ` · ${d}°` : ''}{showCrop && tooSmall(i) ? ' · too small' : ''}
                    </span>
                    <button onClick={() => rotate(i, -90)} aria-label={`Rotate page ${i + 1} left`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" /></button>
                    <button onClick={() => rotate(i, 90)} aria-label={`Rotate page ${i + 1} right`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><RotateCw className="h-3.5 w-3.5" /></button>
                  </div>
                </li>
              );
            })}
          </ul>

          <ActionButton onClick={save} busy={busy} busyText="Saving…" disabled={!changed} color={ACCENT}>
            <Download className="h-4 w-4" />{changed ? 'Download PDF' : 'Rotate or crop something first'}
          </ActionButton>
        </>
      )}
    </div>
  );
}
