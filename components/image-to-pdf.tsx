'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, Download, X, ArrowUp, ArrowDown, FileText } from 'lucide-react';
import { toast } from 'sonner';

interface ImgItem { id: string; file: File; url: string; name: string; }

export function ImageToPdf() {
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

      const pageSizes: Record<string, [number, number]> = {
        a4: [210, 297],
        letter: [215.9, 279.4],
      };

      const doc = new jsPDF({ unit: 'mm', format: pageSize === 'fit' ? 'a4' : pageSize });
      let isFirst = true;

      for (const item of images) {
        const imgEl = await new Promise<HTMLImageElement>((res) => {
          const img = new Image();
          img.onload = () => res(img);
          img.src = item.url;
        });

        if (pageSize === 'fit') {
          const mmW = imgEl.naturalWidth * 0.264583;
          const mmH = imgEl.naturalHeight * 0.264583;
          if (!isFirst) {
            doc.addPage([mmW, mmH]);
          } else {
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
          const w = imgEl.naturalWidth * ratio;
          const h = imgEl.naturalHeight * ratio;
          doc.addImage(imgEl, 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h);
        }
        isFirst = false;
      }

      doc.save('images.pdf');
      toast.success('PDF downloaded!');
    } catch (e) {
      toast.error('Failed to create PDF');
      console.error(e);
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-white font-semibold text-lg">Image to PDF</h2>
        <p className="text-gray-400 text-sm mt-0.5">Combine multiple images into a single PDF</p>
      </div>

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

