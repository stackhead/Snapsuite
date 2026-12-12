'use client';

import { useEffect, useMemo, useState } from 'react';
import { Clock3, Copy, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, Chips, inputCls } from './tool-ui';

const ACCENT = '#14b8a6';

type Tab = 'unix' | 'zones' | 'diff';

const COMMON_ZONES = [
  'UTC', 'Asia/Karachi', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Istanbul', 'Europe/Moscow', 'Africa/Cairo', 'Africa/Lagos',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Toronto', 'America/Sao_Paulo',
  'Australia/Sydney', 'Pacific/Auckland',
];

function allZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    const list = fn ? fn('timeZone') : [];
    const set: Record<string, true> = {};
    COMMON_ZONES.concat(list).forEach((z) => { set[z] = true; });
    return Object.keys(set);
  } catch {
    return COMMON_ZONES;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock parts of an instant in a given IANA zone. */
function zoneParts(ms: number, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o: Record<string, number> = {};
  f.formatToParts(new Date(ms)).forEach((p) => { if (p.type !== 'literal') o[p.type] = parseInt(p.value, 10); });
  return { y: o.year, mo: o.month, d: o.day, h: o.hour === 24 ? 0 : o.hour, mi: o.minute, s: o.second };
}

/** Offset of `tz` from UTC at instant `ms`, in minutes. */
function offsetMinutes(ms: number, tz: string) {
  const p = zoneParts(ms, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** Instant for a wall-clock time ("YYYY-MM-DDTHH:mm") in zone `tz`. */
function zonedToUtc(local: string, tz: string): number | null {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ms = guess - offsetMinutes(guess, tz) * 60000;
  ms = guess - offsetMinutes(ms, tz) * 60000; // second pass settles DST edges
  return ms;
}

function fmtOffset(min: number) {
  const sign = min < 0 ? '−' : '+';
  const a = Math.abs(min);
  return `UTC${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

function fmtIn(ms: number, tz: string) {
  return new Intl.DateTimeFormat(undefined, { timeZone: tz, weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(ms));
}

function toLocalInput(ms: number, tz?: string) {
  if (tz) { const p = zoneParts(ms, tz); return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`; }
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function relative(ms: number, now: number) {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const units: [number, string][] = [[31557600000, 'year'], [2629800000, 'month'], [86400000, 'day'], [3600000, 'hour'], [60000, 'minute'], [1000, 'second']];
  for (const [size, name] of units) {
    if (abs >= size) {
      const v = Math.floor(abs / size);
      return diff < 0 ? `${v} ${name}${v > 1 ? 's' : ''} ago` : `in ${v} ${name}${v > 1 ? 's' : ''}`;
    }
  }
  return 'just now';
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <span className="flex items-center gap-2 min-w-0">
        <code className="text-xs sm:text-sm text-foreground/80 font-mono break-all text-right">{value}</code>
        <button onClick={async () => { await navigator.clipboard.writeText(value); toast.success('Copied'); }} aria-label={`Copy ${label}`} className="p-1 rounded text-muted-foreground hover:text-foreground shrink-0"><Copy className="h-3.5 w-3.5" /></button>
      </span>
    </div>
  );
}

function UnixTab({ now }: { now: number }) {
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<'auto' | 's' | 'ms'>('auto');
  const [dateStr, setDateStr] = useState(() => toLocalInput(Date.now()));

  const parsed = useMemo(() => {
    const t = input.trim();
    if (!/^-?\d+(\.\d+)?$/.test(t)) return { error: t ? 'Enter a number of seconds or milliseconds.' : '', ms: null as number | null, guessed: '' };
    const n = parseFloat(t);
    const isMs = unit === 'ms' || (unit === 'auto' && Math.abs(n) >= 1e11);
    const ms = isMs ? n : n * 1000;
    if (!isFinite(ms) || Math.abs(ms) > 8.64e15) return { error: 'That timestamp is outside the range of valid dates.', ms: null, guessed: '' };
    return { error: '', ms, guessed: unit === 'auto' ? (isMs ? 'milliseconds' : 'seconds') : '' };
  }, [input, unit]);

  const fromDate = useMemo(() => {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d.getTime();
  }, [dateStr]);

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Now</span>
        <code className="text-sm font-mono text-foreground">{Math.floor(now / 1000)}</code>
        <button onClick={() => setInput(String(Math.floor(Date.now() / 1000)))} className="text-xs text-muted-foreground hover:text-foreground">Use now</button>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground/80">Timestamp → date</h3>
        <div className="flex flex-col sm:flex-row gap-2">
          <input aria-label="Unix timestamp" className={`${inputCls} font-mono`} value={input} onChange={(e) => setInput(e.target.value)} inputMode="numeric" placeholder="1700000000" />
          <Chips<'auto' | 's' | 'ms'> value={unit} onChange={setUnit} color={ACCENT} options={[{ v: 'auto', label: 'Auto' }, { v: 's', label: 'Seconds' }, { v: 'ms', label: 'Milliseconds' }]} />
        </div>
        {parsed.error && <p className="text-xs text-red-600">{parsed.error}</p>}
        {parsed.ms !== null && (
          <div className="rounded-lg border border-border divide-y divide-border">
            {parsed.guessed && <p className="px-3 py-1.5 text-[11px] text-muted-foreground">Read as {parsed.guessed}</p>}
            <Row label="Your time" value={fmtIn(parsed.ms, Intl.DateTimeFormat().resolvedOptions().timeZone)} />
            <Row label="UTC" value={new Date(parsed.ms).toUTCString()} />
            <Row label="ISO 8601" value={new Date(parsed.ms).toISOString()} />
            <Row label="Relative" value={relative(parsed.ms, now)} />
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground/80">Date → timestamp <span className="text-xs text-muted-foreground font-normal">(your local time)</span></h3>
        <input aria-label="Date and time" type="datetime-local" step={1} className={inputCls} value={dateStr} onChange={(e) => setDateStr(e.target.value)} style={{ colorScheme: 'dark' }} />
        {fromDate !== null && (
          <div className="rounded-lg border border-border divide-y divide-border">
            <Row label="Seconds" value={String(Math.floor(fromDate / 1000))} />
            <Row label="Milliseconds" value={String(fromDate)} />
            <Row label="ISO 8601 (UTC)" value={new Date(fromDate).toISOString()} />
          </div>
        )}
      </section>
    </div>
  );
}

function ZonesTab({ now }: { now: number }) {
  const zones = useMemo(allZones, []);
  const localTz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const [fromTz, setFromTz] = useState(localTz);
  const [when, setWhen] = useState(() => toLocalInput(Date.now(), localTz));
  const [targets, setTargets] = useState<string[]>(() => ['Asia/Karachi', 'UTC', 'Europe/London', 'America/New_York'].filter((z) => z !== localTz));
  const [adding, setAdding] = useState('');

  const instant = zonedToUtc(when, fromTz);
  const list = [fromTz].concat(targets.filter((z) => z !== fromTz));

  return (
    <div className="space-y-4">
      <datalist id="tt-zones">{zones.map((z) => <option key={z} value={z} />)}</datalist>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="tt-when" className="block text-xs text-muted-foreground mb-1">Date & time</label>
          <input id="tt-when" type="datetime-local" className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} style={{ colorScheme: 'dark' }} />
        </div>
        <div>
          <label htmlFor="tt-from" className="block text-xs text-muted-foreground mb-1">In time zone</label>
          <select id="tt-from" className={inputCls} value={fromTz} onChange={(e) => setFromTz(e.target.value)}>
            {zones.indexOf(fromTz) < 0 && <option value={fromTz}>{fromTz}</option>}
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </select>
        </div>
      </div>
      <button onClick={() => setWhen(toLocalInput(Date.now(), fromTz))} className="text-xs text-muted-foreground hover:text-foreground">Set to now</button>

      {instant === null ? (
        <p className="text-xs text-muted-foreground">Pick a date and time.</p>
      ) : (
        <ul className="rounded-lg border border-border divide-y divide-border">
          {list.map((z, i) => {
            const p = zoneParts(instant, z);
            const off = offsetMinutes(instant, z);
            const src = zoneParts(instant, fromTz);
            const dayDiff = Math.round((Date.UTC(p.y, p.mo - 1, p.d) - Date.UTC(src.y, src.mo - 1, src.d)) / 86400000);
            return (
              <li key={z} className={`flex items-center justify-between gap-2 px-3 py-2 ${i === 0 ? 'bg-muted/50' : ''}`}>
                <div className="min-w-0">
                  <p className="text-sm text-foreground truncate">{z.replace(/_/g, ' ')}{z === localTz && <span className="text-[10px] text-muted-foreground"> · you</span>}</p>
                  <p className="text-[11px] text-muted-foreground">{fmtOffset(off)}</p>
                </div>
                <div className="text-right">
                  <p className="text-base font-mono text-foreground">{pad(p.h)}:{pad(p.mi)}{dayDiff !== 0 && <span className="text-[11px] text-amber-700 ml-1">{dayDiff > 0 ? `+${dayDiff}` : dayDiff} day</span>}</p>
                  <p className="text-[11px] text-muted-foreground">{new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(instant))}</p>
                </div>
                {i > 0 && <button onClick={() => setTargets(targets.filter((t) => t !== z))} aria-label={`Remove ${z}`} className="p-1 rounded text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-2">
        <input aria-label="Add a time zone" list="tt-zones" className={inputCls} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Add a zone, e.g. Asia/Karachi" />
        <button
          onClick={() => {
            const z = zones.find((x) => x.toLowerCase() === adding.trim().toLowerCase()) || zones.find((x) => x.toLowerCase().includes(adding.trim().toLowerCase().replace(/\s+/g, '_')));
            if (!z || !adding.trim()) { toast.error('Time zone not found'); return; }
            if (!targets.includes(z)) setTargets([...targets, z]);
            setAdding('');
          }}
          className="flex items-center gap-1.5 px-3 rounded-lg text-sm text-white shrink-0" style={{ backgroundColor: ACCENT }}
        ><Plus className="h-4 w-4" />Add</button>
      </div>
      <p className="text-[11px] text-muted-foreground">Daylight saving is handled automatically by your browser’s time zone data. Now: {fmtIn(now, fromTz)}</p>
    </div>
  );
}

function DiffTab() {
  const today = toLocalInput(Date.now()).slice(0, 10);
  const [a, setA] = useState(today);
  const [b, setB] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 30); return toLocalInput(d.getTime()).slice(0, 10); });
  const [base, setBase] = useState(today);
  const [amount, setAmount] = useState(30);
  const [unit, setUnit] = useState<'days' | 'weeks' | 'months' | 'years'>('days');
  const [businessOnly, setBusinessOnly] = useState(false);

  const parseDay = (s: string) => { const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };

  const diff = useMemo(() => {
    const x = parseDay(a), y = parseDay(b);
    if (x === null || y === null) return null;
    const sign = y >= x ? 1 : -1;
    const [s, e] = sign > 0 ? [new Date(x), new Date(y)] : [new Date(y), new Date(x)];
    const days = Math.round((e.getTime() - s.getTime()) / 86400000);
    let years = e.getUTCFullYear() - s.getUTCFullYear();
    let months = e.getUTCMonth() - s.getUTCMonth();
    let d = e.getUTCDate() - s.getUTCDate();
    if (d < 0) { months--; d += new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), 0)).getUTCDate(); }
    if (months < 0) { years--; months += 12; }
    let weekdays = 0;
    if (days <= 366 * 200) {
      const full = Math.floor(days / 7);
      weekdays = full * 5;
      for (let i = 0, wd = (s.getUTCDay() + full * 7) % 7; i < days % 7; i++, wd = (wd + 1) % 7) if (wd !== 0 && wd !== 6) weekdays++;
    }
    return { sign, days, weeks: Math.floor(days / 7), remDays: days % 7, years, months, d, weekdays };
  }, [a, b]);

  const added = useMemo(() => {
    const x = parseDay(base);
    if (x === null || !isFinite(amount)) return null;
    const d = new Date(x);
    const n = Math.trunc(amount);
    if (unit === 'days' && businessOnly) {
      if (Math.abs(n) > 100000) return null;
      let left = Math.abs(n);
      const step = n < 0 ? -1 : 1;
      while (left > 0) { d.setUTCDate(d.getUTCDate() + step); const wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) left--; }
    } else if (unit === 'days') d.setUTCDate(d.getUTCDate() + n);
    else if (unit === 'weeks') d.setUTCDate(d.getUTCDate() + n * 7);
    else {
      const months = unit === 'months' ? n : n * 12;
      const day = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + months);
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(day, last)); // 31 Jan + 1 month → 28/29 Feb
    }
    if (isNaN(d.getTime())) return null;
    return d;
  }, [base, amount, unit, businessOnly]);

  const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground/80">Difference between two dates</h3>
        <div className="grid grid-cols-2 gap-2">
          <div><label htmlFor="tt-a" className="block text-xs text-muted-foreground mb-1">From</label><input id="tt-a" type="date" className={inputCls} value={a} onChange={(e) => setA(e.target.value)} style={{ colorScheme: 'dark' }} /></div>
          <div><label htmlFor="tt-b" className="block text-xs text-muted-foreground mb-1">To</label><input id="tt-b" type="date" className={inputCls} value={b} onChange={(e) => setB(e.target.value)} style={{ colorScheme: 'dark' }} /></div>
        </div>
        {diff && (
          <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-1">
            <p className="text-2xl font-semibold text-foreground">{diff.days.toLocaleString()} day{diff.days === 1 ? '' : 's'}{diff.sign < 0 && <span className="text-xs text-muted-foreground font-normal"> (To is before From)</span>}</p>
            <p className="text-sm text-foreground/80">{[diff.years && `${diff.years} year${diff.years > 1 ? 's' : ''}`, diff.months && `${diff.months} month${diff.months > 1 ? 's' : ''}`, `${diff.d} day${diff.d === 1 ? '' : 's'}`].filter(Boolean).join(', ')}</p>
            <p className="text-xs text-muted-foreground">{diff.weeks} weeks and {diff.remDays} days · {diff.weekdays.toLocaleString()} weekdays (Mon–Fri) · {(diff.days * 24).toLocaleString()} hours</p>
            <p className="text-[11px] text-muted-foreground">The end date is not counted.</p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground/80">Add or subtract time</h3>
        <div className="grid grid-cols-2 sm:grid-cols-[1fr_100px_120px] gap-2">
          <div className="col-span-2 sm:col-span-1"><label htmlFor="tt-base" className="block text-xs text-muted-foreground mb-1">Start date</label><input id="tt-base" type="date" className={inputCls} value={base} onChange={(e) => setBase(e.target.value)} style={{ colorScheme: 'dark' }} /></div>
          <div><label htmlFor="tt-amt" className="block text-xs text-muted-foreground mb-1">Amount (− to subtract)</label><input id="tt-amt" type="number" className={inputCls} value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></div>
          <div><label htmlFor="tt-unit" className="block text-xs text-muted-foreground mb-1">Unit</label>
            <select id="tt-unit" className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>
              <option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option><option value="years">Years</option>
            </select>
          </div>
        </div>
        {unit === 'days' && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={businessOnly} onChange={(e) => setBusinessOnly(e.target.checked)} />Count business days only (skip Sat & Sun)</label>}
        {added && <p className="rounded-lg border border-border bg-muted/50 p-3 text-lg text-foreground">{fmtDay(added)}</p>}
      </section>
    </div>
  );
}

export function TimeTools() {
  const [tab, setTab] = useState<Tab>('unix');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  return (
    <div className="space-y-5">
      <ToolHeader icon={Clock3} color={ACCENT} title="Time Tools" sub="Unix timestamps, time zone conversion and date maths." />
      <Chips<Tab> value={tab} onChange={setTab} color={ACCENT} options={[{ v: 'unix', label: 'Unix timestamp' }, { v: 'zones', label: 'Time zones' }, { v: 'diff', label: 'Date difference' }]} />
      {tab === 'unix' && <UnixTab now={now} />}
      {tab === 'zones' && <ZonesTab now={now} />}
      {tab === 'diff' && <DiffTab />}
    </div>
  );
}
