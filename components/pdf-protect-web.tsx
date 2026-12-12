'use client';

import { useState } from 'react';
import { Lock, Download, Eye, EyeOff, ShieldCheck, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, inputCls, downloadBlob, formatBytes } from './tool-ui';
import { protectPdf, fileBytes, pdfBlob, bigPdfWarning, PdfWasmError } from '@/lib/pdf-wasm';

const ACCENT = '#f59e0b';
const MAX = 500 * 1024 * 1024;

export function PdfProtectWeb() {
  const [file, setFile] = useState<File | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [owner, setOwner] = useState('');
  const [show, setShow] = useState(false);
  const [noPrint, setNoPrint] = useState(false);
  const [noCopy, setNoCopy] = useState(false);
  const [noEdit, setNoEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large for the browser (max 500 MB)'); return; }
    setFile(f); setResult(null); setError('');
  };

  const mismatch = pw2.length > 0 && pw !== pw2;
  const problem = !pw ? 'Enter a password' : pw.length > 127 ? 'Password is too long (max 127 characters)'
    : pw !== pw2 ? 'Passwords do not match' : owner && owner === pw ? 'The owner password must be different from the open password' : '';

  const run = async () => {
    if (!file || busy) return;
    if (problem) { toast.error(problem); return; }
    setBusy(true); setResult(null); setError('');
    try {
      const out = await protectPdf(await fileBytes(file), { password: pw, ownerPassword: owner, noPrint, noCopy, noEdit });
      setResult({ blob: pdfBlob(out), name: file.name.replace(/\.pdf$/i, '') + '_protected.pdf' });
      toast.success('PDF protected');
    } catch (e: any) {
      setError(e instanceof PdfWasmError ? e.message : e?.message || 'Could not protect the PDF');
    } finally {
      setBusy(false);
    }
  };

  const type = show ? 'text' : 'password';
  const check = (label: string, value: boolean, set: (v: boolean) => void) => (
    <label className="flex items-center gap-2 text-sm text-foreground/80 cursor-pointer">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} className="h-4 w-4" style={{ accentColor: ACCENT }} />
      {label}
    </label>
  );
  const warn = file ? bigPdfWarning(file.size) : null;

  return (
    <div className="space-y-5">
      <ToolHeader icon={Lock} color={ACCENT} title="Protect PDF" sub="Add a password with AES-256 encryption, and optionally block printing, copying or editing. Runs in your browser: the file never leaves your device." />

      <DropZone accept="application/pdf,.pdf" label="Upload a PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {warn && (
        <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" /><p>{warn}</p>
        </div>
      )}

      {file && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="ppw-pw">Password to open the PDF</label>
              <input id="ppw-pw" type={type} autoComplete="new-password" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="ppw-pw2">Confirm password</label>
              <input id="ppw-pw2" type={type} autoComplete="new-password" className={inputCls + (mismatch ? ' !border-red-500/60' : '')} value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Repeat password" />
            </div>
          </div>
          <button onClick={() => setShow(!show)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground/80">
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{show ? 'Hide passwords' : 'Show passwords'}
          </button>
          {mismatch && <p className="text-xs text-red-600">Passwords do not match</p>}

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Permissions (people who open it with the password)</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-5">
              {check('Block printing', noPrint, setNoPrint)}
              {check('Block copying text', noCopy, setNoCopy)}
              {check('Block editing', noEdit, setNoEdit)}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-muted-foreground" htmlFor="ppw-owner">Owner password (optional)</label>
            <input id="ppw-owner" type={type} autoComplete="new-password" className={inputCls} value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Leave empty for a random one" />
            <p className="text-xs text-muted-foreground">Lets you change the permissions later. If empty, a random one is used, so the restrictions can&apos;t be lifted.</p>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          <ActionButton onClick={run} busy={busy} busyText="Encrypting…" color={ACCENT} disabled={!pw || !pw2}>
            <Lock className="h-4 w-4" />Protect PDF
          </ActionButton>
          <p className="text-xs text-muted-foreground">Remember the password. There is no way to recover it. Permission limits are honoured by most PDF readers, but some tools ignore them. The first use downloads a small encryption engine (about 1 MB, then cached).</p>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-foreground truncate">{result.name}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />{formatBytes(result.blob.size)} · AES-256 · encrypted on your device</p>
          </div>
          <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
            <Download className="h-4 w-4" />Download
          </button>
        </div>
      )}
    </div>
  );
}
