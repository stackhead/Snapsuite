'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Copy } from 'lucide-react';
import cronstrue from 'cronstrue';
import { toast } from 'sonner';
import { ToolHeader, inputCls } from './tool-ui';

const ACCENT = '#06b6d4';

interface FieldSpec { name: string; min: number; max: number; names?: string[] }

const FIELDS: FieldSpec[] = [
  { name: 'Minute', min: 0, max: 59 },
  { name: 'Hour', min: 0, max: 23 },
  { name: 'Day of month', min: 1, max: 31 },
  { name: 'Month', min: 1, max: 12, names: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] },
  { name: 'Day of week', min: 0, max: 7, names: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] },
];

const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};

function toNum(tok: string, f: FieldSpec): number {
  const up = tok.toUpperCase();
  if (f.names) {
    const i = f.names.indexOf(up);
    if (i >= 0) return i + (f.min === 1 ? 1 : 0);
  }
  if (!/^\d+$/.test(tok)) throw new Error(`“${tok}” is not a valid ${f.name.toLowerCase()} value`);
  const n = parseInt(tok, 10);
  if (n < f.min || n > f.max) throw new Error(`${f.name} must be between ${f.min} and ${f.max} (got ${n})`);
  return n;
}

/** Returns a boolean lookup of allowed values for one cron field. */
function parseField(src: string, f: FieldSpec): boolean[] {
  const allowed: boolean[] = [];
  for (let i = 0; i <= f.max; i++) allowed.push(false);
  if (!src) throw new Error(`${f.name} is empty`);
  for (const part of src.split(',')) {
    if (!part) throw new Error(`${f.name} has an empty list item`);
    const [rangeStr, stepStr, extra] = part.split('/');
    if (extra !== undefined) throw new Error(`${f.name}: “${part}” has too many “/”`);
    let step = 1;
    if (stepStr !== undefined) {
      if (!/^\d+$/.test(stepStr) || parseInt(stepStr, 10) < 1) throw new Error(`${f.name}: step “${stepStr}” must be a positive number`);
      step = parseInt(stepStr, 10);
    }
    let lo: number, hi: number;
    if (rangeStr === '*' || rangeStr === '?') {
      lo = f.min; hi = f.name === 'Day of week' ? 6 : f.max;
    } else if (rangeStr.includes('-')) {
      const [a, b] = rangeStr.split('-');
      lo = toNum(a, f); hi = toNum(b, f);
      if (lo > hi) throw new Error(`${f.name}: range ${rangeStr} goes backwards`);
    } else {
      lo = toNum(rangeStr, f);
      hi = stepStr !== undefined ? (f.name === 'Day of week' ? 6 : f.max) : lo;
    }
    for (let v = lo; v <= hi; v += step) allowed[v] = true;
  }
  if (f.name === 'Day of week' && allowed[7]) allowed[0] = true; // 7 = Sunday
  return allowed;
}

interface Parsed { fields: boolean[][]; domStar: boolean; dowStar: boolean }

function parseCron(expr: string): Parsed {
  let e = expr.trim().replace(/\s+/g, ' ');
  if (MACROS[e.toLowerCase()]) e = MACROS[e.toLowerCase()];
  const parts = e.split(' ');
  if (parts.length !== 5) throw new Error(`A cron expression needs 5 fields (minute hour day month weekday) — found ${parts.length}`);
  return {
    fields: parts.map((p, i) => parseField(p, FIELDS[i])),
    domStar: parts[2].startsWith('*') || parts[2] === '?',
    dowStar: parts[4].startsWith('*') || parts[4] === '?',
  };
}

function dayMatches(p: Parsed, d: Date) {
  const dom = p.fields[2][d.getDate()];
  const dow = p.fields[4][d.getDay()];
  // Vixie cron: if both day fields are restricted, either may match.
  if (!p.domStar && !p.dowStar) return dom || dow;
  return dom && dow;
}

/** Next `count` run times in local time, scanning forward up to ~1 year. */
function nextRuns(p: Parsed, from: Date, count: number): Date[] {
  const out: Date[] = [];
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const limit = from.getTime() + 366 * 86400000;
  let guard = 0;
  while (out.length < count && d.getTime() <= limit && guard++ < 600000) {
    if (!p.fields[3][d.getMonth() + 1]) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0, 0); continue; }
    if (!dayMatches(p, d)) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }
    if (!p.fields[1][d.getHours()]) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
    if (!p.fields[0][d.getMinutes()]) { d.setMinutes(d.getMinutes() + 1, 0, 0); continue; }
    out.push(new Date(d.getTime()));
    d.setMinutes(d.getMinutes() + 1, 0, 0);
  }
  return out;
}

const FIELD_OPTIONS: { v: string; label: string }[][] = [
  [{ v: '*', label: 'Every minute' }, { v: '*/5', label: 'Every 5 minutes' }, { v: '*/10', label: 'Every 10 minutes' }, { v: '*/15', label: 'Every 15 minutes' }, { v: '*/30', label: 'Every 30 minutes' },
    ...Array.from({ length: 60 }, (_, i) => ({ v: String(i), label: `At minute ${i}` }))],
  [{ v: '*', label: 'Every hour' }, { v: '*/2', label: 'Every 2 hours' }, { v: '*/3', label: 'Every 3 hours' }, { v: '*/6', label: 'Every 6 hours' }, { v: '*/12', label: 'Every 12 hours' }, { v: '9-17', label: '9am to 5pm' },
    ...Array.from({ length: 24 }, (_, i) => ({ v: String(i), label: `At ${String(i).padStart(2, '0')}:00 hour` }))],
  [{ v: '*', label: 'Every day' }, { v: '*/2', label: 'Every 2nd day' }, { v: '1,15', label: '1st and 15th' },
    ...Array.from({ length: 31 }, (_, i) => ({ v: String(i + 1), label: `On day ${i + 1}` }))],
  [{ v: '*', label: 'Every month' }, { v: '*/3', label: 'Every 3 months' }, { v: '*/6', label: 'Every 6 months' },
    ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => ({ v: String(i + 1), label: m }))],
  [{ v: '*', label: 'Any weekday' }, { v: '1-5', label: 'Mon to Fri' }, { v: '0,6', label: 'Weekends' },
    ...['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => ({ v: String(i), label: d }))],
];

const PRESETS: { label: string; expr: string }[] = [
  { label: 'Every minute', expr: '* * * * *' },
  { label: 'Every 15 min', expr: '*/15 * * * *' },
  { label: 'Hourly', expr: '0 * * * *' },
  { label: 'Daily midnight', expr: '0 0 * * *' },
  { label: 'Weekdays 9am', expr: '0 9 * * 1-5' },
  { label: 'Sundays', expr: '0 0 * * 0' },
  { label: '1st of month', expr: '0 0 1 * *' },
  { label: 'Yearly', expr: '0 0 1 1 *' },
];

function untilText(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `in ${h} h ${m % 60} min`;
  return `in ${Math.floor(h / 24)} days`;
}

export function CronBuilder() {
  const [expr, setExpr] = useState('0 9 * * 1-5');
  const [h24, setH24] = useState(false);

  const norm = expr.trim().replace(/\s+/g, ' ');
  const expanded = MACROS[norm.toLowerCase()] || norm;
  const parts = expanded.split(' ');
  const partsOk = parts.length === 5;

  const { parsed, error } = useMemo(() => {
    try { return { parsed: parseCron(expr), error: '' }; }
    catch (e) { return { parsed: null, error: (e as Error).message }; }
  }, [expr]);

  const description = useMemo(() => {
    if (!parsed) return '';
    try { return cronstrue.toString(expanded, { use24HourTimeFormat: h24, throwExceptionOnParseError: true }); }
    catch { return ''; }
  }, [parsed, expanded, h24]);

  const runs = useMemo(() => (parsed ? nextRuns(parsed, new Date(), 5) : []), [parsed]);
  const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';

  const setField = (i: number, v: string) => {
    const p = partsOk ? parts.slice() : ['*', '*', '*', '*', '*'];
    p[i] = v.trim().replace(/\s+/g, '') || '*';
    setExpr(p.join(' '));
  };

  return (
    <div className="space-y-5">
      <ToolHeader icon={CalendarClock} color={ACCENT} title="Cron Builder" sub="Build or paste a 5-field cron schedule, read it in plain English and see when it runs next." />

      <div>
        <label htmlFor="cron-expr" className="block text-xs text-muted-foreground mb-1">Cron expression</label>
        <div className="flex gap-2">
          <input id="cron-expr" className={`${inputCls} font-mono text-base`} value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="* * * * *" spellCheck={false} />
          <button onClick={async () => { await navigator.clipboard.writeText(norm); toast.success('Copied'); }} aria-label="Copy cron expression" className="px-3 rounded-lg text-white shrink-0" style={{ backgroundColor: ACCENT }}><Copy className="h-4 w-4" /></button>
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">minute · hour · day of month · month · day of week. Also accepts @hourly, @daily, @weekly, @monthly, @yearly.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.expr} onClick={() => setExpr(p.expr)} className="px-3 py-1.5 rounded-lg text-xs border border-border bg-muted/50 text-foreground/80 hover:bg-muted">{p.label}</button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {FIELDS.map((f, i) => {
          const cur = partsOk ? parts[i] : '*';
          const known = FIELD_OPTIONS[i].some((o) => o.v === cur);
          return (
            <div key={f.name} className="space-y-1">
              <label htmlFor={`cron-f${i}`} className="block text-xs text-muted-foreground">{f.name}</label>
              <select id={`cron-f${i}`} className={inputCls} value={known ? cur : '__custom'} onChange={(e) => e.target.value !== '__custom' && setField(i, e.target.value)}>
                {!known && <option value="__custom">Custom: {cur}</option>}
                {FIELD_OPTIONS[i].map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
              </select>
              <input aria-label={`${f.name} raw value`} className={`${inputCls} font-mono text-xs py-1`} value={cur} onChange={(e) => setField(i, e.target.value)} spellCheck={false} />
            </div>
          );
        })}
      </div>

      {error ? (
        <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className="text-xs text-muted-foreground">In plain English</p>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" checked={h24} onChange={(e) => setH24(e.target.checked)} />24-hour</label>
            </div>
            <p className="text-foreground text-base">{description || '—'}</p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground mb-2">Next 5 runs <span className="text-muted-foreground/80">(your time zone{tz ? `: ${tz}` : ''})</span></p>
            {runs.length ? (
              <ol className="rounded-lg border border-border divide-y divide-border">
                {runs.map((d, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="text-foreground/80">{d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: !h24 })}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{untilText(d.getTime() - Date.now())}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2">This schedule never runs in the next year (for example 30 February).</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
