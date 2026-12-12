'use client';

import { useEffect, useState } from 'react';
import { Globe, Download, Code, Upload, Printer, FileDown, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#ec4899';
const MAX_HTML = 5 * 1024 * 1024;
const MAX_PAGES = 60;
const MARGIN_IN = 0.4;

type Source = 'paste' | 'upload';
type Paper = 'A4' | 'Letter';
type Mode = 'print' | 'image';

const PAPER_IN = { A4: { w: 8.27, h: 11.69 }, Letter: { w: 8.5, h: 11 } } as const;

const SAMPLE = `<!doctype html>
<html>
<head>
  <style>
    body { font-family: system-ui, sans-serif; color: #111; }
    h1 { color: #db2777; }
  </style>
</head>
<body>
  <h1>Hello PDF</h1>
  <p>Paste your own HTML here. Inline CSS and images from public web addresses work. Scripts do not run.</p>
</body>
</html>`;

/** Inject a CSP (no scripts, no forms, no frames) and optional extra CSS into the document's <head>. */
function prepareHtml(html: string, css: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src * data: blob: 'unsafe-inline'; script-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">`;
  const inject = `<meta charset="utf-8">${csp}${css ? `<style>${css}</style>` : ''}`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + inject);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${inject}</head>`);
  const dt = html.match(/^\s*<!doctype[^>]*>/i);
  if (dt) return dt[0] + `<head>${inject}</head>` + html.slice(dt[0].length);
  return `<!doctype html><head>${inject}</head>${html}`;
}

/** A hidden, script-free iframe holding the HTML. `allowModals` is only for the print dialog. */
function makeFrame(srcdoc: string, widthPx: number, allowModals: boolean): Promise<HTMLIFrameElement> {
  return new Promise((resolve, reject) => {
    const f = document.createElement('iframe');
    // no allow-scripts: the pasted HTML can never run code. allow-same-origin only lets this page measure/capture it.
    f.setAttribute('sandbox', 'allow-same-origin' + (allowModals ? ' allow-modals' : ''));
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:-10000px;top:0;width:${widthPx}px;height:1200px;border:0;background:#fff;pointer-events:none;`;
    const timer = setTimeout(() => { f.remove(); reject(new Error('The HTML took too long to load')); }, 30_000);
    f.onload = async () => {
      clearTimeout(timer);
      try {
        const doc = f.contentDocument;
        if (doc) {
          // wait (max 10 s) for images and web fonts
          const imgs = Array.from(doc.images).filter((i) => !i.complete);
          await Promise.race([
            Promise.all([
              ...imgs.map((i) => new Promise<void>((r) => { i.onload = i.onerror = () => r(); })),
              (doc as any).fonts?.ready ?? Promise.resolve(),
            ]),
            new Promise((r) => setTimeout(r, 10_000)),
          ]);
        }
      } catch { /* cross-document access failed; carry on */ }
      resolve(f);
    };
    f.srcdoc = srcdoc;
    document.body.appendChild(f);
  });
}

export function HtmlToPdfWeb() {
  const [source, setSource] = useState<Source>('paste');
  const [html, setHtml] = useState(SAMPLE);
  const [file, setFile] = useState<File | null>(null);
  const [paper, setPaper] = useState<Paper>('A4');
  const [landscape, setLandscape] = useState(false);
  const [mode, setMode] = useState<Mode>('print');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string; href: string; pages: number } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.href); }, [result]);

  const pick = (files: File[]) => {
    const f = files.find((x) => /\.html?$/i.test(x.name));
    if (!f) { toast.error('Please choose an .html file'); return; }
    if (f.size > MAX_HTML) { toast.error('HTML file is too large (max 5 MB)'); return; }
    setFile(f); setResult(null);
  };

  const ready = source === 'paste' ? html.trim().length > 0 : !!file;

  const getHtml = async (): Promise<string> => {
    const text = source === 'paste' ? html : await file!.text();
    if (text.length > MAX_HTML) throw new Error('HTML is too large (max 5 MB)');
    return text;
  };

  const paperPx = () => {
    const p = PAPER_IN[paper];
    const w = landscape ? p.h : p.w;
    const h = landscape ? p.w : p.h;
    return { w, h, contentW: Math.round((w - 2 * MARGIN_IN) * 96), contentH: Math.round((h - 2 * MARGIN_IN) * 96) };
  };

  /** Quick: open the browser's print dialog for the sandboxed page; the user picks "Save as PDF". */
  const runPrint = async () => {
    const { contentW } = paperPx();
    const css = `@page{size:${paper} ${landscape ? 'landscape' : 'portrait'};margin:${MARGIN_IN}in}html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;
    const frame = await makeFrame(prepareHtml(await getHtml(), css), contentW, true);
    const win = frame.contentWindow;
    if (!win) { frame.remove(); throw new Error('Could not open the print preview'); }
    const cleanup = () => setTimeout(() => frame.remove(), 500);
    win.addEventListener('afterprint', cleanup);
    setTimeout(() => frame.remove(), 10 * 60_000);
    win.focus();
    win.print();
    toast.info('In the print dialog choose "Save as PDF" as the destination.');
  };

  /** Direct: render the page to images with html2canvas and place them on PDF pages. */
  const runImage = async () => {
    const [{ default: html2canvas }, { PDFDocument }] = await Promise.all([import('html2canvas'), import('pdf-lib')]);
    const { w, h, contentW, contentH } = paperPx();
    const frame = await makeFrame(prepareHtml(await getHtml(), 'html,body{margin:0}body{padding:0;background:#fff}'), contentW, false);
    try {
      const doc = frame.contentDocument;
      if (!doc?.body) throw new Error('Could not render the HTML');
      // lay out at the page's content width, then measure the full height
      frame.style.height = '1200px';
      const total = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, 1);
      frame.style.height = total + 'px';
      const pages = Math.ceil(total / contentH);
      if (pages > MAX_PAGES) throw new Error(`This document would be ${pages} pages, more than the ${MAX_PAGES}-page limit of the image mode. Use the Quick (print dialog) option instead.`);

      const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1.5));
      const pdf = await PDFDocument.create();
      for (let i = 0; i < pages; i++) {
        setProgress(`Rendering page ${i + 1} of ${pages}…`);
        await new Promise((r) => setTimeout(r, 0)); // let the progress text paint
        const sliceH = Math.min(contentH, total - i * contentH);
        const canvas = await html2canvas(doc.documentElement, {
          backgroundColor: '#ffffff', scale, useCORS: true, logging: false,
          x: 0, y: i * contentH, width: contentW, height: sliceH,
          windowWidth: contentW, windowHeight: total, scrollX: 0, scrollY: 0,
        });
        const jpg: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the page image'))), 'image/jpeg', 0.92));
        const img = await pdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        const page = pdf.addPage([w * 72, h * 72]);
        const dw = contentW * 0.75; // CSS px -> pt
        const dh = sliceH * 0.75;
        page.drawImage(img, { x: MARGIN_IN * 72, y: h * 72 - MARGIN_IN * 72 - dh, width: dw, height: dh });
      }
      const bytes = await pdf.save();
      const base = source === 'upload' && file ? file.name.replace(/\.html?$/i, '') : 'page';
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      setResult({ blob, name: base + '.pdf', href: URL.createObjectURL(blob), pages });
      toast.success('PDF ready');
    } finally {
      frame.remove();
    }
  };

  const run = async () => {
    if (!ready || busy) {
      if (!ready) toast.error(source === 'upload' ? 'Choose an .html file' : 'Paste some HTML');
      return;
    }
    setBusy(true); setResult(null); setProgress('');
    try {
      if (mode === 'print') await runPrint(); else await runImage();
    } catch (e: any) {
      const msg = String(e?.message || '');
      toast.error(/taint|insecure|SecurityError/i.test(msg)
        ? 'An image on the page could not be read (its server blocks other sites). Remove it or use the Quick option.'
        : msg || 'Conversion failed');
    } finally {
      setBusy(false); setProgress('');
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Globe} color={ACCENT} title="HTML to PDF" sub="Turn HTML code or an .html file into a PDF right in your browser. Nothing is uploaded." />

      <Chips value={source} onChange={(v) => { setSource(v); setResult(null); }} color={ACCENT} options={[
        { v: 'paste', label: 'Paste HTML' }, { v: 'upload', label: 'Upload .html' },
      ]} />

      {source === 'paste' && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground flex items-center gap-1.5" htmlFor="h2pw-html"><Code className="h-3.5 w-3.5" />HTML code</label>
          <textarea
            id="h2pw-html" value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} rows={12}
            className={inputCls + ' font-mono text-xs leading-relaxed resize-y min-h-[10rem]'}
          />
          <p className="text-xs text-muted-foreground">{formatBytes(new Blob([html]).size)}. Scripts don&apos;t run (the page is shown in a locked-down sandbox). Inline CSS works; relative links and local files don&apos;t load.</p>
        </div>
      )}

      {source === 'upload' && (
        <DropZone accept=".html,.htm,text/html" label="Upload an .html file" color={ACCENT} onFiles={pick}>
          {file ? (
            <p className="text-sm text-foreground/80 py-2 flex items-center justify-center gap-2 truncate"><Upload className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />{file.name} · {formatBytes(file.size)}</p>
          ) : undefined}
        </DropZone>
      )}

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">How to create the PDF</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            { v: 'print', icon: Printer, title: 'Quick (print dialog)', text: 'Best quality, selectable text. Opens your browser\'s print dialog: choose "Save as PDF".' },
            { v: 'image', icon: FileDown, title: 'Download PDF directly', text: 'No dialog, but each page is a picture, so text can\'t be selected.' },
          ] as const).map((o) => (
            <button
              key={o.v} onClick={() => setMode(o.v)} aria-pressed={mode === o.v}
              className="text-left rounded-lg border p-3 transition-colors"
              style={mode === o.v ? { borderColor: ACCENT, backgroundColor: 'rgba(236,72,153,0.08)' } : { borderColor: 'hsl(var(--border))', backgroundColor: 'hsl(var(--muted) / 0.5)' }}
            >
              <p className="text-sm text-foreground flex items-center gap-2"><o.icon className="h-4 w-4" style={{ color: ACCENT }} />{o.title}</p>
              <p className="text-xs text-muted-foreground mt-1">{o.text}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Page size</p>
          <Chips value={paper} onChange={setPaper} color={ACCENT} options={[{ v: 'A4', label: 'A4' }, { v: 'Letter', label: 'US Letter' }]} />
        </div>
        <label className="flex items-center gap-2 text-sm text-foreground/80 cursor-pointer sm:mt-5">
          <input type="checkbox" checked={landscape} onChange={(e) => setLandscape(e.target.checked)} className="h-4 w-4" style={{ accentColor: ACCENT }} />
          Landscape
        </label>
      </div>

      <ActionButton onClick={run} busy={busy} busyText={progress || (mode === 'print' ? 'Opening print dialog…' : 'Rendering…')} color={ACCENT} disabled={!ready}>
        {mode === 'print' ? <Printer className="h-4 w-4" /> : <Globe className="h-4 w-4" />}{mode === 'print' ? 'Open print dialog' : 'Create PDF'}
      </ActionButton>

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <iframe src={result.href} title="PDF preview" className="w-full h-80 rounded bg-white hidden sm:block" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-foreground truncate">{result.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · {result.pages} page{result.pages === 1 ? '' : 's'} · {paper}{landscape ? ' landscape' : ''} · image-based</p>
            </div>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download PDF
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-2 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: ACCENT }} />
        <p>
          Converting a live web-page address needs the PC version (a browser can&apos;t read other sites). Images from other websites only appear if their server allows it.
          In the direct mode a line of text can be cut across two pages; the Quick option breaks pages properly.
        </p>
      </div>
    </div>
  );
}
