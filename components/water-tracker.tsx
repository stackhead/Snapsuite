'use client';

import { useState, useEffect } from 'react';
import { Droplets } from 'lucide-react';

const accent = 'rgb(59,130,246)';
const STORAGE_KEY = 'snapkit_water';

interface WaterData {
  date: string;
  count: number;
  unit: 'glasses' | 'ml';
  goal: number;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function WaterTracker() {
  const [unit, setUnit] = useState<'glasses' | 'ml'>('glasses');
  const [goal, setGoal] = useState(8);
  const [count, setCount] = useState(0);
  const [amountInput, setAmountInput] = useState('');

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(59,130,246)]/40 transition-colors';

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const data: WaterData = JSON.parse(raw);
        if (data.date === todayStr()) {
          setCount(data.count);
          setUnit(data.unit);
          setGoal(data.goal);
        } else {
          // New day — reset
          save(0, data.unit, data.goal);
        }
      } catch {}
    }
  }, []);

  function save(c: number, u: 'glasses' | 'ml', g: number) {
    const data: WaterData = { date: todayStr(), count: c, unit: u, goal: g };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  const addAmount = () => {
    const amount = unit === 'ml' ? (parseFloat(amountInput) || 250) : 1;
    const next = count + amount;
    setCount(next);
    save(next, unit, goal);
    setAmountInput('');
  };

  const reset = () => {
    setCount(0);
    save(0, unit, goal);
  };

  const handleUnitChange = (u: 'glasses' | 'ml') => {
    setUnit(u);
    setCount(0);
    const newGoal = u === 'ml' ? 2000 : 8;
    setGoal(newGoal);
    save(0, u, newGoal);
  };

  const effectiveGoal = goal > 0 ? goal : (unit === 'ml' ? 2000 : 8);
  const progress = Math.min(100, (count / effectiveGoal) * 100);
  const remaining = Math.max(0, effectiveGoal - count);
  const goalReached = count >= effectiveGoal;

  const totalGlasses = unit === 'glasses' ? effectiveGoal : Math.round(effectiveGoal / 250);
  const filledGlasses = unit === 'glasses' ? Math.min(count, totalGlasses) : Math.min(Math.round(count / 250), totalGlasses);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Droplets className="h-5 w-5" style={{ color: accent }} />
          Water Intake Tracker
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Stay hydrated throughout the day</p>
      </div>

      {/* Unit toggle */}
      <div className="flex items-center gap-2">
        {(['glasses', 'ml'] as const).map(u => (
          <button
            key={u}
            onClick={() => handleUnitChange(u)}
            className="px-4 py-1.5 rounded-lg text-sm font-medium transition-colors"
            style={{
              backgroundColor: unit === u ? `${accent}25` : 'transparent',
              color: unit === u ? accent : 'rgb(156,163,175)',
              border: `1px solid ${unit === u ? `${accent}50` : 'hsl(var(--border))'}`,
            }}
          >
            {u === 'glasses' ? 'Glasses' : 'Millilitres'}
          </button>
        ))}
      </div>

      {/* Goal input */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">
          Daily Goal ({unit === 'glasses' ? 'glasses' : 'ml'})
        </label>
        <input
          type="number"
          min="1"
          className={inputCls}
          placeholder={unit === 'glasses' ? '8' : '2000'}
          value={goal || ''}
          onChange={e => {
            const v = parseInt(e.target.value) || 0;
            setGoal(v);
            save(count, unit, v);
          }}
        />
      </div>

      {/* Glass icons visual */}
      <div className="bg-muted/50 rounded-xl p-4 border border-border">
        <div className="flex flex-wrap gap-2 mb-3">
          {Array.from({ length: Math.min(totalGlasses, 16) }).map((_, i) => (
            <Droplets
              key={i}
              className="h-6 w-6 transition-colors duration-300"
              style={{ color: i < filledGlasses ? accent : 'hsl(var(--border))' }}
            />
          ))}
          {totalGlasses > 16 && (
            <span className="text-xs text-muted-foreground self-center">+{totalGlasses - 16} more</span>
          )}
        </div>

        {/* Segmented progress bar */}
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
          <p className="text-xs text-muted-foreground mb-1">Consumed</p>
          <p className="text-lg font-bold text-foreground">
            {unit === 'glasses' ? count : count}
            <span className="text-xs text-muted-foreground ml-1">{unit === 'glasses' ? 'gl' : 'ml'}</span>
          </p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Remaining</p>
          <p className="text-lg font-bold" style={{ color: accent }}>
            {remaining}
            <span className="text-xs text-muted-foreground ml-1">{unit === 'glasses' ? 'gl' : 'ml'}</span>
          </p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
          <p className="text-xs text-muted-foreground mb-1">Progress</p>
          <p className="text-lg font-bold text-foreground">{progress.toFixed(0)}%</p>
        </div>
      </div>

      {goalReached ? (
        <div
          className="rounded-xl p-4 border text-center"
          style={{ backgroundColor: `${accent}18`, borderColor: `${accent}40` }}
        >
          <Droplets className="h-8 w-8 mx-auto mb-2" style={{ color: accent }} />
          <p className="text-foreground font-semibold text-lg">Goal reached!</p>
          <p className="text-sm text-muted-foreground mt-1">Great job staying hydrated today!</p>
        </div>
      ) : (
        <div className="flex gap-2">
          {unit === 'ml' && (
            <input
              type="number"
              min="1"
              className={inputCls}
              placeholder="Amount (ml, default 250)"
              value={amountInput}
              onChange={e => setAmountInput(e.target.value)}
            />
          )}
          <button
            onClick={addAmount}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-foreground text-base transition-colors"
            style={{ backgroundColor: accent }}
          >
            <span className="text-xl font-bold">+</span>
            {unit === 'glasses' ? 'Log a Glass' : 'Log Water'}
          </button>
        </div>
      )}

      <button
        onClick={reset}
        className="w-full py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground/80 border border-border hover:border-primary/40 transition-colors"
      >
        Reset today
      </button>
    </div>
  );
}
