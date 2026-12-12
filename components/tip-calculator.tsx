'use client';

import { useState } from 'react';
import { Receipt } from 'lucide-react';

const accent = 'rgb(234,179,8)';
const PRESET_TIPS = [10, 15, 18, 20, 25];

export function TipCalculator() {
  const [bill, setBill] = useState('');
  const [tipPercent, setTipPercent] = useState<number>(15);
  const [customTip, setCustomTip] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [people, setPeople] = useState(1);

  const effectiveTip = useCustom ? parseFloat(customTip) || 0 : tipPercent;
  const billAmt = parseFloat(bill) || 0;
  const tipAmount = billAmt * (effectiveTip / 100);
  const totalBill = billAmt + tipAmount;
  const perPerson = people > 0 ? totalBill / people : 0;

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(234,179,8)]/40 transition-colors';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Receipt className="h-5 w-5" style={{ color: accent }} />
          Tip Calculator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Calculate tip and split the bill</p>
      </div>

      {/* Bill amount */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">Bill Amount ($)</label>
        <input
          type="number"
          min="0"
          step="0.01"
          className={inputCls}
          placeholder="0.00"
          value={bill}
          onChange={e => setBill(e.target.value)}
        />
      </div>

      {/* Tip % */}
      <div className="space-y-2">
        <label className="text-sm text-muted-foreground font-medium">Tip Percentage</label>
        <div className="flex flex-wrap gap-2">
          {PRESET_TIPS.map(p => (
            <button
              key={p}
              onClick={() => { setTipPercent(p); setUseCustom(false); }}
              className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
              style={
                !useCustom && tipPercent === p
                  ? { backgroundColor: `${accent}30`, color: accent, border: `1px solid ${accent}60` }
                  : { backgroundColor: 'hsl(var(--muted) / 0.5)', color: '#9ca3af', border: '1px solid hsl(var(--border))' }
              }
            >
              {p}%
            </button>
          ))}
          <button
            onClick={() => setUseCustom(true)}
            className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
            style={
              useCustom
                ? { backgroundColor: `${accent}30`, color: accent, border: `1px solid ${accent}60` }
                : { backgroundColor: 'hsl(var(--muted) / 0.5)', color: '#9ca3af', border: '1px solid hsl(var(--border))' }
            }
          >
            Custom
          </button>
        </div>
        {useCustom && (
          <input
            type="number"
            min="0"
            max="100"
            className={inputCls}
            placeholder="Enter tip %"
            value={customTip}
            onChange={e => setCustomTip(e.target.value)}
          />
        )}
      </div>

      {/* Number of people */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">Split Between</label>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPeople(p => Math.max(1, p - 1))}
            className="w-9 h-9 rounded-lg text-foreground text-lg font-bold transition-all hover:opacity-80 flex items-center justify-center"
            style={{ backgroundColor: `${accent}25`, border: `1px solid ${accent}40` }}
          >
            −
          </button>
          <span className="text-foreground font-semibold text-lg w-8 text-center">{people}</span>
          <button
            onClick={() => setPeople(p => p + 1)}
            className="w-9 h-9 rounded-lg text-foreground text-lg font-bold transition-all hover:opacity-80 flex items-center justify-center"
            style={{ backgroundColor: `${accent}25`, border: `1px solid ${accent}40` }}
          >
            +
          </button>
          <span className="text-sm text-muted-foreground">{people === 1 ? 'person' : 'people'}</span>
        </div>
      </div>

      {/* Results */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Tip Amount</p>
          <p className="text-lg font-bold" style={{ color: accent }}>${tipAmount.toFixed(2)}</p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Total Bill</p>
          <p className="text-lg font-bold text-foreground">${totalBill.toFixed(2)}</p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Per Person</p>
          <p className="text-lg font-bold text-foreground">${perPerson.toFixed(2)}</p>
        </div>
      </div>
    </div>
  );
}
