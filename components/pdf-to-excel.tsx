'use client';

import { useEffect, useState } from 'react';
import { FileSpreadsheet, X, Download, Loader2, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, downloadBlob } from './tool-ui';
import {
  isPdfFile, loadPdfFile, getTextBoxes, groupIntoLines, detectTable, toCsv, parseNumberCell, baseName, type LoadedPdf,
} from '@/lib/pdf-client';

const ACCENT = '#16a34a';

export function PdfToExcel() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [grids, setGrids] = useState<string[][][] | null>(null);
  const [progress, setProgress] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [numbers, setNumbers] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { pdf?.doc.destroy(); }, [pdf]);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const p = await loadPdfFile(f);
      setPdf(p); setGrids(null); setPageNo(1);
      const out: string[][][] = [];
      for (let i = 1; i <= p.doc.numPages; i++) {
        setProgress(`Reading page ${i} of ${p.doc.numPages}…`);
        out.push(detectTable(groupIntoLines(await getTextBoxes(await p.doc.getPage(i)))));
      }
      setGrids(out);
      if (!out.some((g) => g.length)) toast.info('No text found — this looks like a scanned PDF. Run “OCR PDF” first.');
    } catch (e: any) { toast.error(e.message); } finally { setProgress(''); }
  };

  const grid = grids?.[pageNo - 1] || [];
  const cols = grid.reduce((m, r) => Math.max(m, r.length), 0);
  const name = pdf ? baseName(pdf.name) : 'tables';

  const exportXlsx = async () => {
    if (!grids) return;
    setBusy(true);
    try {
      const mod: any = await import('exceljs');
      const ExcelJS: typeof import('exceljs') = mod.Workbook ? mod : mod.default;
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Snapsuite';
      grids.forEach((g, i) => {
        if (!g.length) return;
        const ws = wb.addWorksheet(`Page ${i + 1}`);
        g.forEach((r) => ws.addRow(r.map((v) => { const n = numbers ? parseNumberCell(v) : null; return n === null ? v : n; })));
        ws.getRow(1).font = { bold: true };
        ws.columns.forEach((c) => {
          let w = 8;
          c.eachCell?.({ includeEmpty: false }, (cell) => { w = Math.max(w, Math.min(60, String(cell.value ?? '').length + 2)); });
          c.width = w;
        });
      });
      if (!wb.worksheets.length) { toast.error('Nothing to export'); return; }
      const buf = await wb.xlsx.writeBuffer();
      downloadBlob(new Blob([buf as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`);
      toast.success(`Excel file with ${wb.worksheets.length} sheet${wb.worksheets.length > 1 ? 's' : ''}`);
    } catch (e: any) { toast.error(e.message || 'Could not create the Excel file'); } finally { setBusy(false); }
  };

  const exportCsv = (all: boolean) => {
    if (!grids) return;
    const csv = all
      ? grids.map((g, i) => (g.length ? `Page ${i + 1}\r\n${toCsv(g)}` : '')).filter(Boolean).join('\r\n\r\n')
      : toCsv(grid);
    downloadBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), all ? `${name}.csv` : `${name}-page${pageNo}.csv`);
  };

  const navBtn = 'p-2 rounded-lg border border-border text-foreground/80 hover:bg-muted/50 disabled:opacity-30';

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileSpreadsheet} color={ACCENT} title="PDF → Excel" sub="Turn tables in a PDF into a spreadsheet (.xlsx, one sheet per page) or CSV." />
      <p className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
        <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        Works best for simple tables with clear columns (statements, price lists, reports). Rows and columns are guessed from where the text sits, so merged cells or
        wrapped text may need a quick fix in Excel. Scanned PDFs need OCR first.
      </p>

      {!pdf ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF with tables" />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <span className="text-sm text-foreground/80 flex-1 truncate">{pdf.name} · {pdf.pages.length} pages</span>
          <button onClick={() => { setPdf(null); setGrids(null); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
        </div>
      )}

      {progress && <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{progress}</p>}

      {grids && pdf && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button className={navBtn} disabled={pageNo <= 1} onClick={() => setPageNo((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-sm text-foreground/80">Page {pageNo} of {pdf.pages.length}</span>
            <button className={navBtn} disabled={pageNo >= pdf.pages.length} onClick={() => setPageNo((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
            <span className="text-xs text-muted-foreground">{grid.length} rows × {cols} columns</span>
          </div>

          <div className="rounded-lg border border-border max-h-[460px] overflow-auto">
            {grid.length ? (
              <table className="text-xs text-foreground/80 border-collapse min-w-full">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="px-2 py-1 border border-border text-muted-foreground font-normal">#</th>
                    {Array.from({ length: cols }, (_, c) => <th key={c} className="px-2 py-1 border border-border text-muted-foreground font-medium">{String.fromCharCode(65 + (c % 26))}{c >= 26 ? Math.floor(c / 26) : ''}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {grid.map((r, ri) => (
                    <tr key={ri} className="odd:bg-muted/50">
                      <td className="px-2 py-1 border border-border text-muted-foreground/80 text-right">{ri + 1}</td>
                      {Array.from({ length: cols }, (_, c) => {
                        const v = r[c] || '';
                        const isNum = numbers && parseNumberCell(v) !== null;
                        return <td key={c} dir="auto" className={`px-2 py-1 border border-border whitespace-nowrap ${isNum ? 'text-right tabular-nums text-green-200' : ''}`}>{v}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="p-4 text-sm text-muted-foreground">No text on this page.</p>}
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground/80">
            <input type="checkbox" className="h-4 w-4 accent-green-600" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} />
            Store numbers as numbers (1,234.50 → 1234.5, 45% → 0.45)
          </label>

          <ActionButton onClick={exportXlsx} busy={busy} busyText="Creating Excel file…" color={ACCENT}><Download className="h-4 w-4" />Download Excel (.xlsx)</ActionButton>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => exportCsv(false)} disabled={!grid.length} className="rounded-lg py-2 text-sm text-foreground/80 border border-input hover:bg-muted/50 disabled:opacity-40">CSV — this page</button>
            <button onClick={() => exportCsv(true)} className="rounded-lg py-2 text-sm text-foreground/80 border border-input hover:bg-muted/50">CSV — all pages</button>
          </div>
        </>
      )}
    </div>
  );
}
