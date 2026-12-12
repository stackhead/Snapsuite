'use client';

import { useState } from 'react';
import { FileOutput, Download, FileText, Presentation, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, Chips, downloadBlob, formatBytes, postForBlob } from './tool-ui';

const ACCENT = '#3b82f6';
const MAX = 200 * 1024 * 1024;

type Kind = 'word' | 'powerpoint' | 'excel';
const KINDS: Record<Kind, { label: string; exts: string[]; icon: any; hint: string }> = {
  word: { label: 'Word', exts: ['.doc', '.docx', '.odt', '.rtf', '.txt'], icon: FileText, hint: 'Word, OpenDocument text, RTF or plain text' },
  powerpoint: { label: 'PowerPoint', exts: ['.ppt', '.pptx', '.odp'], icon: Presentation, hint: 'PowerPoint or OpenDocument presentation, one slide per page' },
  excel: { label: 'Excel', exts: ['.xls', '.xlsx', '.ods', '.csv'], icon: FileSpreadsheet, hint: 'Excel, OpenDocument spreadsheet or CSV, each sheet in turn' },
};
const ALL_EXTS = Object.values(KINDS).flatMap((k) => k.exts);

const extOf = (name: string) => (name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
const kindOf = (name: string) => (Object.keys(KINDS) as Kind[]).find((k) => KINDS[k].exts.includes(extOf(name)));

export function OfficeToPdf() {
  const [kind, setKind] = useState<Kind>('word');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);

  const pick = (files: File[]) => {
    const f = files[0];
    const k = f && kindOf(f.name);
    if (!f || !k) { toast.error(`Choose a document: ${ALL_EXTS.join(' ')}`); return; }
    if (f.size > MAX) { toast.error('File is too large (max 200 MB)'); return; }
    setKind(k); setFile(f); setResult(null);
  };

  const run = async () => {
    if (!file) return;
    setBusy(true); setResult(null);
    try {
      const form = new FormData();
      form.append('op', 'office-to-pdf');
      form.append('file', file);
      const blob = await postForBlob('/api/pdf', form);
      setResult({ blob, name: file.name.replace(/\.[^.]+$/, '') + '.pdf' });
      toast.success('Converted to PDF');
    } catch (e: any) {
      toast.error(e.message || 'Conversion failed');
    } finally {
      setBusy(false);
    }
  };

  const K = KINDS[kind];
  return (
    <div className="space-y-5">
      <ToolHeader icon={FileOutput} color={ACCENT} title="Office to PDF" sub="Turn Word, PowerPoint and Excel files into PDF. Converted on the server with LibreOffice." />

      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Document type</label>
        <Chips value={kind} onChange={(v) => { setKind(v); if (file && kindOf(file.name) !== v) { setFile(null); setResult(null); } }} color={ACCENT}
          options={(Object.keys(KINDS) as Kind[]).map((k) => ({ v: k, label: KINDS[k].label }))} />
        <p className="text-xs text-muted-foreground">{K.hint} ({K.exts.join(' ')}). You can also drop any of the other types.</p>
      </div>

      <DropZone accept={K.exts.join(',')} label={`Upload a ${K.label} file`} color={ACCENT} onFiles={pick}>
        {file ? (
          <div className="flex items-center justify-center gap-2 text-sm text-foreground/80 py-2">
            <K.icon className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
            <span className="truncate">{file.name}</span>
            <span className="text-muted-foreground shrink-0">· {formatBytes(file.size)}</span>
          </div>
        ) : undefined}
      </DropZone>

      {file && (
        <ActionButton onClick={run} busy={busy} busyText="Converting…" color={ACCENT}>
          <FileOutput className="h-4 w-4" />Convert to PDF
        </ActionButton>
      )}

      {result && (
        <div className="rounded-xl border border-border bg-muted/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-foreground truncate">{result.name}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(result.blob.size)}</p>
          </div>
          <button onClick={() => downloadBlob(result.blob, result.name)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}>
            <Download className="h-4 w-4" />Download PDF
          </button>
        </div>
      )}

      <p className="text-xs text-muted-foreground">Fonts missing on the server are replaced with similar ones, so spacing can differ slightly from Office.</p>
    </div>
  );
}
