'use client';

import { useCallback, useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  FilePlus2, Download, Trash2, ChevronLeft, ChevronRight, RotateCw, Undo2, Scissors, FileOutput, Loader2, CheckSquare, Square,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';
import {
  isPdfFile, readBytes, openPdfjs, openPdfLib, renderThumb, pdfBlob, baseName, parseRangeGroups, chunkPages, makeZip, downloadMany,
} from '@/lib/pdf-client';

const ACCENT = '#ef4444';

interface Src { id: string; name: string; bytes: Uint8Array; lib: PDFDocument }
interface Pg { id: string; src: string; idx: number; baseRot: number; rot: number; name: string }

let uid = 0;
const nextId = (p: string) => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;

export function PdfOrganizer() {
  const srcs = useRef<Record<string, Src>>({});
  const [pages, setPages] = useState<Pg[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const history = useRef<Pg[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [loading, setLoading] = useState('');
  const [busy, setBusy] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [splitMode, setSplitMode] = useState<'every' | 'ranges'>('every');
  const [everyN, setEveryN] = useState('1');
  const [ranges, setRanges] = useState('');
  const [splitOut, setSplitOut] = useState<'files' | 'zip'>('zip');

  const pagesRef = useRef<Pg[]>([]);
  pagesRef.current = pages;

  /** Apply a change and remember the previous arrangement for Undo. */
  const commit = useCallback((fn: (prev: Pg[]) => Pg[]) => {
    const prev = pagesRef.current;
    const next = fn(prev);
    if (next === prev) return;
    history.current.push(prev);
    if (history.current.length > 40) history.current.shift();
    pagesRef.current = next;
    setPages(next);
    setCanUndo(true);
  }, []);

  const undo = () => {
    const prev = history.current.pop();
    if (prev) { pagesRef.current = prev; setPages(prev); }
    setCanUndo(history.current.length > 0);
  };

  const addFiles = async (files: File[]) => {
    const pdfs = files.filter(isPdfFile);
    if (!pdfs.length) { toast.error('Please choose PDF files'); return; }
    const added: Pg[] = [];
    for (const f of pdfs) {
      try {
        setLoading(`Opening ${f.name}…`);
        const bytes = await readBytes(f);
        const lib = await openPdfLib(bytes);
        const js = await openPdfjs(bytes);
        const id = nextId('s');
        srcs.current[id] = { id, name: f.name, bytes, lib };
        const newPages: Pg[] = lib.getPages().map((p, i) => ({
          id: nextId('p'), src: id, idx: i, baseRot: ((p.getRotation().angle % 360) + 360) % 360, rot: 0, name: f.name,
        }));
        added.push(...newPages);
        // thumbnails load in the background
        (async () => {
          for (let i = 0; i < js.numPages; i++) {
            try {
              const url = await renderThumb(js, i + 1, 180, 0.7);
              setThumbs((t) => ({ ...t, [`${id}:${i}`]: url }));
            } catch { /* keep placeholder */ }
          }
          js.destroy();
        })();
      } catch (e: any) {
        toast.error(`${f.name}: ${e.message}`);
      }
    }
    setLoading('');
    if (added.length) commit((prev) => [...prev, ...added]);
  };

  const move = (from: number, to: number) => commit((prev) => {
    if (to < 0 || to >= prev.length || from === to) return prev;
    const next = prev.slice();
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    return next;
  });

  const rotate = (ids: string[]) => commit((prev) => prev.map((p) => (ids.indexOf(p.id) >= 0 ? { ...p, rot: (p.rot + 90) % 360 } : p)));
  const remove = (ids: string[]) => {
    commit((prev) => prev.filter((p) => ids.indexOf(p.id) < 0));
    setSelected((s) => { const n = { ...s }; ids.forEach((i) => delete n[i]); return n; });
  };

  const selIds = pages.filter((p) => selected[p.id]).map((p) => p.id);
  const allSelected = pages.length > 0 && selIds.length === pages.length;

  const onDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const from = pages.findIndex((p) => p.id === dragId);
    const to = pages.findIndex((p) => p.id === targetId);
    if (from >= 0 && to >= 0) move(from, to);
    setDragId(null); setOverId(null);
  };

  const build = async (list: Pg[]): Promise<Uint8Array> => {
    const out = await PDFDocument.create();
    // copy each source's pages in one go so shared fonts/images are copied once
    const bySrc: Record<string, number[]> = {};
    list.forEach((p) => { (bySrc[p.src] = bySrc[p.src] || []).push(p.idx); });
    const copied: Record<string, any> = {};
    for (const sid of Object.keys(bySrc)) {
      const idxs = bySrc[sid];
      const cp = await out.copyPages(srcs.current[sid].lib, idxs);
      idxs.forEach((ix, k) => { copied[`${sid}:${ix}`] = cp[k]; });
    }
    for (const p of list) {
      const page = copied[`${p.src}:${p.idx}`];
      page.setRotation(degrees((p.baseRot + p.rot) % 360));
      out.addPage(page);
    }
    return out.save();
  };

  const outName = () => {
    const names = Object.keys(srcs.current).map((k) => srcs.current[k].name);
    return names.length === 1 ? baseName(names[0]) : 'merged';
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try { await fn(); } catch (e: any) { toast.error(e.message || 'Something went wrong'); } finally { setBusy(''); }
  };

  const downloadAll = () => run('all', async () => {
    const bytes = await build(pages);
    downloadBlob(pdfBlob(bytes), `${outName()}-organized.pdf`);
    toast.success(`${pages.length} pages · ${formatBytes(bytes.length)}`);
  });

  const extract = () => run('extract', async () => {
    const list = pages.filter((p) => selected[p.id]);
    if (!list.length) { toast.error('Select some pages first'); return; }
    const bytes = await build(list);
    downloadBlob(pdfBlob(bytes), `${outName()}-extract.pdf`);
    toast.success(`Extracted ${list.length} page${list.length > 1 ? 's' : ''}`);
  });

  const split = () => run('split', async () => {
    let groups: number[][] | null;
    if (splitMode === 'every') {
      const n = parseInt(everyN, 10);
      if (!(n >= 1)) { toast.error('Enter how many pages per file'); return; }
      groups = chunkPages(pages.length, n);
    } else {
      try { groups = parseRangeGroups(ranges, pages.length); } catch (e: any) { toast.error(e.message); return; }
      if (!groups) { toast.error('Type the ranges, e.g. 1-3, 5, 8-10'); return; }
    }
    const files: { name: string; data: Uint8Array }[] = [];
    for (const g of groups) {
      const data = await build(g.map((n) => pages[n - 1]));
      const label = g.length === 1 ? `p${g[0]}` : `p${g[0]}-${g[g.length - 1]}`;
      files.push({ name: `${outName()}-${label}.pdf`, data });
    }
    if (splitOut === 'zip') downloadBlob(makeZip(files), `${outName()}-split.zip`);
    else downloadMany(files.map((f) => ({ blob: pdfBlob(f.data), name: f.name })));
    toast.success(`Split into ${files.length} file${files.length > 1 ? 's' : ''}`);
  });

  const clearAll = () => { commit(() => []); setSelected({}); };

  const btn = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground/80 border border-border hover:text-foreground hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors';
  const iconBtn = 'p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

  return (
    <div className="space-y-5">
      <ToolHeader icon={FilePlus2} color={ACCENT} title="PDF Organizer" sub="Merge PDFs, reorder, rotate, delete, extract and split pages. Everything stays on your device." />

      <DropZone accept=".pdf,application/pdf" multiple onFiles={addFiles} color={ACCENT}
        label={pages.length ? 'Add more PDFs (they go to the end)' : 'Choose one or more PDFs'} />

      {loading && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{loading}</p>}

      {pages.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground mr-auto">
              {pages.length} page{pages.length !== 1 ? 's' : ''}{selIds.length ? ` · ${selIds.length} selected` : ''}
            </span>
            <button className={btn} onClick={() => setSelected(allSelected ? {} : Object.fromEntries(pages.map((p) => [p.id, true])))}>
              {allSelected ? <Square className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}{allSelected ? 'Select none' : 'Select all'}
            </button>
            <button className={btn} disabled={!selIds.length} onClick={() => rotate(selIds)}><RotateCw className="h-3.5 w-3.5" />Rotate selected</button>
            <button className={btn} disabled={!selIds.length} onClick={() => remove(selIds)}><Trash2 className="h-3.5 w-3.5" />Delete selected</button>
            <button className={btn} disabled={!selIds.length || !!busy} onClick={extract}>
              {busy === 'extract' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileOutput className="h-3.5 w-3.5" />}Extract selected
            </button>
            <button className={btn} disabled={!canUndo} onClick={undo}><Undo2 className="h-3.5 w-3.5" />Undo</button>
            <button className={btn} onClick={clearAll}>Clear</button>
          </div>

          <p className="text-xs text-muted-foreground">Drag pages to reorder, or use the ‹ › buttons. Tick pages to select them.</p>

          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3" aria-label="Pages">
            {pages.map((p, i) => {
              const t = thumbs[`${p.src}:${p.idx}`];
              const sel = !!selected[p.id];
              return (
                <li
                  key={p.id}
                  draggable
                  onDragStart={(e) => { setDragId(p.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id); }}
                  onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(p.id); } }}
                  onDragLeave={() => setOverId((o) => (o === p.id ? null : o))}
                  onDrop={(e) => { e.preventDefault(); onDrop(p.id); }}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  className={`flex flex-col rounded-xl border overflow-hidden bg-card transition-colors ${
                    overId === p.id && dragId !== p.id ? 'border-red-400' : sel ? 'border-red-400/70' : 'border-border'
                  } ${dragId === p.id ? 'opacity-40' : ''}`}
                >
                  <label className="relative block aspect-[3/4] cursor-grab active:cursor-grabbing bg-muted/50">
                    <input type="checkbox" className="absolute top-2 left-2 z-10 h-4 w-4 accent-red-500" checked={sel}
                      onChange={(e) => setSelected((s) => ({ ...s, [p.id]: e.target.checked }))}
                      aria-label={`Select page ${i + 1}`} />
                    {t ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t} alt={`Page ${i + 1}`} draggable={false}
                        className="absolute inset-0 m-auto max-w-[88%] max-h-[88%] object-contain shadow transition-transform"
                        style={{ transform: `rotate(${p.rot}deg)` }} />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center"><Loader2 className="h-5 w-5 text-muted-foreground/80 animate-spin" /></span>
                    )}
                  </label>
                  <div className="flex items-center gap-0.5 px-1.5 py-1 bg-card border-t border-border">
                    <span className="text-xs font-medium text-foreground/80 bg-muted rounded px-1.5 py-0.5 shrink-0">{i + 1}</span>
                    <span className="text-[11px] text-muted-foreground flex-1 truncate min-w-0 px-1" title={`${p.name} · page ${p.idx + 1}`}>{p.idx + 1}·{p.name}</span>
                    <button className={iconBtn} onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move page ${i + 1} left`} title="Move left"><ChevronLeft className="h-3.5 w-3.5" /></button>
                    <button className={iconBtn} onClick={() => move(i, i + 1)} disabled={i === pages.length - 1} aria-label={`Move page ${i + 1} right`} title="Move right"><ChevronRight className="h-3.5 w-3.5" /></button>
                    <button className={iconBtn} onClick={() => rotate([p.id])} aria-label={`Rotate page ${i + 1}`} title="Rotate 90°"><RotateCw className="h-3.5 w-3.5" /></button>
                    <button className={`${iconBtn} hover:!text-red-600`} onClick={() => remove([p.id])} aria-label={`Delete page ${i + 1}`} title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </li>
              );
            })}
          </ul>

          <ActionButton onClick={downloadAll} busy={busy === 'all'} busyText="Building PDF…" disabled={!!busy} color={ACCENT}>
            <Download className="h-4 w-4" />Download PDF ({pages.length} pages)
          </ActionButton>

          <section className="rounded-xl border border-border p-4 space-y-3" aria-labelledby="split-h">
            <h3 id="split-h" className="text-sm font-medium text-foreground flex items-center gap-2"><Scissors className="h-4 w-4" style={{ color: ACCENT }} />Split into several PDFs</h3>
            <p className="text-xs text-muted-foreground">Uses the page order shown above (page numbers in the grey badges).</p>
            <Chips value={splitMode} onChange={setSplitMode} color={ACCENT} options={[{ v: 'every', label: 'Every N pages' }, { v: 'ranges', label: 'By ranges' }]} />
            {splitMode === 'every' ? (
              <label className="block text-xs text-muted-foreground space-y-1">
                <span>Pages per file</span>
                <input type="number" min={1} max={pages.length} inputMode="numeric" className={inputCls} value={everyN} onChange={(e) => setEveryN(e.target.value)} />
              </label>
            ) : (
              <label className="block text-xs text-muted-foreground space-y-1">
                <span>Ranges — each becomes one file</span>
                <input className={inputCls} placeholder="1-3, 5, 8-10" value={ranges} onChange={(e) => setRanges(e.target.value)} />
              </label>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground">Download as</span>
              <Chips value={splitOut} onChange={setSplitOut} color={ACCENT} options={[{ v: 'zip', label: 'One ZIP' }, { v: 'files', label: 'Separate files' }]} />
            </div>
            <button onClick={split} disabled={!!busy}
              className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium text-foreground border border-input hover:bg-muted/50 disabled:opacity-50">
              {busy === 'split' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}Split
            </button>
          </section>
        </>
      )}
    </div>
  );
}
