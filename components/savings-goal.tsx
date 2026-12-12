'use client';

import { useState } from 'react';
import { PiggyBank } from 'lucide-react';

const accent = 'rgb(99,102,241)';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export function SavingsGoal() {
  const [target, setTarget] = useState('');
  const [current, setCurrent] = useState('');
  const [monthly, setMonthly] = useState('');

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(99,102,241)]/40 transition-colors';

  const targetAmt = parseFloat(target) || 0;
  const currentAmt = parseFloat(current) || 0;
  const monthlyAmt = parseFloat(monthly) || 0;

  const remaining = Math.max(0, targetAmt - currentAmt);
  const progress = targetAmt > 0 ? Math.min(100, (currentAmt / targetAmt) * 100) : 0;
  const goalReached = targetAmt > 0 && currentAmt >= targetAmt;

  let monthsNeeded = 0;
  let targetDate = '';
  if (!goalReached && remaining > 0 && monthlyAmt > 0) {
    monthsNeeded = Math.ceil(remaining / monthlyAmt);
    const now = new Date();
    const completion = new Date(now.getFullYear(), now.getMonth() + monthsNeeded, 1);
    targetDate = `${MONTHS[completion.getMonth()]} ${completion.getFullYear()}`;
  }

  const hasData = targetAmt > 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <PiggyBank className="h-5 w-5" style={{ color: accent }} />
          Savings Goal Tracker
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Track your progress toward a savings target</p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Target Amount ($)</label>
          <input
            type="number"
            min="0"
            className={inputCls}
            placeholder="e.g. 5000"
            value={target}
            onChange={e => setTarget(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Current Savings ($)</label>
          <input
            type="number"
            min="0"
            className={inputCls}
            placeholder="e.g. 1200"
            value={current}
            onChange={e => setCurrent(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground font-medium">Monthly Contribution ($)</label>
          <input
            type="number"
            min="0"
            className={inputCls}
            placeholder="e.g. 300"
            value={monthly}
            onChange={e => setMonthly(e.target.value)}
          />
        </div>
      </div>

      {hasData && (
        <>
          {goalReached ? (
            <div
              className="rounded-xl p-4 border text-center"
              style={{ backgroundColor: `${accent}18`, borderColor: `${accent}40` }}
            >
              <PiggyBank className="h-8 w-8 mx-auto mb-2" style={{ color: accent }} />
              <p className="text-foreground font-semibold text-lg">Goal reached!</p>
              <p className="text-sm text-muted-foreground mt-1">You&apos;ve hit your savings target.</p>
            </div>
          ) : (
            <>
              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Progress <span className="font-semibold" style={{ color: accent }}>{progress.toFixed(1)}%</span></span>
                  <span className="text-muted-foreground">${currentAmt.toLocaleString()} / ${targetAmt.toLocaleString()}</span>
                </div>
                <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${progress}%`, backgroundColor: accent }}
                  />
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
                  <p className="text-xs text-muted-foreground mb-1">Remaining</p>
                  <p className="text-lg font-bold text-foreground">${remaining.toLocaleString()}</p>
                </div>
                <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
                  <p className="text-xs text-muted-foreground mb-1">Months Left</p>
                  <p className="text-lg font-bold" style={{ color: accent }}>
                    {monthlyAmt > 0 ? monthsNeeded : '—'}
                  </p>
                </div>
                <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
                  <p className="text-xs text-muted-foreground mb-1">Target Date</p>
                  <p className="text-sm font-bold text-foreground leading-tight mt-1">
                    {monthlyAmt > 0 && targetDate ? targetDate : '—'}
                  </p>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
