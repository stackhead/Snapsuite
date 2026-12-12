'use client';

import { useEffect, useState } from 'react';
import { Globe, Download, Code, Upload, Link } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, inputCls, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#ec4899';
const MAX_HTML = 5 * 1024 * 1024;

type Source = 'paste' | 'upload' | 'url';
type Paper = 'A4' | 'Letter';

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
  <p>Paste your own HTML here. Inline CSS and images from public web addresses work.</p>
</body>
</html>`;

export function HtmlToPdf() {
  const [source, setSource] = useState<Source>('paste');
  const [html, setHtml] = useState(SAMPLE);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [paper, setPaper] = useState<Paper>('A4');
  const [landscape, setLandscape] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string; href: string } | null>(null);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.href); }, [result]);

  const pick = (files: File[]) => {
    const f = files.find((x) => /\.html?$/i.test(x.name));
    if (!f) { toast.error('Please choose an .html file'); return; }
    if (f.size > MAX_HTML) { toast.error('HTML file is too large (max 5 MB)'); return; }
    setFile(f); setResult(null);
  };

  const ready = source === 'paste' ? html.trim().length > 0 : source === 'upload' ? !!file : /^https?:\/\/\S+$/i.test(url.trim());

  const run = async () => {
    if (!ready) {
      toast.error(source === 'url' ? 'Enter a full address starting with http:// or https://' : source === 'upload' ? 'Choose an .html file' : 'Paste some HTML');
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const form = new FormData();
      form.append('op', 'html-to-pdf');
      form.append('paper', paper);
      if (landscape) form.append('landscape', '1');
      let name = 'page.pdf';
      if (source === 'paste') {
        if (html.length > MAX_HTML) throw new Error('HTML is too large (max 5 MB)');
        form.append('html', html);
      } else if (source === 'upload' && file) {
        form.append('file', file);
        name = file.name.replace(/\.html?$/i, '') + '.pdf';
      } else {
        form.append('url', url.trim());
        try { name = new URL(url.trim()).hostname.replace(/^www\./, '') + '.pdf'; } catch { /* keep default */ }
      }
      const blob = await postForBlob('/api/pdf', form);
      setResult({ blob, name, href: URL.createObjectURL(blob) });
      toast.success('PDF ready');
    } catch (e: any) {
      toast.error(e.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Globe} color={ACCENT} title="HTML to PDF" sub="Print HTML code, an .html file or a public web page to PDF with headless Chromium on the server." />

      <Chips value={source} onChange={(v) => { setSource(v); setResult(null); }} color={ACCENT} options={[
        { v: 'paste', label: 'Paste HTML' }, { v: 'upload', label: 'Upload .html' }, { v: 'url', label: 'Web page URL' },
      ]} />

      {source === 'paste' && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground flex items-center gap-1.5" htmlFor="h2p-html"><Code className="h-3.5 w-3.5" />HTML code</label>
          <textarea
            id="h2p-html" value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} rows={12}
            className={inputCls + ' font-mono text-xs leading-relaxed resize-y min-h-[10rem]'}
          />
          <p className="text-xs text-muted-foreground">{formatBytes(new Blob([html]).size)}. Scripts run; relative links and local files don&apos;t load.</p>
        </div>
      )}

      {source === 'upload' && (
        <DropZone accept=".html,.htm,text/html" label="Upload an .html file" color={ACCENT} onFiles={pick}>
          {file ? (
            <p className="text-sm text-foreground/80 py-2 flex items-center justify-center gap-2 truncate"><Upload className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />{file.name} · {formatBytes(file.size)}</p>
          ) : undefined}
        </DropZone>
      )}

      {source === 'url' && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground flex items-center gap-1.5" htmlFor="h2p-url"><Link className="h-3.5 w-3.5" />Web page address</label>
          <input
            id="h2p-url" type="url" inputMode="url" className={inputCls} value={url} placeholder="https://example.com/article"
            onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') run(); }}
          />
          <p className="text-xs text-muted-foreground">Public pages only. Pages behind a login, local or private network addresses can&apos;t be loaded.</p>
        </div>
      )}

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

      <ActionButton onClick={run} busy={busy} busyText={source === 'url' ? 'Loading page…' : 'Rendering…'} color={ACCENT} disabled={!ready}>
        <Globe className="h-4 w-4" />Create PDF
      </ActionButton>

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
          <iframe src={result.href} title="PDF preview" className="w-full h-80 rounded bg-white hidden sm:block" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-foreground truncate">{result.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · {paper}{landscape ? ' landscape' : ''}</p>
            </div>
            <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
              <Download className="h-4 w-4" />Download PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
