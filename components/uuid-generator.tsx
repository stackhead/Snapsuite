'use client';

import { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Copy, Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, Chips, inputCls, downloadBlob } from './tool-ui';

const ACCENT = '#8b5cf6';

type Kind = 'v4' | 'v7' | 'short';
type Alphabet = 'urlsafe' | 'alnum' | 'hex' | 'digits';

const ALPHABETS: Record<Alphabet, string> = {
  urlsafe: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',
  alnum: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  hex: '0123456789abcdef',
  digits: '0123456789',
};

function rand(n: number) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

function hex(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

function formatUuid(bytes: Uint8Array) {
  const h = hex(bytes);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function uuidV4() {
  const b = rand(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return formatUuid(b);
}

// RFC 9562 UUIDv7: 48-bit unix ms | ver(4)=7 | rand_a(12) | var(2)=10 | rand_b(62).
// Within the same millisecond rand_a is used as a counter so a bulk batch sorts in creation order.
let v7LastMs = -1;
let v7Seq = 0;
function uuidV7() {
  let ms = Date.now();
  if (ms <= v7LastMs) {
    ms = v7LastMs;
    v7Seq++;
    if (v7Seq > 0xfff) { ms++; v7Seq = rand(2)[0] & 0x7f; }
  } else {
    v7Seq = ((rand(2)[0] << 4) | (rand(1)[0] & 0x0f)) & 0x7ff; // leave headroom for incrementing
  }
  v7LastMs = ms;
  const b = rand(16);
  // 48-bit timestamp, big-endian (split to stay within 32-bit bitwise ops)
  const hi = Math.floor(ms / 0x100000000);
  const lo = ms >>> 0;
  b[0] = (hi >>> 8) & 0xff;
  b[1] = hi & 0xff;
  b[2] = (lo >>> 24) & 0xff;
  b[3] = (lo >>> 16) & 0xff;
  b[4] = (lo >>> 8) & 0xff;
  b[5] = lo & 0xff;
  b[6] = 0x70 | ((v7Seq >>> 8) & 0x0f);
  b[7] = v7Seq & 0xff;
  b[8] = (b[8] & 0x3f) | 0x80;
  return formatUuid(b);
}

function shortId(len: number, alphabet: string) {
  // Rejection sampling to avoid modulo bias
  const n = alphabet.length;
  let mask = 1;
  while (mask < n) mask = (mask << 1) | 1;
  let out = '';
  while (out.length < len) {
    const b = rand(Math.ceil(len * 1.6) + 4);
    for (let i = 0; i < b.length && out.length < len; i++) {
      const v = b[i] & mask;
      if (v < n) out += alphabet[v];
    }
  }
  return out;
}

function v7Time(id: string) {
  const h = id.replace(/-/g, '').slice(0, 12);
  return new Date(parseInt(h, 16));
}

export function UuidGenerator() {
  const [kind, setKind] = useState<Kind>('v4');
  const [count, setCount] = useState(10);
  const [upper, setUpper] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [len, setLen] = useState(21);
  const [alpha, setAlpha] = useState<Alphabet>('urlsafe');
  const [ids, setIds] = useState<string[]>([]);

  const n = Math.min(500, Math.max(1, Math.floor(count) || 1));
  const L = Math.min(128, Math.max(4, Math.floor(len) || 4));

  const generate = useCallback(() => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      let id = kind === 'v4' ? uuidV4() : kind === 'v7' ? uuidV7() : shortId(L, ALPHABETS[alpha]);
      if (kind !== 'short') {
        if (!hyphens) id = id.replace(/-/g, '');
        if (upper) id = id.toUpperCase();
      }
      out.push(id);
    }
    setIds(out);
  }, [kind, n, L, alpha, hyphens, upper]);

  useEffect(() => { generate(); }, [generate]);

  const text = ids.join('\n');
  const copyAll = async () => { await navigator.clipboard.writeText(text); toast.success(`Copied ${ids.length} ID${ids.length > 1 ? 's' : ''}`); };
  const copyOne = async (s: string) => { await navigator.clipboard.writeText(s); toast.success('Copied'); };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Fingerprint} color={ACCENT} title="UUID Generator" sub="Bulk UUID v4, time-ordered UUID v7 and short random IDs. Made with your browser's secure random generator." />

      <Chips<Kind> value={kind} onChange={setKind} color={ACCENT} options={[
        { v: 'v4', label: 'UUID v4 (random)' }, { v: 'v7', label: 'UUID v7 (time-ordered)' }, { v: 'short', label: 'Short ID' },
      ]} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="uuid-count" className="block text-xs text-muted-foreground mb-1">How many (1–500)</label>
          <input id="uuid-count" type="number" min={1} max={500} className={inputCls} value={count} onChange={(e) => setCount(Number(e.target.value))} />
        </div>
        {kind === 'short' ? (
          <>
            <div>
              <label htmlFor="uuid-len" className="block text-xs text-muted-foreground mb-1">Length</label>
              <input id="uuid-len" type="number" min={4} max={128} className={inputCls} value={len} onChange={(e) => setLen(Number(e.target.value))} />
            </div>
            <div className="col-span-2">
              <label htmlFor="uuid-alpha" className="block text-xs text-muted-foreground mb-1">Characters</label>
              <select id="uuid-alpha" className={inputCls} value={alpha} onChange={(e) => setAlpha(e.target.value as Alphabet)}>
                <option value="urlsafe">URL-safe (A–Z a–z 0–9 _ -)</option>
                <option value="alnum">Letters + numbers</option>
                <option value="hex">Hex (0–9 a–f)</option>
                <option value="digits">Numbers only</option>
              </select>
            </div>
          </>
        ) : (
          <div className="col-span-1 sm:col-span-3 flex flex-wrap gap-4 pb-2">
            <label className="flex items-center gap-2 text-sm text-foreground/80"><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />Uppercase</label>
            <label className="flex items-center gap-2 text-sm text-foreground/80"><input type="checkbox" checked={hyphens} onChange={(e) => setHyphens(e.target.checked)} />Hyphens</label>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={generate} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}><RefreshCw className="h-4 w-4" />Generate</button>
        <button onClick={copyAll} disabled={!ids.length} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted disabled:opacity-40"><Copy className="h-4 w-4" />Copy all</button>
        <button onClick={() => downloadBlob(new Blob([text + '\n'], { type: 'text/plain' }), `ids-${kind}-${ids.length}.txt`)} disabled={!ids.length} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted disabled:opacity-40"><Download className="h-4 w-4" />.txt</button>
      </div>

      {kind === 'v7' && ids[0] && (
        <p className="text-xs text-muted-foreground">v7 IDs start with the creation time ({v7Time(ids[0]).toLocaleString()}), so they sort in the order they were made.</p>
      )}

      <ul className="rounded-lg border border-border bg-muted divide-y divide-border max-h-[420px] overflow-auto" aria-label="Generated IDs">
        {ids.map((id, i) => (
          <li key={i} className="flex items-center gap-2 px-3 py-1.5">
            <span className="text-[10px] text-muted-foreground/80 w-7 shrink-0 text-right">{i + 1}</span>
            <code className="text-xs sm:text-sm text-foreground/80 font-mono break-all flex-1">{id}</code>
            <button onClick={() => copyOne(id)} aria-label={`Copy ID ${i + 1}`} className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"><Copy className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
