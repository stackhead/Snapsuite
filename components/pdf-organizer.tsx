'use client';

import { useState, useCallback, useRef } from 'react';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Upload, Download, Trash2, ChevronUp, ChevronDown, FilePlus, FileText, Loader2 } from 'lucide-react';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
}

interface PdfPage {
  id: string;
  fileName: string;
  pageIndex: number;
  totalPages: number;
  thumbnail: string;
  srcBytes: Uint8Array;
}

async function renderThumbnail(srcBytes: Uint8Array, pageIndex: number): Promise<string> {
  const pdf = await pdfjsLib.getDocument({ data: srcBytes.slice() }).promise;
  const page = await pdf.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: 160 / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL('image/jpeg', 0.7);
}

async function loadPdf(
  file: File,
  onProgress: (msg: string) => void
): Promise<PdfPage[]> {
  const arrayBuffer = await file.arrayBuffer();
  const srcBytes = new Uint8Array(arrayBuffer);
  const pdf = await pdfjsLib.getDocument({ data: srcBytes.slice() }).promise;
  const numPages = pdf.numPages;
  const pages: PdfPage[] = [];

  for (let i = 0; i < numPages; i++) {
    onProgress(`Loading ${file.name} (${i + 1}/${numPages} pages)...`);
    const thumbnail = await renderThumbnail(srcBytes, i);
    pages.push({
      id: `${file.name}-${i}-${Date.now()}-${Math.random()}`,
      fileName: file.name,
      pageIndex: i,
      totalPages: numPages,
      thumbnail,
      srcBytes,
    });
  }

  return pages;
}

export function PdfOrganizer() {
  const [pages, setPages] = useState<PdfPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [merging, setMerging] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const processFiles = useCallback(async (files: File[], append = false) => {
    const pdfs = Array.from(files).filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
    if (pdfs.length === 0) return;

    setLoading(true);
    const newPages: PdfPage[] = [];

    for (const file of pdfs) {
      const loaded = await loadPdf(file, msg => setLoadingMsg(msg));
      newPages.push(...loaded);
    }

    setPages(prev => append ? [...prev, ...newPages] : newPages);
    setLoading(false);
    setLoadingMsg('');
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      processFiles(Array.from(e.dataTransfer.files));
    },
    [processFiles]
  );

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleAddMore = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files), true);
      e.target.value = '';
    }
  };

  const movePage = (index: number, direction: 'up' | 'down') => {
    setPages(prev => {
      const next = [...prev];
      const swapIdx = direction === 'up' ? index - 1 : index + 1;
      if (swapIdx < 0 || swapIdx >= next.length) return prev;
      [next[index], next[swapIdx]] = [next[swapIdx], next[index]];
      return next;
    });
  };

  const deletePage = (index: number) => {
    setPages(prev => prev.filter((_, i) => i !== index));
  };

  const handleDownload = async () => {
    if (pages.length === 0) return;
    setMerging(true);
    try {
      const mergedPdf = await PDFDocument.create();
      for (const page of pages) {
        const srcPdf = await PDFDocument.load(page.srcBytes);
        const [copied] = await mergedPdf.copyPages(srcPdf, [page.pageIndex]);
        mergedPdf.addPage(copied);
      }
      const bytes = await mergedPdf.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'merged.pdf';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setMerging(false);
    }
  };

  const uniqueFileCount = new Set(pages.map(p => p.fileName)).size;

  if (pages.length === 0 && !loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <FileText className="h-5 w-5 text-red-400" />
          <h2 className="text-lg font-semibold text-white">PDF Organizer</h2>
        </div>

        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center gap-4 border-2 border-dashed rounded-xl p-12 cursor-pointer transition-colors ${
            dragging
              ? 'border-red-400/60 bg-red-400/5'
              : 'border-white/15 hover:border-white/30 hover:bg-white/5'
          }`}
        >
          <div className="flex items-center justify-center w-14 h-14 rounded-full bg-white/5 border border-white/10">
            <Upload className="h-6 w-6 text-gray-400" />
          </div>
          <div className="text-center">
            <p className="text-white font-medium">Drop PDFs here or click to upload</p>
            <p className="text-sm text-gray-500 mt-1">Supports multiple PDF files</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
            onChange={handleFileInput}
          />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <FileText className="h-5 w-5 text-red-400" />
          <h2 className="text-lg font-semibold text-white">PDF Organizer</h2>
        </div>
        <div className="flex flex-col items-center justify-center gap-4 py-16">
          <Loader2 className="h-8 w-8 text-red-400 animate-spin" />
          <p className="text-sm text-gray-400 text-center max-w-xs">{loadingMsg || 'Processing PDFs...'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <FileText className="h-5 w-5 text-red-400" />
        <h2 className="text-lg font-semibold text-white">PDF Organizer</h2>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-gray-400 flex-1">
          {pages.length} page{pages.length !== 1 ? 's' : ''} from {uniqueFileCount} file{uniqueFileCount !== 1 ? 's' : ''}
        </span>

        <button
          onClick={() => addMoreInputRef.current?.click()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-300 border border-white/15 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors"
        >
          <FilePlus className="h-3.5 w-3.5" />
          Add More PDFs
        </button>
        <input
          ref={addMoreInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={handleAddMore}
        />

        <button
          onClick={handleDownload}
          disabled={merging || pages.length === 0}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {merging ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {merging ? 'Merging...' : 'Download Merged PDF'}
        </button>
      </div>

      {/* Page grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {pages.map((page, index) => (
          <div
            key={page.id}
            className="flex flex-col rounded-xl border border-white/10 bg-[#0B0F19] overflow-hidden"
          >
            {/* Thumbnail */}
            <div className="relative w-full" style={{ aspectRatio: '1 / 1.4' }}>
              <img
                src={page.thumbnail}
                alt={`${page.fileName} page ${page.pageIndex + 1}`}
                className="absolute inset-0 w-full h-full object-cover"
              />
            </div>

            {/* Bottom bar */}
            <div className="flex items-center gap-1 px-2 py-1.5 bg-[#111827] border-t border-white/10">
              <span className="text-xs font-medium text-gray-300 bg-white/10 rounded px-1.5 py-0.5 shrink-0">
                {index + 1}
              </span>
              <span
                className="text-xs text-gray-500 flex-1 truncate min-w-0"
                title={page.fileName}
              >
                {page.fileName}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => movePage(index, 'up')}
                  disabled={index === 0}
                  className="p-1 rounded text-gray-500 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  title="Move up"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  onClick={() => movePage(index, 'down')}
                  disabled={index === pages.length - 1}
                  className="p-1 rounded text-gray-500 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  title="Move down"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
                <button
                  onClick={() => deletePage(index)}
                  className="p-1 rounded text-gray-500 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                  title="Delete page"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
