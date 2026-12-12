'use client';

import { useState } from 'react';
import { Landmark } from 'lucide-react';

const accent = 'rgb(16,185,129)';

export function LoanCalc() {
  const [principal, setPrincipal] = useState('');
  const [annualRate, setAnnualRate] = useState('');
  const [months, setMonths] = useState('');

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(16,185,129)]/40 transition-colors';

  const P = parseFloat(principal) || 0;
  const r = (parseFloat(annualRate) || 0) / 1200;
  const n = parseInt(months) || 0;

  let emi = 0;
  if (P > 0 && r > 0 && n > 0) {
    emi = (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  } else if (P > 0 && r === 0 && n > 0) {
    emi = P / n;
  }

  const totalPayment = emi * n;
  const totalInterest = totalPayment - P;
  const principalRatio = totalPayment > 0 ? (P / totalPayment) * 100 : 0;

  const hasResult = emi > 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Landmark className="h-5 w-5" style={{ color: accent }} />
          Loan / EMI Calculator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Calculate your monthly loan installment</p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Loan Amount ($)</label>
          <input
            type="number"
            min="0"
            className={inputCls}
            placeholder="e.g. 10000"
            value={principal}
            onChange={e => setPrincipal(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Annual Interest Rate (%)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            className={inputCls}
            placeholder="e.g. 8.5"
            value={annualRate}
            onChange={e => setAnnualRate(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Tenure (months)</label>
          <input
            type="number"
            min="1"
            className={inputCls}
            placeholder="e.g. 36"
            value={months}
            onChange={e => setMonths(e.target.value)}
          />
        </div>
      </div>

      {/* Results */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Monthly EMI</p>
          <p className="text-lg font-bold" style={{ color: accent }}>
            ${hasResult ? emi.toFixed(2) : '0.00'}
          </p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Total Payment</p>
          <p className="text-lg font-bold text-foreground">
            ${hasResult ? totalPayment.toFixed(2) : '0.00'}
          </p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Total Interest</p>
          <p className="text-lg font-bold text-foreground">
            ${hasResult ? totalInterest.toFixed(2) : '0.00'}
          </p>
        </div>
      </div>

      {/* Principal vs Interest bar */}
      {hasResult && (
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Principal <span className="font-semibold" style={{ color: accent }}>{principalRatio.toFixed(1)}%</span></span>
            <span>Interest <span className="font-semibold text-foreground/80">{(100 - principalRatio).toFixed(1)}%</span></span>
          </div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${principalRatio}%`, backgroundColor: accent }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
