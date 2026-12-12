'use client';

import { useState } from 'react';

const accent = 'rgb(236,72,153)';

interface BmiCategory {
  label: string;
  range: string;
  min: number;
  max: number;
  color: string;
}

const CATEGORIES: BmiCategory[] = [
  { label: 'Underweight', range: '< 18.5',     min: 0,    max: 18.5, color: 'rgb(59,130,246)' },
  { label: 'Normal',      range: '18.5 – 24.9', min: 18.5, max: 25,   color: 'rgb(16,185,129)' },
  { label: 'Overweight',  range: '25 – 29.9',   min: 25,   max: 30,   color: 'rgb(234,179,8)' },
  { label: 'Obese',       range: '≥ 30',        min: 30,   max: 100,  color: 'rgb(239,68,68)' },
];

function getBmiCategory(bmi: number): BmiCategory {
  return CATEGORIES.find(c => bmi >= c.min && bmi < c.max) ?? CATEGORIES[CATEGORIES.length - 1];
}

// Map BMI to 0-100% position on the scale bar (capped at 40 for visual purposes)
function bmiToPercent(bmi: number): number {
  const MIN_BMI = 15;
  const MAX_BMI = 40;
  return Math.min(100, Math.max(0, ((bmi - MIN_BMI) / (MAX_BMI - MIN_BMI)) * 100));
}

export function BmiCalc() {
  const [metric, setMetric] = useState(true);
  const [kg, setKg] = useState('');
  const [cm, setCm] = useState('');
  const [lbs, setLbs] = useState('');
  const [ft, setFt] = useState('');
  const [inches, setInches] = useState('');

  const bmi = (() => {
    if (metric) {
      const w = parseFloat(kg);
      const h = parseFloat(cm) / 100;
      if (!w || !h || h <= 0) return null;
      return w / (h * h);
    } else {
      const w = parseFloat(lbs);
      const feetVal = parseFloat(ft) || 0;
      const inVal = parseFloat(inches) || 0;
      const totalIn = feetVal * 12 + inVal;
      if (!w || !totalIn) return null;
      return (w / (totalIn * totalIn)) * 703;
    }
  })();

  const cat = bmi !== null ? getBmiCategory(bmi) : null;
  const pct = bmi !== null ? bmiToPercent(bmi) : null;

  const inputCls = 'bg-muted/50 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors w-full';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground">BMI Calculator</h2>
        <p className="text-sm text-muted-foreground mt-1">Body Mass Index — a quick health indicator</p>
      </div>

      {/* Unit toggle */}
      <div className="flex gap-1 bg-muted/50 p-1 rounded-xl border border-border">
        {[true, false].map(isMetric => (
          <button
            key={String(isMetric)}
            onClick={() => setMetric(isMetric)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
              metric === isMetric ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
            style={metric === isMetric ? { backgroundColor: `${accent}30` } : {}}
          >
            {isMetric ? 'Metric (kg, cm)' : 'Imperial (lbs, ft)'}
          </button>
        ))}
      </div>

      {/* Inputs */}
      {metric ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Weight (kg)</label>
            <input type="number" min="1" className={inputCls} placeholder="70" value={kg} onChange={e => setKg(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Height (cm)</label>
            <input type="number" min="1" className={inputCls} placeholder="175" value={cm} onChange={e => setCm(e.target.value)} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Weight (lbs)</label>
            <input type="number" min="1" className={inputCls} placeholder="154" value={lbs} onChange={e => setLbs(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Height (ft)</label>
            <input type="number" min="0" className={inputCls} placeholder="5" value={ft} onChange={e => setFt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Inches</label>
            <input type="number" min="0" max="11" className={inputCls} placeholder="9" value={inches} onChange={e => setInches(e.target.value)} />
          </div>
        </div>
      )}

      {/* Result */}
      {bmi !== null && cat !== null && pct !== null ? (
        <>
          <div
            className="rounded-xl p-5 border text-center"
            style={{ backgroundColor: `${cat.color}15`, borderColor: `${cat.color}40` }}
          >
            <p className="text-5xl font-bold text-foreground">{bmi.toFixed(1)}</p>
            <p className="text-lg font-semibold mt-1" style={{ color: cat.color }}>{cat.label}</p>
          </div>

          {/* Gradient scale bar */}
          <div className="space-y-2">
            <div className="relative h-3 rounded-full overflow-hidden"
              style={{ background: 'linear-gradient(to right, rgb(59,130,246) 20%, rgb(16,185,129) 40%, rgb(234,179,8) 65%, rgb(239,68,68) 100%)' }}
            >
              <div
                className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-white shadow-lg transition-all duration-300"
                style={{ left: `calc(${pct}% - 7px)` }}
              />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground/80">
              <span>15</span>
              <span>18.5</span>
              <span>25</span>
              <span>30</span>
              <span>40+</span>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl p-6 border border-border bg-muted/50 text-center">
          <p className="text-muted-foreground text-sm">Enter your weight and height to calculate BMI</p>
        </div>
      )}

      {/* Category reference grid */}
      <div className="grid grid-cols-2 gap-2">
        {CATEGORIES.map(c => (
          <div
            key={c.label}
            className={`rounded-xl px-3 py-2.5 border transition-all ${cat?.label === c.label ? '' : 'opacity-60'}`}
            style={{
              backgroundColor: `${c.color}15`,
              borderColor: cat?.label === c.label ? `${c.color}60` : `${c.color}25`,
            }}
          >
            <p className="text-sm font-semibold" style={{ color: c.color }}>{c.label}</p>
            <p className="text-xs text-muted-foreground mt-0.5">BMI {c.range}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
