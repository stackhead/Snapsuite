'use client';

import { useState, useCallback } from 'react';
import { RefreshCw, Copy, Check } from 'lucide-react';

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

function getStrength(password: string): { label: string; level: number; color: string } {
  if (password.length === 0) return { label: '', level: 0, color: '' };
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 2) return { label: 'Weak', level: 1, color: 'rgb(239,68,68)' };
  if (score <= 4) return { label: 'Fair', level: 2, color: 'rgb(234,179,8)' };
  if (score <= 5) return { label: 'Good', level: 3, color: 'rgb(59,130,246)' };
  return { label: 'Strong', level: 4, color: 'rgb(16,185,129)' };
}

function generatePassword(length: number, upper: boolean, lower: boolean, digits: boolean, symbols: boolean): string {
  let charset = '';
  if (upper) charset += UPPER;
  if (lower) charset += LOWER;
  if (digits) charset += DIGITS;
  if (symbols) charset += SYMBOLS;
  if (!charset) return '';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(n => charset[n % charset.length]).join('');
}

export function PasswordGen() {
  const [length, setLength] = useState(16);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useDigits, setUseDigits] = useState(true);
  const [useSymbols, setUseSymbols] = useState(true);
  const [password, setPassword] = useState(() => generatePassword(16, true, true, true, true));
  const [copied, setCopied] = useState(false);

  const accent = 'rgb(59,130,246)';

  const generate = useCallback(() => {
    setPassword(generatePassword(length, useUpper, useLower, useDigits, useSymbols));
  }, [length, useUpper, useLower, useDigits, useSymbols]);

  const handleCopy = async () => {
    if (!password) return;
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const strength = getStrength(password);

  const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) => (
    <button
      onClick={onChange}
      className={`px-3 py-1.5 rounded-md text-sm font-medium border transition-all ${
        checked ? 'text-foreground border-transparent' : 'text-muted-foreground border-border bg-muted/50 hover:bg-muted'
      }`}
      style={checked ? { backgroundColor: `${accent}25`, borderColor: `${accent}60`, color: accent } : {}}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Password Generator</h2>
        <p className="text-sm text-muted-foreground mt-1">Generate secure, random passwords instantly</p>
      </div>

      {/* Password display */}
      <div className="relative flex items-center gap-2">
        <div className="flex-1 bg-muted/50 border border-border rounded-xl px-4 py-3 font-mono text-lg text-foreground tracking-widest break-all min-h-[52px] flex items-center">
          {password || <span className="text-muted-foreground text-sm font-sans tracking-normal">Select at least one character type</span>}
        </div>
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            onClick={generate}
            className="p-2.5 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Regenerate"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            onClick={handleCopy}
            className="p-2.5 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Copy"
          >
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Strength bar */}
      {password && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Strength</span>
            <span className="font-medium" style={{ color: strength.color }}>{strength.label}</span>
          </div>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map(lvl => (
              <div
                key={lvl}
                className="h-1.5 flex-1 rounded-full transition-all duration-300"
                style={{
                  backgroundColor: lvl <= strength.level ? strength.color : 'hsl(var(--border))',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Length slider */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Length</span>
          <span className="font-semibold text-foreground">{length}</span>
        </div>
        <input
          type="range"
          min={6}
          max={64}
          value={length}
          onChange={e => setLength(Number(e.target.value))}
          className="w-full accent-blue-500"
        />
        <div className="flex justify-between text-xs text-muted-foreground/80">
          <span>6</span>
          <span>64</span>
        </div>
      </div>

      {/* Character type toggles */}
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">Include</p>
        <div className="flex flex-wrap gap-2">
          <Toggle label="A–Z" checked={useUpper} onChange={() => setUseUpper(v => !v)} />
          <Toggle label="a–z" checked={useLower} onChange={() => setUseLower(v => !v)} />
          <Toggle label="0–9" checked={useDigits} onChange={() => setUseDigits(v => !v)} />
          <Toggle label="!@#" checked={useSymbols} onChange={() => setUseSymbols(v => !v)} />
        </div>
      </div>

      {/* Generate button */}
      <button
        onClick={generate}
        className="w-full py-3 rounded-xl text-sm font-semibold text-foreground transition-all hover:opacity-90 active:scale-[0.99]"
        style={{ backgroundColor: accent }}
      >
        Generate New Password
      </button>
    </div>
  );
}
