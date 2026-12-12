'use client';

import { useEffect, useState } from 'react';
import { Hash, Copy, ArrowUpDown, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, Chips, inputCls, DropZone, formatBytes } from './tool-ui';

const ACCENT = '#0ea5e9';

type Tab = 'url' | 'html' | 'hash';
type Dir = 'encode' | 'decode';
const ALGOS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
type Algo = typeof ALGOS[number];

function urlEncode(s: string, whole: boolean) {
  return whole ? encodeURI(s) : encodeURIComponent(s);
}

function urlDecode(s: string, plusSpace: boolean) {
  return decodeURIComponent(plusSpace ? s.replace(/\+/g, ' ') : s);
}

function htmlEncode(s: string, allNonAscii: boolean) {
  let out = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  if (allNonAscii) {
    out = out.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\x00-\x7E]/g, (ch) => `&#${ch.codePointAt(0)};`);
  }
  return out;
}

function htmlDecode(s: string) {
  // A <textarea> parses its content as plain text (RCDATA): entities are decoded but no tags or scripts are created.
  const ta = document.createElement('textarea');
  ta.innerHTML = s;
  return ta.value;
}

function toHex(buf: ArrayBuffer) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  return (
    <button disabled={!text} onClick={async () => { await navigator.clipboard.writeText(text); toast.success('Copied'); }} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-30"><Copy className="h-3.5 w-3.5" />{label}</button>
  );
}

function Converter({ tab }: { tab: 'url' | 'html' }) {
  const [dir, setDir] = useState<Dir>('encode');
  const [input, setInput] = useState('');
  const [whole, setWhole] = useState(false);
  const [plus, setPlus] = useState(true);
  const [allNonAscii, setAllNonAscii] = useState(false);

  let output = '', error = '';
  try {
    if (tab === 'url') output = dir === 'encode' ? urlEncode(input, whole) : urlDecode(input, plus);
    else output = dir === 'encode' ? htmlEncode(input, allNonAscii) : htmlDecode(input);
  } catch {
    error = 'This text has a broken % sequence, so it can’t be decoded.';
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Chips<Dir> value={dir} onChange={setDir} color={ACCENT} options={[{ v: 'encode', label: 'Encode' }, { v: 'decode', label: 'Decode' }]} />
        {tab === 'url' && dir === 'encode' && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />Whole URL (keep : / ? &amp; =)</label>}
        {tab === 'url' && dir === 'decode' && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={plus} onChange={(e) => setPlus(e.target.checked)} />Treat + as space</label>}
        {tab === 'html' && dir === 'encode' && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={allNonAscii} onChange={(e) => setAllNonAscii(e.target.checked)} />Also encode non-ASCII (é, ۔, emoji)</label>}
      </div>
      <div>
        <label htmlFor={`he-in-${tab}`} className="block text-xs text-muted-foreground mb-1">Input</label>
        <textarea id={`he-in-${tab}`} className={`${inputCls} min-h-[110px] font-mono`} value={input} onChange={(e) => setInput(e.target.value)} placeholder={tab === 'url' ? (dir === 'encode' ? 'name=Ali Khan & city=Lahore' : 'name%3DAli%20Khan') : (dir === 'encode' ? '<a href="x">Tom & Jerry</a>' : '&lt;b&gt;Tom &amp; Jerry&lt;/b&gt;')} spellCheck={false} />
      </div>
      {error && <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</p>}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-muted-foreground">Output</span>
          <div className="flex gap-3">
            <button disabled={!output} onClick={() => { setInput(output); setDir(dir === 'encode' ? 'decode' : 'encode'); }} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUpDown className="h-3.5 w-3.5" />Use as input</button>
            <CopyBtn text={output} />
          </div>
        </div>
        <textarea readOnly aria-label="Output" className={`${inputCls} min-h-[110px] font-mono`} value={output} />
      </div>
    </div>
  );
}

function Hasher() {
  const [source, setSource] = useState<'text' | 'file'>('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [upper, setUpper] = useState(false);
  const [expected, setExpected] = useState('');
  const [hashes, setHashes] = useState<Partial<Record<Algo, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setError('');
      if (source === 'file' && !file) { setHashes({}); return; }
      setBusy(true);
      try {
        const data: ArrayBuffer = source === 'text' ? new TextEncoder().encode(text).buffer as ArrayBuffer : await (file as File).arrayBuffer();
        const out: Partial<Record<Algo, string>> = {};
        for (const a of ALGOS) out[a] = toHex(await crypto.subtle.digest(a, data));
        if (!cancelled) setHashes(out);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error && /secure/i.test(e.message) ? 'Hashing needs a secure (https) page.' : 'Could not hash this input. The file may be too large for your browser’s memory.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    };
    const t = setTimeout(run, source === 'text' ? 150 : 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [source, text, file]);

  const exp = expected.trim().toLowerCase().replace(/\s/g, '');
  const match = exp ? ALGOS.find((a) => hashes[a] === exp) : undefined;

  return (
    <div className="space-y-3">
      <Chips<'text' | 'file'> value={source} onChange={setSource} color={ACCENT} options={[{ v: 'text', label: 'Text' }, { v: 'file', label: 'File' }]} />
      {source === 'text' ? (
        <div>
          <label htmlFor="he-hash-in" className="block text-xs text-muted-foreground mb-1">Text (UTF-8)</label>
          <textarea id="he-hash-in" className={`${inputCls} min-h-[100px] font-mono`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste text to hash…" spellCheck={false} />
        </div>
      ) : file ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <div className="min-w-0"><p className="text-sm text-foreground truncate">{file.name}</p><p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p></div>
          <button onClick={() => setFile(null)} aria-label="Remove file" className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <DropZone accept="*/*" onFiles={(f) => setFile(f[0])} label="Choose any file to hash (stays on your device)" color={ACCENT} />
      )}

      <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />Uppercase hex</label>

      {error && <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</p>}

      <div className={`rounded-lg border border-border divide-y divide-border ${busy ? 'opacity-60' : ''}`} aria-busy={busy}>
        {ALGOS.map((a) => {
          const h = hashes[a] ? (upper ? hashes[a]!.toUpperCase() : hashes[a]!) : '';
          return (
            <div key={a} className={`px-3 py-2 ${match === a ? 'bg-green-500/10' : ''}`}>
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-medium text-foreground/80">{a}{a === 'SHA-1' && <span className="text-muted-foreground/80 font-normal"> · not for security</span>}</span>
                <CopyBtn text={h} />
              </div>
              <code className="block text-xs text-foreground/80 font-mono break-all">{h || (busy ? 'Hashing…' : '—')}</code>
            </div>
          );
        })}
      </div>

      <div>
        <label htmlFor="he-expected" className="block text-xs text-muted-foreground mb-1">Compare with a hash (optional)</label>
        <input id="he-expected" className={`${inputCls} font-mono`} value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste the checksum from the download page" spellCheck={false} />
        {exp && (match
          ? <p className="text-xs text-green-600 mt-1">Match — {match} is identical.</p>
          : <p className="text-xs text-red-600 mt-1">No match with any of the hashes above.</p>)}
      </div>
    </div>
  );
}

export function HashEncode() {
  const [tab, setTab] = useState<Tab>('url');
  return (
    <div className="space-y-5">
      <ToolHeader icon={Hash} color={ACCENT} title="Hash & Encode" sub="URL and HTML entity encode/decode, plus SHA hashes of text or files — all in your browser." />
      <Chips<Tab> value={tab} onChange={setTab} color={ACCENT} options={[{ v: 'url', label: 'URL encode' }, { v: 'html', label: 'HTML entities' }, { v: 'hash', label: 'SHA hash' }]} />
      {tab === 'hash' ? <Hasher /> : <Converter key={tab} tab={tab} />}
    </div>
  );
}
