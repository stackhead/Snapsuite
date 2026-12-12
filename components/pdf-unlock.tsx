'use client';

import { useState } from 'react';
import { LockOpen, Download, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, inputCls, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#10b981';
const MAX = 200 * 1024 * 1024;

export function PdfUnlock() {
  const [file, setFile] = useState<File | null>(null);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

  const pick = (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) { toast.error('Please choose a PDF file'); return; }
    if (f.size > MAX) { toast.error('File is too large (max 200 MB)'); return; }
    setFile(f); setResult(null); setError('');
  };

  const run = async () => {
    if (!file || busy) return;
    setBusy(true); setResult(null); setError('');
    try {
      const form = new FormData();
      form.append('op', 'unlock');
      form.append('file', file);
      form.append('password', pw);
      const blob = await postForBlob('/api/pdf', form);
      setResult({ blob, name: file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf' });
      toast.success('Password removed');
    } catch (e: any) {
      setError(e.message || 'Could not unlock the PDF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={LockOpen} color={ACCENT} title="Unlock PDF" sub="Remove the password and restrictions from a PDF you know the password for." />

      <DropZone accept="application/pdf,.pdf" label="Upload a protected PDF" color={ACCENT} onFiles={pick}>
        {file ? <p className="text-sm text-foreground/80 py-2 truncate">{file.name} · {formatBytes(file.size)} (click to change)</p> : undefined}
      </DropZone>

      {file && (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground" htmlFor="pu-pw">PDF password</label>
            <div className="flex gap-2">
              <input
                id="pu-pw" type={show ? 'text' : 'password'} autoComplete="off" className={inputCls} value={pw}
                onChange={(e) => { setPw(e.target.value); setError(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') run(); }}
                placeholder="Password"
              />
              <button onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="px-3 rounded-lg bg-muted text-foreground/80 hover:bg-muted">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">If the PDF opens without a password but blocks printing or copying, leave this empty.</p>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <ActionButton onClick={run} busy={busy} busyText="Unlocking…" color={ACCENT}>
            <LockOpen className="h-4 w-4" />Unlock PDF
          </ActionButton>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-foreground truncate">{result.name}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)} · no password</p>
          </div>
          <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
            <Download className="h-4 w-4" />Download
          </button>
        </div>
      )}
    </div>
  );
}
