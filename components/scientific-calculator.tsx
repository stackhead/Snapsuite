'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, History, Trash2 } from 'lucide-react';
import { ToolHeader } from './tool-ui';

const ACCENT = '#3b82f6';

// ---------- Safe expression engine: tokenizer + shunting-yard + RPN evaluator (no eval) ----------

type AngleMode = 'deg' | 'rad';

type Tok =
  | { t: 'num'; v: number }
  | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' }
  | { t: 'neg' }
  | { t: 'post'; v: '!' | '%' }
  | { t: 'fn'; v: string }
  | { t: 'lp' }
  | { t: 'rp' };

const FUNCS = ['asinh', 'acosh', 'atanh', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'cbrt', 'abs', 'exp'];

const fail = (msg: string): never => {
  const e = new Error(msg);
  e.name = 'CalcError';
  throw e;
};

function tokenize(src: string, ans: number): Tok[] {
  const s = src.replace(/\s+/g, '');
  const out: Tok[] = [];
  let i = 0;
  // true when the previous token ends an operand (so "-" is binary and implicit × may be needed)
  const endsOperand = () => {
    const p = out[out.length - 1];
    return !!p && (p.t === 'num' || p.t === 'rp' || p.t === 'post');
  };
  const pushOperandStart = (tok: Tok) => {
    if (endsOperand()) out.push({ t: 'op', v: '*' }); // implicit multiplication: 2π, 3(4), (1)(2), 2sin(30)
    out.push(tok);
  };
  while (i < s.length) {
    const c = s[i];
    const rest = s.slice(i);
    // scientific notation uses a capital E (1.5E-7); a lowercase e is always Euler's number
    const num = rest.match(/^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/);
    if (num && /[\d.]/.test(c)) {
      if (s[i + num[0].length] === '.') fail('A number has too many decimal points');
      const v = parseFloat(num[0]);
      pushOperandStart({ t: 'num', v });
      i += num[0].length;
      continue;
    }
    if (c === '(') { pushOperandStart({ t: 'lp' }); i++; continue; }
    if (c === ')') { out.push({ t: 'rp' }); i++; continue; }
    if (c === '+' || c === '-' || c === '−') {
      if (endsOperand()) out.push({ t: 'op', v: c === '+' ? '+' : '-' });
      else if (c !== '+') out.push({ t: 'neg' }); // unary plus is ignored
      i++;
      continue;
    }
    if (c === '*' || c === '×' || c === '·') { out.push({ t: 'op', v: '*' }); i++; continue; }
    if (c === '/' || c === '÷') { out.push({ t: 'op', v: '/' }); i++; continue; }
    if (c === '^') { out.push({ t: 'op', v: '^' }); i++; continue; }
    if (c === '!' || c === '%') {
      if (!endsOperand()) fail(`“${c}” must come after a number`);
      out.push({ t: 'post', v: c });
      i++;
      continue;
    }
    if (c === '√') { pushOperandStart({ t: 'fn', v: 'sqrt' }); i++; continue; }
    if (c === '∛') { pushOperandStart({ t: 'fn', v: 'cbrt' }); i++; continue; }
    if (c === 'π') { pushOperandStart({ t: 'num', v: Math.PI }); i++; continue; }
    const word = rest.match(/^[a-zA-Z]+/);
    if (word) {
      let w = word[0].toLowerCase();
      // longest known name at this position (so "sinpi" → sin, pi)
      const names = FUNCS.concat(['pi', 'ans', 'e']);
      const hit = names.filter((n) => w.startsWith(n)).sort((a, b) => b.length - a.length)[0];
      if (!hit) fail(`Unknown name “${word[0]}”`);
      w = hit;
      if (w === 'pi') pushOperandStart({ t: 'num', v: Math.PI });
      else if (w === 'e') pushOperandStart({ t: 'num', v: Math.E });
      else if (w === 'ans') pushOperandStart({ t: 'num', v: ans });
      else pushOperandStart({ t: 'fn', v: w });
      i += w.length;
      continue;
    }
    fail(`Unexpected “${c}”`);
  }
  return out;
}

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4, fn: 5 };

type Rpn = Tok[];

function toRpn(tokens: Tok[]): Rpn {
  const out: Rpn = [];
  const stack: Tok[] = [];
  const precOf = (t: Tok) => (t.t === 'op' ? PREC[t.v] : t.t === 'neg' ? PREC.neg : t.t === 'fn' ? PREC.fn : -1);
  let expectOperand = true;
  for (const tok of tokens) {
    switch (tok.t) {
      case 'num':
        if (!expectOperand) fail('Missing operator');
        out.push(tok); expectOperand = false; break;
      case 'fn':
      case 'neg':
        if (!expectOperand) fail('Missing operator');
        stack.push(tok); break; // prefix operators never pop
      case 'lp':
        if (!expectOperand) fail('Missing operator');
        stack.push(tok); break;
      case 'post':
        if (expectOperand) fail(`“${tok.v}” must come after a number`);
        out.push(tok); break;
      case 'op': {
        if (expectOperand) fail(`Missing number before “${tok.v === '*' ? '×' : tok.v === '/' ? '÷' : tok.v}”`);
        const p = PREC[tok.v];
        const rightAssoc = tok.v === '^';
        while (stack.length) {
          const top = stack[stack.length - 1];
          if (top.t === 'lp') break;
          const tp = precOf(top);
          if (tp > p || (tp === p && !rightAssoc)) out.push(stack.pop()!);
          else break;
        }
        stack.push(tok); expectOperand = true; break;
      }
      case 'rp': {
        if (expectOperand) fail('Empty brackets or missing number before “)”');
        let found = false;
        while (stack.length) {
          const top = stack.pop()!;
          if (top.t === 'lp') { found = true; break; }
          out.push(top);
        }
        if (!found) fail('Too many “)”');
        // a function written with brackets, e.g. sin(30), applies right away: sin(30)! = (sin 30)!
        if (stack.length && stack[stack.length - 1].t === 'fn') out.push(stack.pop()!);
        break;
      }
    }
  }
  if (expectOperand) fail(tokens.length ? 'Expression is incomplete' : 'Nothing to calculate');
  while (stack.length) {
    const top = stack.pop()!;
    if (top.t === 'lp') continue; // auto-close open brackets
    out.push(top);
  }
  return out;
}

function factorial(n: number) {
  if (!Number.isInteger(n) || n < 0) fail('Factorial needs a whole number ≥ 0');
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

function applyFn(name: string, x: number, mode: AngleMode): number {
  const toRad = (v: number) => (mode === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (mode === 'deg' ? (v * 180) / Math.PI : v);
  switch (name) {
    case 'sin': if (mode === 'deg' && x % 180 === 0) return 0; return Math.sin(toRad(x));
    case 'cos': if (mode === 'deg' && (x - 90) % 180 === 0) return 0; return Math.cos(toRad(x));
    case 'tan':
      if (mode === 'deg' && x % 180 === 0) return 0;
      if (mode === 'deg' && (x - 90) % 180 === 0) fail(`tan(${x}°) is undefined`);
      return Math.tan(toRad(x));
    case 'asin': if (x < -1 || x > 1) fail('asin needs a value between −1 and 1'); return fromRad(Math.asin(x));
    case 'acos': if (x < -1 || x > 1) fail('acos needs a value between −1 and 1'); return fromRad(Math.acos(x));
    case 'atan': return fromRad(Math.atan(x));
    case 'sinh': return Math.sinh(x);
    case 'cosh': return Math.cosh(x);
    case 'tanh': return Math.tanh(x);
    case 'asinh': return Math.asinh(x);
    case 'acosh': if (x < 1) fail('acosh needs a value ≥ 1'); return Math.acosh(x);
    case 'atanh': if (x <= -1 || x >= 1) fail('atanh needs a value between −1 and 1'); return Math.atanh(x);
    case 'log': if (x <= 0) fail('log needs a number greater than 0'); return Math.log10(x);
    case 'ln': if (x <= 0) fail('ln needs a number greater than 0'); return Math.log(x);
    case 'sqrt': if (x < 0) fail('Square root of a negative number'); return Math.sqrt(x);
    case 'cbrt': return Math.cbrt(x);
    case 'abs': return Math.abs(x);
    case 'exp': return Math.exp(x);
  }
  return fail(`Unknown function ${name}`);
}

function evalRpn(rpn: Rpn, mode: AngleMode): number {
  const st: number[] = [];
  const pop = () => (st.length ? st.pop()! : fail('Expression is incomplete'));
  for (const tok of rpn) {
    if (tok.t === 'num') st.push(tok.v);
    else if (tok.t === 'neg') st.push(-pop());
    else if (tok.t === 'fn') st.push(applyFn(tok.v, pop(), mode));
    else if (tok.t === 'post') { const x = pop(); st.push(tok.v === '!' ? factorial(x) : x / 100); }
    else if (tok.t === 'op') {
      const b = pop(), a = pop();
      switch (tok.v) {
        case '+': st.push(a + b); break;
        case '-': st.push(a - b); break;
        case '*': st.push(a * b); break;
        case '/': if (b === 0) fail('Can’t divide by zero'); st.push(a / b); break;
        case '^': {
          const r = Math.pow(a, b);
          if (Number.isNaN(r)) fail('That power has no real answer');
          st.push(r); break;
        }
      }
    }
  }
  if (st.length !== 1) fail('Missing operator');
  const r = st[0];
  if (Number.isNaN(r)) fail('Not a real number');
  if (!Number.isFinite(r)) fail('Number too big');
  return r;
}

function evaluate(expr: string, mode: AngleMode, ans: number): number {
  return evalRpn(toRpn(tokenize(expr, ans)), mode);
}

function formatNum(x: number): string {
  if (Object.is(x, -0) || Math.abs(x) < 1e-15) return '0';
  const abs = Math.abs(x);
  if (abs >= 1e15 || abs < 1e-9) {
    return x.toExponential(10).replace(/\.?0+e/, 'e').replace('e+', 'E').replace('e-', 'E-');
  }
  return String(Number(x.toPrecision(14)));
}

// ---------- UI ----------

interface HistItem { expr: string; result: string }

type Key = { label: string; insert?: string; action?: 'clear' | 'back' | 'eq' | 'ans'; kind?: 'fn' | 'op' | 'num' | 'eq' | 'util'; aria?: string };

export function ScientificCalculator() {
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<AngleMode>('deg');
  const [inv, setInv] = useState(false);
  const [ans, setAns] = useState(0);
  const [memory, setMemory] = useState(0);
  const [history, setHistory] = useState<HistItem[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const preview = useMemo(() => {
    if (!expr.trim()) return '';
    try { return formatNum(evaluate(expr, mode, ans)); } catch { return ''; }
  }, [expr, mode, ans]);

  const insert = (text: string) => {
    const el = inputRef.current;
    let start = expr.length, end = expr.length;
    if (el && document.activeElement === el) { start = el.selectionStart ?? start; end = el.selectionEnd ?? end; }
    // after a finished calculation, typing an operator continues from Ans; typing a number starts fresh
    let base = expr;
    if (result !== null && start === expr.length) {
      if (/^[+\-×÷^!%]/.test(text)) base = 'Ans';
      else base = '';
      start = end = base.length;
    }
    const next = base.slice(0, start) + text + base.slice(end);
    setExpr(next);
    setResult(null);
    setError('');
    const caret = start + text.length - (text.endsWith('()') ? 1 : 0);
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(caret, caret); } });
  };

  const calc = () => {
    if (!expr.trim()) return;
    try {
      const r = evaluate(expr, mode, ans);
      const shown = formatNum(r);
      setAns(r);
      setHistory((h) => [{ expr, result: shown }, ...h].slice(0, 50));
      setResult(shown);
      setError('');
      setExpr(shown);
    } catch (e) {
      setError(e instanceof Error && e.name === 'CalcError' ? e.message : 'Can’t calculate that');
    }
  };

  const backspace = () => { setExpr((x) => x.slice(0, -1)); setResult(null); setError(''); };
  const clear = () => { setExpr(''); setResult(null); setError(''); inputRef.current?.focus(); };

  const currentValue = () => {
    try { return evaluate(expr, mode, ans); } catch { return null; }
  };
  const mem = (op: 'mc' | 'mr' | 'm+' | 'm-' | 'ms') => {
    if (op === 'mc') { setMemory(0); return; }
    if (op === 'mr') { insert(formatNum(memory)); return; }
    const v = currentValue();
    if (v === null) { setError('Nothing valid to store'); return; }
    setMemory((m) => (op === 'm+' ? m + v : op === 'm-' ? m - v : v));
  };

  const KEYS: Key[] = [
    { label: inv ? 'sin⁻¹' : 'sin', insert: inv ? 'asin(' : 'sin(', kind: 'fn' },
    { label: inv ? 'cos⁻¹' : 'cos', insert: inv ? 'acos(' : 'cos(', kind: 'fn' },
    { label: inv ? 'tan⁻¹' : 'tan', insert: inv ? 'atan(' : 'tan(', kind: 'fn' },
    { label: inv ? '10ˣ' : 'log', insert: inv ? '10^(' : 'log(', kind: 'fn' },
    { label: inv ? 'eˣ' : 'ln', insert: inv ? 'e^(' : 'ln(', kind: 'fn' },
    { label: inv ? 'x²' : '√', insert: inv ? '^2' : '√(', kind: 'fn', aria: inv ? 'square' : 'square root' },
    { label: 'xʸ', insert: '^', kind: 'fn', aria: 'power' },
    { label: 'n!', insert: '!', kind: 'fn', aria: 'factorial' },
    { label: 'π', insert: 'π', kind: 'fn', aria: 'pi' },
    { label: 'e', insert: 'e', kind: 'fn', aria: 'Euler number' },
    { label: '(', insert: '(', kind: 'fn' },
    { label: ')', insert: ')', kind: 'fn' },
    { label: 'AC', action: 'clear', kind: 'util', aria: 'clear all' },
    { label: '⌫', action: 'back', kind: 'util', aria: 'backspace' },
    { label: '%', insert: '%', kind: 'op', aria: 'percent' },
    { label: '÷', insert: '÷', kind: 'op', aria: 'divide' },
    { label: '7', insert: '7', kind: 'num' }, { label: '8', insert: '8', kind: 'num' }, { label: '9', insert: '9', kind: 'num' },
    { label: '×', insert: '×', kind: 'op', aria: 'multiply' },
    { label: '4', insert: '4', kind: 'num' }, { label: '5', insert: '5', kind: 'num' }, { label: '6', insert: '6', kind: 'num' },
    { label: '−', insert: '-', kind: 'op', aria: 'minus' },
    { label: '1', insert: '1', kind: 'num' }, { label: '2', insert: '2', kind: 'num' }, { label: '3', insert: '3', kind: 'num' },
    { label: '+', insert: '+', kind: 'op', aria: 'plus' },
    { label: 'Ans', action: 'ans', kind: 'util', aria: 'last answer' },
    { label: '0', insert: '0', kind: 'num' }, { label: '.', insert: '.', kind: 'num', aria: 'decimal point' },
    { label: '=', action: 'eq', kind: 'eq', aria: 'equals' },
  ];

  const press = (k: Key) => {
    if (k.action === 'clear') clear();
    else if (k.action === 'back') backspace();
    else if (k.action === 'eq') calc();
    else if (k.action === 'ans') insert('Ans');
    else if (k.insert) insert(k.insert);
  };

  const keyCls = (k: Key) =>
    k.kind === 'num' ? 'bg-muted hover:bg-muted text-foreground text-lg'
    : k.kind === 'op' ? 'bg-muted/50 hover:bg-muted text-blue-700 text-lg'
    : k.kind === 'eq' ? 'text-foreground text-lg'
    : k.kind === 'util' ? 'bg-muted/50 hover:bg-muted text-amber-700'
    : 'bg-muted/50 hover:bg-muted text-foreground/80 text-sm';

  return (
    <div className="space-y-5">
      <ToolHeader icon={Calculator} color={ACCENT} title="Scientific Calculator" sub="Trig, logs, powers, factorials, memory and history. Type with your keyboard or tap the keys." />

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-muted p-3">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
              <span>{mode === 'deg' ? 'DEG' : 'RAD'}{inv ? ' · INV' : ''}</span>
              <span>{memory !== 0 ? `M = ${formatNum(memory)}` : ''}</span>
            </div>
            <input
              ref={inputRef}
              aria-label="Expression"
              className="w-full bg-transparent text-right text-2xl sm:text-3xl font-mono text-foreground focus:outline-none placeholder:text-muted-foreground"
              value={expr}
              placeholder="0"
              inputMode="none"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => { setExpr(e.target.value); setResult(null); setError(''); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); calc(); }
                else if (e.key === 'Escape') { e.preventDefault(); clear(); }
                else if (result !== null && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  insert(e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key);
                }
              }}
            />
            <p className={`text-right text-sm h-5 font-mono ${error ? 'text-red-600' : 'text-muted-foreground'}`} aria-live="polite">
              {error || (result === null && preview && preview !== expr.trim() ? `= ${preview}` : '')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-lg overflow-hidden border border-border" role="group" aria-label="Angle unit">
              {(['deg', 'rad'] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`px-3 py-1.5 text-xs font-medium ${mode === m ? 'text-white' : 'text-muted-foreground bg-muted/50'}`} style={mode === m ? { backgroundColor: ACCENT } : undefined}>{m.toUpperCase()}</button>
              ))}
            </div>
            <button onClick={() => setInv(!inv)} aria-pressed={inv} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${inv ? 'text-white' : 'text-muted-foreground bg-muted/50 border-border'}`} style={inv ? { backgroundColor: ACCENT, borderColor: ACCENT } : undefined}>INV</button>
            <div className="flex rounded-lg overflow-hidden border border-border ml-auto" role="group" aria-label="Memory">
              {(['mc', 'mr', 'm+', 'm-', 'ms'] as const).map((m) => (
                <button key={m} onClick={() => mem(m)} className="px-2.5 py-1.5 text-xs text-foreground/80 bg-muted/50 hover:bg-muted border-l border-border first:border-l-0">{m.toUpperCase()}</button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {KEYS.map((k) => (
              <button
                key={k.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => press(k)}
                aria-label={k.aria || k.label}
                className={`h-11 sm:h-12 rounded-lg font-medium transition-colors ${keyCls(k)}`}
                style={k.kind === 'eq' ? { backgroundColor: ACCENT } : undefined}
              >
                {k.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">Keyboard: numbers, + − * / ^ ( ) ! %, Enter for =, Esc to clear. You can also type sin, cos, tan, asin, log, ln, sqrt, pi, Ans.</p>
        </div>

        <div className="rounded-xl border border-border bg-muted/50 p-3 h-fit">
          <div className="flex items-center justify-between mb-2">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><History className="h-3.5 w-3.5" />History</p>
            {history.length > 0 && <button onClick={() => setHistory([])} aria-label="Clear history" className="p-1 rounded text-muted-foreground hover:text-foreground"><Trash2 className="h-3.5 w-3.5" /></button>}
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground/80">Your calculations will show here.</p>
          ) : (
            <ul className="space-y-1 max-h-80 overflow-auto">
              {history.map((h, i) => (
                <li key={i}>
                  <button onClick={() => { setExpr(h.expr); setResult(null); setError(''); inputRef.current?.focus(); }} className="w-full text-right rounded-md px-2 py-1.5 hover:bg-muted/50">
                    <p className="text-xs text-muted-foreground font-mono break-all">{h.expr}</p>
                    <p className="text-sm text-foreground font-mono break-all">= {h.result}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
