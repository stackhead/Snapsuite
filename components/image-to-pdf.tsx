'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Download, X, ArrowUp, ArrowDown, FileText } from 'lucide-react';
import { toast } from 'sonner';

/* ─────────────────────────── shared types ─────────────────────────── */

type PdfSubTab = 'images' | 'merge' | 'split' | 'pdf2img';

/* ─────────────────────────── Images → PDF ─────────────────────────── */

interface ImgItem { id: string; file: File; url: string; name: string; }

function ImagesToPdf() {
  const [images, setImages] = useState<ImgItem[]>([]);
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [isConverting, setIsConverting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files).filter(f => f.type.startsWith('image/'));
    const items: ImgItem[] = arr.map(f => ({
      id: Math.random().toString(36).slice(2),
      file: f,
      url: URL.createObjectURL(f),
      name: f.name,
    }));
    setImages(prev => [...prev, ...items]);
  }, []);

  const remove = (id: string) => setImages(prev => prev.filter(i => i.id !== id));
  const moveUp = (idx: number) => { if (idx === 0) return; setImages(prev => { const a = [...prev]; [a[idx-1], a[idx]] = [a[idx], a[idx-1]]; return a; }); };
  const moveDown = (idx: number) => setImages(prev => { if (idx === prev.length-1) return prev; const a = [...prev]; [a[idx], a[idx+1]] = [a[idx+1], a[idx]]; return a; });

  const handleConvert = async () => {
    if (images.length === 0) return;
    setIsConverting(true);
    try {
      const { jsPDF } = await import('jspdf');
      const pageSizes: Record<string, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4] };
      const doc = new jsPDF({ unit: 'mm', format: pageSize === 'fit' ? 'a4' : pageSize });
      let isFirst = true;
      for (const item of images) {
        const imgEl = await new Promise<HTMLImageElement>((res) => {
          const img = new Image(); img.onload = () => res(img); img.src = item.url;
        });
        if (pageSize === 'fit') {
          const mmW = imgEl.naturalWidth * 0.264583;
          const mmH = imgEl.naturalHeight * 0.264583;
          if (!isFirst) { doc.addPage([mmW, mmH]); } else {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (doc as any).internal.pageSize.width = mmW;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (doc as any).internal.pageSize.height = mmH;
          }
          doc.addImage(imgEl, 'JPEG', 0, 0, mmW, mmH);
        } else {
          const [pw, ph] = pageSizes[pageSize];
          if (!isFirst) doc.addPage();
          const ratio = Math.min(pw / imgEl.naturalWidth, ph / imgEl.naturalHeight);
          const w = imgEl.naturalWidth * ratio; const h = imgEl.naturalHeight * ratio;
          doc.addImage(imgEl, 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h);
        }
        isFirst = false;
      }
      doc.save('images.pdf');
      toast.success('PDF downloaded!');
    } catch (e) { toast.error('Failed to create PDF'); console.error(e); }
    finally { setIsConverting(false); }
  };

  return (
    <div className="space-y-4">
      <div
        className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center cursor-pointer hover:border-yellow-500/50 hover:bg-yellow-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-gray-500 mx-auto mb-2" />
        <p className="text-gray-400 text-sm">Drop images or click to add</p>
        <p className="text-gray-600 text-xs mt-1">Add multiple images — reorder as needed</p>
        <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={e => { if (e.target.files) addFiles(e.target.files); }} />
      </div>
      {images.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {images.map((img, idx) => (
              <div key={img.id} className="flex items-center gap-3 p-2 rounded-lg bg-white/5 border border-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="w-10 h-10 object-cover rounded shrink-0" />
                <span className="flex-1 text-sm text-white truncate">{img.name}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => moveUp(idx)} disabled={idx===0} className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button onClick={() => moveDown(idx)} disabled={idx===images.length-1} className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button onClick={() => remove(img.id)} className="p-1 text-gray-500 hover:text-red-400 transition-colors"><X className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Page size</label>
            <select value={pageSize} onChange={e => setPageSize(e.target.value as typeof pageSize)}
              className="w-full bg-[#111827] border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-white/25">
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">Letter (215.9 × 279.4 mm)</option>
              <option value="fit">Fit to image size</option>
            </select>
          </div>
          <button onClick={handleConvert} disabled={isConverting}
            className="w-full flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <FileText className="h-4 w-4" />
            {isConverting ? 'Creating PDF…' : `Create PDF (${images.length} image${images.length > 1 ? 's' : ''})`}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── Merge PDFs ─────────────────────────── */

interface PdfFile { id: string; file: File; }

function MergePdfs() {
  const [pdfFiles, setPdfFiles] = useState<PdfFile[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList | File[]) => {
    const arr = Array.from(files).filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    setPdfFiles(prev => [...prev, ...arr.map(f => ({ id: Math.random().toString(36).slice(2), file: f }))]);
  };

  const remove = (id: string) => setPdfFiles(prev => prev.filter(f => f.id !== id));
  const moveUp = (idx: number) => { if (idx === 0) return; setPdfFiles(prev => { const a = [...prev]; [a[idx-1], a[idx]] = [a[idx], a[idx-1]]; return a; }); };
  const moveDown = (idx: number) => setPdfFiles(prev => { if (idx === prev.length-1) return prev; const a = [...prev]; [a[idx], a[idx+1]] = [a[idx+1], a[idx]]; return a; });

  const handleMerge = async () => {
    if (pdfFiles.length < 2) { toast.error('Add at least 2 PDF files'); return; }
    setIsMerging(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const merged = await PDFDocument.create();
      for (const pf of pdfFiles) {
        const bytes = await pf.file.arrayBuffer();
        const doc = await PDFDocument.load(bytes);
        const pages = await merged.copyPages(doc, doc.getPageIndices());
        pages.forEach(p => merged.addPage(p));
      }
      const mergedBytes = await merged.save();
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'merged.pdf'; a.click();
      URL.revokeObjectURL(url);
      toast.success('Merged PDF downloaded!');
    } catch (e) { toast.error('Failed to merge PDFs'); console.error(e); }
    finally { setIsMerging(false); }
  };

  return (
    <div className="space-y-4">
      <div
        className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center cursor-pointer hover:border-yellow-500/50 hover:bg-yellow-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-gray-500 mx-auto mb-2" />
        <p className="text-gray-400 text-sm">Drop PDF files or click to add</p>
        <p className="text-gray-600 text-xs mt-1">Add multiple PDFs — reorder as needed</p>
        <input ref={inputRef} type="file" accept="application/pdf" multiple className="hidden" onChange={e => { if (e.target.files) addFiles(e.target.files); }} />
      </div>
      {pdfFiles.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {pdfFiles.map((pf, idx) => (
              <div key={pf.id} className="flex items-center gap-3 p-2 rounded-lg bg-white/5 border border-white/10">
                <FileText className="h-5 w-5 text-yellow-500 shrink-0" />
                <span className="flex-1 text-sm text-white truncate">{pf.file.name}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => moveUp(idx)} disabled={idx===0} className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button onClick={() => moveDown(idx)} disabled={idx===pdfFiles.length-1} className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button onClick={() => remove(pf.id)} className="p-1 text-gray-500 hover:text-red-400 transition-colors"><X className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
          <button onClick={handleMerge} disabled={isMerging}
            className="w-full flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <Download className="h-4 w-4" />
            {isMerging ? 'Merging…' : `Merge ${pdfFiles.length} PDFs`}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── Split PDF ─────────────────────────── */

type SplitMode = 'all' | 'range';

function SplitPdf() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [splitMode, setSplitMode] = useState<SplitMode>('all');
  const [rangeInput, setRangeInput] = useState('');
  const [isSplitting, setIsSplitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadPdf = async (file: File) => {
    setPdfFile(file);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const bytes = await file.arrayBuffer();
      const doc = await PDFDocument.load(bytes);
      setPageCount(doc.getPageCount());
    } catch { toast.error('Failed to read PDF'); }
  };

  const parseRange = (input: string, total: number): number[] => {
    const pages: number[] = [];
    const parts = input.split(',').map(s => s.trim());
    for (const part of parts) {
      if (part.includes('-')) {
        const [a, b] = part.split('-').map(Number);
        for (let i = a; i <= Math.min(b, total); i++) if (i >= 1) pages.push(i);
      } else {
        const n = Number(part);
        if (n >= 1 && n <= total) pages.push(n);
      }
    }
    return Array.from(new Set(pages)).sort((a, b) => a - b);
  };

  const downloadBlob = (bytes: Uint8Array, filename: string) => {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };

  const handleSplit = async () => {
    if (!pdfFile || pageCount === 0) return;
    setIsSplitting(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const bytes = await pdfFile.arrayBuffer();
      const srcDoc = await PDFDocument.load(bytes);

      if (splitMode === 'all') {
        for (let i = 0; i < pageCount; i++) {
          const newDoc = await PDFDocument.create();
          const [page] = await newDoc.copyPages(srcDoc, [i]);
          newDoc.addPage(page);
          const newBytes = await newDoc.save();
          downloadBlob(newBytes, `page-${i + 1}.pdf`);
        }
        toast.success(`Downloaded ${pageCount} pages`);
      } else {
        const pages = parseRange(rangeInput, pageCount);
        if (pages.length === 0) { toast.error('No valid pages in range'); setIsSplitting(false); return; }
        const newDoc = await PDFDocument.create();
        const copied = await newDoc.copyPages(srcDoc, pages.map(p => p - 1));
        copied.forEach(p => newDoc.addPage(p));
        const newBytes = await newDoc.save();
        downloadBlob(newBytes, 'split.pdf');
        toast.success(`Downloaded ${pages.length} pages`);
      }
    } catch (e) { toast.error('Failed to split PDF'); console.error(e); }
    finally { setIsSplitting(false); }
  };

  return (
    <div className="space-y-4">
      <div
        className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center cursor-pointer hover:border-yellow-500/50 hover:bg-yellow-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadPdf(f); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-gray-500 mx-auto mb-2" />
        <p className="text-gray-400 text-sm">Drop a PDF or click to select</p>
        <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={e => { if (e.target.files?.[0]) loadPdf(e.target.files[0]); }} />
      </div>

      {pdfFile && (
        <>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-center gap-3">
            <FileText className="h-5 w-5 text-yellow-500 shrink-0" />
            <div>
              <p className="text-sm text-white">{pdfFile.name}</p>
              {pageCount > 0 && <p className="text-xs text-gray-400 mt-0.5">{pageCount} pages</p>}
            </div>
          </div>

          <div className="flex gap-2">
            {(['all', 'range'] as SplitMode[]).map(m => (
              <button key={m} onClick={() => setSplitMode(m)}
                className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                style={splitMode === m ? { backgroundColor: 'rgb(234,179,8)', color: '#000' } : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#9ca3af' }}>
                {m === 'all' ? 'All pages' : 'Custom range'}
              </button>
            ))}
          </div>

          {splitMode === 'range' && (
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Page range (e.g. 1-3, 5, 7-9)</label>
              <input
                type="text"
                value={rangeInput}
                onChange={e => setRangeInput(e.target.value)}
                placeholder="1-3, 5, 7-9"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/25"
              />
            </div>
          )}

          <button onClick={handleSplit} disabled={isSplitting}
            className="w-full flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <Download className="h-4 w-4" />
            {isSplitting ? 'Splitting…' : splitMode === 'all' ? `Split into ${pageCount} pages` : 'Download range as PDF'}
          </button>
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── PDF → Images ─────────────────────────── */

interface PageThumb { pageNum: number; dataUrl: string; }

function PdfToImages() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(2);
  const [isConverting, setIsConverting] = useState(false);
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadPdf = async (file: File) => {
    setPdfFile(file);
    setThumbs([]);
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.js`;
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      setPageCount(pdf.numPages);
    } catch { toast.error('Failed to read PDF'); }
  };

  const handleConvert = async () => {
    if (!pdfFile) return;
    setIsConverting(true);
    setThumbs([]);
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.js`;
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/png');
        // download
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `page-${i}.png`;
        a.click();
        // add thumbnail
        setThumbs(prev => [...prev, { pageNum: i, dataUrl }]);
      }
      toast.success(`Downloaded ${pdf.numPages} PNG images`);
    } catch (e) { toast.error('Failed to convert PDF'); console.error(e); }
    finally { setIsConverting(false); }
  };

  return (
    <div className="space-y-4">
      <div
        className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center cursor-pointer hover:border-yellow-500/50 hover:bg-yellow-500/5 transition-colors"
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadPdf(f); }}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-gray-500 mx-auto mb-2" />
        <p className="text-gray-400 text-sm">Drop a PDF or click to select</p>
        <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={e => { if (e.target.files?.[0]) loadPdf(e.target.files[0]); }} />
      </div>

      {pdfFile && (
        <>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10 flex items-center gap-3">
            <FileText className="h-5 w-5 text-yellow-500 shrink-0" />
            <div>
              <p className="text-sm text-white">{pdfFile.name}</p>
              {pageCount > 0 && <p className="text-xs text-gray-400 mt-0.5">{pageCount} pages</p>}
            </div>
          </div>

          <div>
            <label className="text-xs text-gray-400 mb-2 block">Scale</label>
            <div className="flex gap-2">
              {[1, 2, 3].map(s => (
                <button key={s} onClick={() => setScale(s)}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                  style={scale === s ? { backgroundColor: 'rgb(234,179,8)', color: '#000' } : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#9ca3af' }}>
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <button onClick={handleConvert} disabled={isConverting}
            className="w-full flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors">
            <Download className="h-4 w-4" />
            {isConverting ? 'Converting…' : `Convert All Pages to PNG`}
          </button>

          {thumbs.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mt-2">
              {thumbs.map(t => (
                <div key={t.pageNum} className="bg-white/5 rounded-lg p-1 border border-white/10 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.dataUrl} alt={`Page ${t.pageNum}`} className="w-full rounded" />
                  <p className="text-xs text-gray-500 mt-1">Page {t.pageNum}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── Main component ─────────────────────────── */

const SUB_TABS: { id: PdfSubTab; label: string }[] = [
  { id: 'images', label: 'Images → PDF' },
  { id: 'merge',  label: 'Merge PDFs'   },
  { id: 'split',  label: 'Split PDF'    },
  { id: 'pdf2img',label: 'PDF → Images' },
];

export function ImageToPdf() {
  const [activeSubTab, setActiveSubTab] = useState<PdfSubTab>('images');

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-white flex items-center gap-2">
        <FileText className="h-5 w-5" style={{ color: 'rgb(234,179,8)' }} />
        PDF Tools
      </h2>

      {/* Sub-tab nav */}
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveSubTab(t.id)}
            className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
            style={
              activeSubTab === t.id
                ? { backgroundColor: 'rgb(234,179,8)', color: '#000' }
                : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#9ca3af' }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeSubTab === 'images'  && <ImagesToPdf />}
      {activeSubTab === 'merge'   && <MergePdfs />}
      {activeSubTab === 'split'   && <SplitPdf />}
      {activeSubTab === 'pdf2img' && <PdfToImages />}
    </div>
  );
}
