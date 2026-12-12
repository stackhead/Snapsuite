'use client';

import { useState } from 'react';
import { FileLock2, Eye, EyeOff, X, TriangleAlert, ShieldCheck } from 'lucide-react';
import { ToolHeader, Chips, ActionButton, DropZone, inputCls, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = '#10b981';

// File format (all big-endian):
//   "SNAPENC" (7 bytes) | version (1) = 1 | iterations (4, uint32) | salt (16) | iv (12) | AES-GCM ciphertext + 16-byte tag
const MAGIC = [0x53, 0x4e, 0x41, 0x50, 0x45, 0x4e, 0x43]; // "SNAPENC"
const VERSION = 1;
const ITERATIONS = 600000; // OWASP 2023 recommendation for PBKDF2-HMAC-SHA256 (minimum allowed: 310000)
const MIN_ITERATIONS = 310000;
const MAX_ITERATIONS = 10000000;
const HEADER_LEN = MAGIC.length + 1 + 4 + 16 + 12;

/** An error whose message is safe and helpful to show to the user. */
function friendly(message: string) {
  const e = new Error(message);
  e.name = 'FriendlyError';
  return e;
}
const isFriendly = (e: unknown): e is Error => e instanceof Error && e.name === 'FriendlyError';

async function deriveKey(password: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptBytes(data: ArrayBuffer, password: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array(HEADER_LEN);
  header.set(MAGIC, 0);
  header[MAGIC.length] = VERSION;
  new DataView(header.buffer).setUint32(MAGIC.length + 1, ITERATIONS, false);
  header.set(salt, MAGIC.length + 5);
  header.set(iv, MAGIC.length + 21);
  const key = await deriveKey(password, salt, ITERATIONS);
  // The header is authenticated as additional data, so tampering with it is detected.
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, data));
  const out = new Uint8Array(HEADER_LEN + ct.length);
  out.set(header, 0);
  out.set(ct, HEADER_LEN);
  return out;
}

async function decryptBytes(data: ArrayBuffer, password: string): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(data);
  if (bytes.length < HEADER_LEN + 16 || MAGIC.some((m, i) => bytes[i] !== m)) {
    throw friendly('This file was not encrypted with Snapsuite (the header is missing).');
  }
  const version = bytes[MAGIC.length];
  if (version !== VERSION) throw friendly(`This file uses format version ${version}, which this tool does not support.`);
  const header = bytes.slice(0, HEADER_LEN);
  const iterations = new DataView(header.buffer).getUint32(MAGIC.length + 1, false);
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw friendly('The file header is damaged.');
  const salt = header.slice(MAGIC.length + 5, MAGIC.length + 21);
  const iv = header.slice(MAGIC.length + 21, HEADER_LEN);
  const key = await deriveKey(password, salt, iterations);
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header }, key, bytes.subarray(HEADER_LEN));
  } catch {
    throw friendly('Wrong password, or the file has been changed or damaged.');
  }
}

type Mode = 'encrypt' | 'decrypt';

function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (p.length >= 16) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  if (s <= 2) return { label: 'Weak', color: '#ef4444', pct: 25 };
  if (s <= 3) return { label: 'Fair', color: '#f59e0b', pct: 50 };
  if (s <= 4) return { label: 'Good', color: '#84cc16', pct: 75 };
  return { label: 'Strong', color: '#22c55e', pct: 100 };
}

export function FileEncrypt() {
  const [mode, setMode] = useState<Mode>('encrypt');
  const [file, setFile] = useState<File | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const pick = (f: File) => {
    setFile(f); setError(''); setDone('');
    if (f.name.toLowerCase().endsWith('.snapenc')) setMode('decrypt');
  };

  const mismatch = mode === 'encrypt' && pw2.length > 0 && pw !== pw2;
  const canRun = !!file && pw.length > 0 && (mode === 'decrypt' || (pw === pw2 && pw.length >= 8));
  const st = strength(pw);

  const run = async () => {
    if (!file || !canRun) return;
    setBusy(true); setError(''); setDone('');
    try {
      if (!globalThis.crypto?.subtle) throw friendly('Encryption needs a secure (https) page.');
      const data = await file.arrayBuffer();
      if (mode === 'encrypt') {
        const out = await encryptBytes(data, pw);
        const name = `${file.name}.snapenc`;
        downloadBlob(new Blob([out], { type: 'application/octet-stream' }), name);
        setDone(`Encrypted → ${name} (${formatBytes(out.length)})`);
      } else {
        const out = await decryptBytes(data, pw);
        const name = file.name.replace(/\.snapenc$/i, '') || 'decrypted-file';
        downloadBlob(new Blob([out]), name === file.name ? `decrypted-${name}` : name);
        setDone(`Decrypted → ${name} (${formatBytes(out.byteLength)})`);
      }
    } catch (e) {
      setError(isFriendly(e) ? e.message : 'Something went wrong. The file may be too large for your browser’s memory.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileLock2} color={ACCENT} title="File Encrypt" sub="Lock any file with a password (AES-256-GCM). Everything happens on your device — nothing is uploaded." />

      <Chips<Mode> value={mode} onChange={(m) => { setMode(m); setError(''); setDone(''); }} color={ACCENT} options={[{ v: 'encrypt', label: 'Encrypt' }, { v: 'decrypt', label: 'Decrypt' }]} />

      {file ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <div className="min-w-0"><p className="text-sm text-foreground truncate">{file.name}</p><p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p></div>
          <button onClick={() => { setFile(null); setDone(''); setError(''); }} aria-label="Remove file" className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <DropZone accept={mode === 'decrypt' ? '.snapenc,application/octet-stream' : '*/*'} onFiles={(f) => pick(f[0])} label={mode === 'encrypt' ? 'Choose a file to encrypt' : 'Choose a .snapenc file to decrypt'} color={ACCENT} />
      )}

      <div className="space-y-2">
        <label htmlFor="fe-pw" className="block text-xs text-muted-foreground">Password</label>
        <div className="relative">
          <input id="fe-pw" type={show ? 'text' : 'password'} className={`${inputCls} pr-10`} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'encrypt' ? 'new-password' : 'current-password'} onKeyDown={(e) => e.key === 'Enter' && run()} />
          <button onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
        </div>
        {mode === 'encrypt' && (
          <>
            {pw && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded bg-muted overflow-hidden"><div className="h-full" style={{ width: `${st.pct}%`, backgroundColor: st.color }} /></div>
                <span className="text-[11px]" style={{ color: st.color }}>{st.label}</span>
              </div>
            )}
            {pw && pw.length < 8 && <p className="text-[11px] text-amber-600">Use at least 8 characters (a short sentence is best).</p>}
            <label htmlFor="fe-pw2" className="block text-xs text-muted-foreground pt-1">Repeat password</label>
            <input id="fe-pw2" type={show ? 'text' : 'password'} className={`${inputCls} ${mismatch ? 'border-red-400/50' : ''}`} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" onKeyDown={(e) => e.key === 'Enter' && run()} />
            {mismatch && <p className="text-[11px] text-red-600">Passwords don’t match.</p>}
          </>
        )}
      </div>

      {mode === 'encrypt' && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <p><strong>If you forget this password, the file cannot be recovered</strong> — not by us, not by anyone. Save it in a password manager.</p>
        </div>
      )}

      <ActionButton onClick={run} busy={busy} busyText={mode === 'encrypt' ? 'Encrypting…' : 'Decrypting…'} disabled={!canRun} color={ACCENT}>
        {mode === 'encrypt' ? 'Encrypt & download' : 'Decrypt & download'}
      </ActionButton>

      {error && <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2" role="alert">{error}</p>}
      {done && <p className="flex items-center gap-2 text-xs text-green-700 bg-green-400/10 border border-green-400/20 rounded-lg px-3 py-2"><ShieldCheck className="h-4 w-4" />{done}</p>}

      <p className="text-[11px] text-muted-foreground">Key: PBKDF2-SHA256 with {ITERATIONS.toLocaleString()} rounds and a random salt → AES-256-GCM with a random IV. Encrypted files end in .snapenc and can only be opened here with the same password.</p>
    </div>
  );
}
