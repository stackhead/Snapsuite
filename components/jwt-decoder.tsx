'use client';

import { useMemo, useState } from 'react';
import { KeySquare, Copy, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, inputCls } from './tool-ui';

const ACCENT = '#ec4899';

const SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFsaSBLaGFuIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDB9.778-kuXfAPDidqsfQYLy0fw6Yd31lzUVrLYZFRy9zck';

function b64urlToBytes(s: string) {
  let b = s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]*=*$/.test(b)) throw new Error('contains characters that are not base64url');
  b = b.replace(/=+$/, '');
  if (b.length % 4 === 1) throw new Error('has an invalid length');
  b += '==='.slice((b.length + 3) % 4);
  const bin = atob(b);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodePart(s: string, name: string): { raw: string; json: unknown } {
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(b64urlToBytes(s));
  } catch (e) {
    throw new Error(`The ${name} ${(e as Error).message || 'is not valid base64url'}.`);
  }
  try {
    return { raw, json: JSON.parse(raw) };
  } catch {
    throw new Error(`The ${name} decoded, but it is not valid JSON.`);
  }
}

const TIME_CLAIMS: Record<string, string> = {
  exp: 'Expires',
  nbf: 'Not valid before',
  iat: 'Issued at',
  auth_time: 'Authenticated at',
};

function relative(ms: number) {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86400000 * 365, 'year'], [86400000 * 30, 'month'], [86400000, 'day'], [3600000, 'hour'], [60000, 'minute'], [1000, 'second']];
  for (const [size, name] of units) {
    if (abs >= size) {
      const v = Math.floor(abs / size);
      const t = `${v} ${name}${v > 1 ? 's' : ''}`;
      return diff < 0 ? `${t} ago` : `in ${t}`;
    }
  }
  return 'now';
}

interface Decoded { error: string; jwe: boolean; header: unknown; payload: unknown; sig: string }

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  const text = JSON.stringify(value, null, 2);
  return (
    <div className="rounded-lg border border-border bg-muted">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <p className="text-xs font-medium text-foreground/80">{label}</p>
        <button onClick={async () => { await navigator.clipboard.writeText(text); toast.success(`${label} copied`); }} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" />Copy</button>
      </div>
      <pre className="p-3 text-xs text-foreground/80 font-mono whitespace-pre-wrap break-all overflow-auto max-h-80">{text}</pre>
    </div>
  );
}

export function JwtDecoder() {
  const [token, setToken] = useState('');

  const result = useMemo((): Decoded | null => {
    const t = token.trim().replace(/^Bearer\s+/i, '');
    if (!t) return null;
    const parts = t.split('.');
    if (parts.length === 5) {
      try {
        const header = decodePart(parts[0], 'header');
        return { error: '', jwe: true, header: header.json, payload: null, sig: '' };
      } catch (e) {
        return { error: (e as Error).message, jwe: false, header: null, payload: null, sig: '' };
      }
    }
    if (parts.length !== 3) return { error: `A JWT has 3 parts separated by dots — this has ${parts.length}.`, jwe: false, header: null, payload: null, sig: '' };
    try {
      const header = decodePart(parts[0], 'header');
      const payload = decodePart(parts[1], 'payload');
      return { error: '', jwe: false, header: header.json, payload: payload.json, sig: parts[2] };
    } catch (e) {
      return { error: (e as Error).message, jwe: false, header: null, payload: null, sig: '' };
    }
  }, [token]);

  const now = Date.now();
  const payloadObj = result && !result.error && result.payload && typeof result.payload === 'object' ? (result.payload as Record<string, unknown>) : null;
  const headerObj = result && !result.error && result.header && typeof result.header === 'object' ? (result.header as Record<string, unknown>) : null;
  const times = payloadObj
    ? Object.keys(TIME_CLAIMS).filter((k) => typeof payloadObj[k] === 'number').map((k) => ({ k, ms: (payloadObj[k] as number) * 1000 }))
    : [];
  const exp = payloadObj && typeof payloadObj.exp === 'number' ? payloadObj.exp * 1000 : null;
  const nbf = payloadObj && typeof payloadObj.nbf === 'number' ? payloadObj.nbf * 1000 : null;
  const alg = headerObj && typeof headerObj.alg === 'string' ? headerObj.alg : '';

  return (
    <div className="space-y-5">
      <ToolHeader icon={KeySquare} color={ACCENT} title="JWT Decoder" sub="Read the header and payload of a JSON Web Token. Decoding happens only in your browser." />

      <div className="flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <p>This tool only <strong>decodes</strong> the token. It does <strong>NOT verify the signature</strong>, so anyone could have made or changed a token that looks fine here. Never trust its contents without verifying it on your server.</p>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="jwt-in" className="text-xs text-muted-foreground">Token</label>
          <div className="flex gap-3">
            <button onClick={() => setToken(SAMPLE)} className="text-xs text-muted-foreground hover:text-foreground">Try a sample</button>
            {token && <button onClick={() => setToken('')} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>}
          </div>
        </div>
        <textarea id="jwt-in" className={`${inputCls} min-h-[110px] font-mono break-all`} value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOi… (a leading “Bearer ” is fine)" spellCheck={false} />
      </div>

      {result?.error && <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{result.error}</p>}

      {result && !result.error && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {alg && <span className="px-2 py-1 rounded-md text-xs bg-muted text-foreground/80">alg: {alg}</span>}
            {alg.toLowerCase() === 'none' && <span className="px-2 py-1 rounded-md text-xs bg-red-500/20 text-red-700">Unsigned token (alg “none”)</span>}
            {result.jwe && <span className="px-2 py-1 rounded-md text-xs bg-blue-500/20 text-blue-700">Encrypted (JWE) — payload can’t be read without the key</span>}
            {exp !== null && (exp < now
              ? <span className="px-2 py-1 rounded-md text-xs font-semibold bg-red-500/20 text-red-700">Expired</span>
              : <span className="px-2 py-1 rounded-md text-xs font-semibold bg-green-500/20 text-green-700">Not expired</span>)}
            {nbf !== null && nbf > now && <span className="px-2 py-1 rounded-md text-xs bg-amber-500/20 text-amber-700">Not valid yet</span>}
            {payloadObj && exp === null && !result.jwe && <span className="px-2 py-1 rounded-md text-xs bg-muted text-muted-foreground">No expiry (exp) claim</span>}
          </div>

          {times.length > 0 && (
            <div className="rounded-lg border border-border divide-y divide-border">
              {times.map(({ k, ms }) => (
                <div key={k} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">{TIME_CLAIMS[k]} <code className="text-xs text-muted-foreground">({k})</code></span>
                  <span className="text-foreground/80 text-right">
                    {isFinite(ms) && Math.abs(ms) < 8.64e15 ? <>{new Date(ms).toLocaleString()} <span className="text-muted-foreground text-xs">· {relative(ms)}</span></> : 'invalid date'}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <JsonBlock label="Header" value={result.header} />
            {!result.jwe && <JsonBlock label="Payload" value={result.payload} />}
          </div>

          {!result.jwe && (
            <div className="rounded-lg border border-border bg-muted p-3">
              <p className="text-xs text-muted-foreground mb-1">Signature (not checked)</p>
              <p className="text-xs text-muted-foreground font-mono break-all">{result.sig || '(empty)'}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
