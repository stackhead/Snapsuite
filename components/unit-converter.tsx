'use client';

import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';

type Category = 'Length' | 'Weight' | 'Temperature' | 'Speed' | 'Area' | 'Currency';

interface UnitDef {
  label: string;
  toBase: (v: number) => number;
  fromBase: (v: number) => number;
}

const UNITS: Record<Category, Record<string, UnitDef>> = {
  Length: {
    m:  { label: 'Meters (m)',       toBase: v => v,        fromBase: v => v },
    km: { label: 'Kilometers (km)',  toBase: v => v * 1000, fromBase: v => v / 1000 },
    cm: { label: 'Centimeters (cm)', toBase: v => v / 100,  fromBase: v => v * 100 },
    mm: { label: 'Millimeters (mm)', toBase: v => v / 1000, fromBase: v => v * 1000 },
    ft: { label: 'Feet (ft)',        toBase: v => v * 0.3048,   fromBase: v => v / 0.3048 },
    in: { label: 'Inches (in)',      toBase: v => v * 0.0254,   fromBase: v => v / 0.0254 },
    mi: { label: 'Miles (mi)',       toBase: v => v * 1609.344, fromBase: v => v / 1609.344 },
    yd: { label: 'Yards (yd)',       toBase: v => v * 0.9144,   fromBase: v => v / 0.9144 },
  },
  Weight: {
    kg:  { label: 'Kilograms (kg)',  toBase: v => v,           fromBase: v => v },
    g:   { label: 'Grams (g)',       toBase: v => v / 1000,    fromBase: v => v * 1000 },
    lb:  { label: 'Pounds (lb)',     toBase: v => v * 0.453592, fromBase: v => v / 0.453592 },
    oz:  { label: 'Ounces (oz)',     toBase: v => v * 0.0283495, fromBase: v => v / 0.0283495 },
    t:   { label: 'Metric Tons (t)', toBase: v => v * 1000,    fromBase: v => v / 1000 },
    st:  { label: 'Stone (st)',      toBase: v => v * 6.35029,  fromBase: v => v / 6.35029 },
  },
  Temperature: {
    C: { label: 'Celsius (°C)',    toBase: v => v,                      fromBase: v => v },
    F: { label: 'Fahrenheit (°F)', toBase: v => (v - 32) * 5 / 9,      fromBase: v => v * 9 / 5 + 32 },
    K: { label: 'Kelvin (K)',      toBase: v => v - 273.15,             fromBase: v => v + 273.15 },
  },
  Speed: {
    mps:  { label: 'm/s',   toBase: v => v,            fromBase: v => v },
    kmh:  { label: 'km/h',  toBase: v => v / 3.6,      fromBase: v => v * 3.6 },
    mph:  { label: 'mph',   toBase: v => v * 0.44704,  fromBase: v => v / 0.44704 },
    knot: { label: 'Knots', toBase: v => v * 0.514444, fromBase: v => v / 0.514444 },
    fps:  { label: 'ft/s',  toBase: v => v * 0.3048,   fromBase: v => v / 0.3048 },
  },
  Area: {
    m2:   { label: 'm²',         toBase: v => v,              fromBase: v => v },
    km2:  { label: 'km²',        toBase: v => v * 1e6,        fromBase: v => v / 1e6 },
    cm2:  { label: 'cm²',        toBase: v => v / 1e4,        fromBase: v => v * 1e4 },
    ft2:  { label: 'ft²',        toBase: v => v * 0.092903,   fromBase: v => v / 0.092903 },
    acre: { label: 'Acres',      toBase: v => v * 4046.86,    fromBase: v => v / 4046.86 },
    ha:   { label: 'Hectares',   toBase: v => v * 10000,      fromBase: v => v / 10000 },
  },
  Currency: {
    USD: { label: 'US Dollar ($)',          toBase: v => v,          fromBase: v => v },
    PKR: { label: 'Pakistani Rupee (₨)',    toBase: v => v / 278,    fromBase: v => v * 278 },
    INR: { label: 'Indian Rupee (₹)',       toBase: v => v / 83.5,   fromBase: v => v * 83.5 },
    EUR: { label: 'Euro (€)',               toBase: v => v / 0.92,   fromBase: v => v * 0.92 },
    GBP: { label: 'British Pound (£)',      toBase: v => v / 0.79,   fromBase: v => v * 0.79 },
    AED: { label: 'UAE Dirham (د.إ)',       toBase: v => v / 3.67,   fromBase: v => v * 3.67 },
    SAR: { label: 'Saudi Riyal (﷼)',        toBase: v => v / 3.75,   fromBase: v => v * 3.75 },
    CAD: { label: 'Canadian Dollar (CA$)',  toBase: v => v / 1.36,   fromBase: v => v * 1.36 },
  },
};

const CATEGORIES: Category[] = ['Length', 'Weight', 'Temperature', 'Speed', 'Area', 'Currency'];
const accent = 'rgb(20,184,166)';

function fmt(n: number): string {
  if (isNaN(n) || !isFinite(n)) return '—';
  if (Math.abs(n) >= 1e9 || (Math.abs(n) < 1e-4 && n !== 0)) return n.toExponential(4);
  const s = parseFloat(n.toPrecision(8)).toString();
  return s;
}

export function UnitConverter() {
  const [category, setCategory] = useState<Category>('Length');
  const [fromUnit, setFromUnit] = useState('m');
  const [toUnit, setToUnit] = useState('ft');
  const [inputValue, setInputValue] = useState('1');

  const units = UNITS[category];
  const unitKeys = Object.keys(units);

  const handleCategoryChange = (cat: Category) => {
    setCategory(cat);
    const keys = Object.keys(UNITS[cat]);
    setFromUnit(keys[0]);
    setToUnit(keys[1] || keys[0]);
    setInputValue('1');
  };

  const handleSwap = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  };

  const compute = (): number => {
    const v = parseFloat(inputValue);
    if (isNaN(v)) return NaN;
    const base = units[fromUnit]?.toBase(v);
    return units[toUnit]?.fromBase(base);
  };

  const result = compute();
  const fromLabel = units[fromUnit]?.label.split(' ')[0] || fromUnit;
  const toLabel = units[toUnit]?.label.split(' ')[0] || toUnit;

  const inputCls = 'bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary transition-colors';
  const selectCls = `${inputCls} bg-card w-full`;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Unit Converter</h2>
        <p className="text-sm text-muted-foreground mt-1">Instant conversion across categories</p>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => handleCategoryChange(cat)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${
              category === cat ? 'text-foreground' : 'text-muted-foreground border-border bg-muted/50 hover:bg-muted'
            }`}
            style={category === cat ? { backgroundColor: `${accent}25`, borderColor: `${accent}60`, color: accent } : {}}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* From / Swap / To */}
      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <label className="text-xs text-muted-foreground">From</label>
          <select className={selectCls} style={{ colorScheme: 'dark' }} value={fromUnit} onChange={e => setFromUnit(e.target.value)}>
            {unitKeys.map(k => <option key={k} value={k}>{units[k].label}</option>)}
          </select>
        </div>
        <button
          onClick={handleSwap}
          className="p-2.5 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors mb-0.5 shrink-0"
          title="Swap"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>
        <div className="flex-1 space-y-1.5">
          <label className="text-xs text-muted-foreground">To</label>
          <select className={selectCls} style={{ colorScheme: 'dark' }} value={toUnit} onChange={e => setToUnit(e.target.value)}>
            {unitKeys.map(k => <option key={k} value={k}>{units[k].label}</option>)}
          </select>
        </div>
      </div>

      {/* Input */}
      <div className="space-y-1.5">
        <label className="text-xs text-muted-foreground">Value</label>
        <input
          type="number"
          className={`${inputCls} w-full text-lg`}
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          placeholder="Enter value…"
        />
      </div>

      {/* Result */}
      <div
        className="rounded-xl p-4 border text-center space-y-1"
        style={{ backgroundColor: `${accent}12`, borderColor: `${accent}30` }}
      >
        <p className="text-3xl font-bold text-foreground">{fmt(result)}</p>
        <p className="text-sm" style={{ color: accent }}>{toLabel}</p>
      </div>

      {/* Summary line */}
      {!isNaN(result) && (
        <p className="text-center text-sm text-muted-foreground">
          {inputValue} {fromLabel} = {fmt(result)} {toLabel}
        </p>
      )}
      {category === 'Currency' && (
        <p className="text-center text-xs text-muted-foreground/80">Rates are approximate — for reference only</p>
      )}
    </div>
  );
}
