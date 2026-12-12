'use client';

import { useState, useRef } from 'react';
import { Plus, Trash2, Shuffle } from 'lucide-react';

const accent = 'rgb(239,68,68)';

const CELEBRATIONS = [
  "Great choice! 🎉",
  "The universe has spoken!",
  "Destiny decided!",
  "Your fate is sealed!",
  "Let's do it!",
];

export function DecisionSpinner() {
  const [options, setOptions] = useState(['Pizza', 'Sushi', 'Burgers', 'Pasta']);
  const [newOption, setNewOption] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [celebration, setCelebration] = useState('');
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const addOption = () => {
    const val = newOption.trim();
    if (!val || options.includes(val)) return;
    setOptions(prev => [...prev, val]);
    setNewOption('');
    setResult(null);
  };

  const removeOption = (i: number) => {
    if (options.length <= 2) return;
    setOptions(prev => prev.filter((_, idx) => idx !== i));
    setResult(null);
  };

  const spin = () => {
    if (spinning || options.length < 2) return;
    // Clear any pending timeouts
    timeoutsRef.current.forEach(t => clearTimeout(t));
    timeoutsRef.current = [];
    setSpinning(true);
    setResult(null);
    setHighlighted(null);

    const finalIdx = Math.floor(Math.random() * options.length);
    const totalSteps = 20 + options.length * 3;
    const times: ReturnType<typeof setTimeout>[] = [];

    let elapsed = 0;
    for (let step = 0; step < totalSteps; step++) {
      // Increasing delay: starts fast, slows down
      const delay = Math.floor(60 + (step / totalSteps) * (step / totalSteps) * 600);
      elapsed += delay;
      const stepIdx = step; // capture
      const t = setTimeout(() => {
        if (step < totalSteps - 1) {
          // Cycle through options randomly but end on finalIdx
          const remaining = totalSteps - 1 - stepIdx;
          let idx: number;
          if (remaining <= options.length) {
            // In the final stretch, approach the final index
            idx = (finalIdx - remaining + options.length * 10) % options.length;
          } else {
            idx = Math.floor(Math.random() * options.length);
          }
          setHighlighted(idx);
        } else {
          // Final step
          setHighlighted(finalIdx);
          setResult(options[finalIdx]);
          setCelebration(CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)]);
          setSpinning(false);
        }
      }, elapsed);
      times.push(t);
    }
    timeoutsRef.current = times;
  };

  const inputCls = 'bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors flex-1';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Decision Spinner</h2>
        <p className="text-sm text-muted-foreground mt-1">Can&apos;t decide? Let fate choose for you</p>
      </div>

      {/* Options list */}
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground font-medium">Options</p>
        <div className="space-y-2">
          {options.map((opt, i) => (
            <div
              key={i}
              className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all duration-150 ${
                highlighted === i
                  ? 'text-foreground scale-[1.02]'
                  : 'bg-muted/50 border-border text-foreground/80'
              }`}
              style={highlighted === i ? {
                backgroundColor: `${accent}25`,
                borderColor: `${accent}60`,
              } : {}}
            >
              <span className="text-sm font-medium">{opt}</span>
              {options.length > 2 && !spinning && (
                <button
                  onClick={() => removeOption(i)}
                  className="text-muted-foreground/80 hover:text-red-600 transition-colors ml-2"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add option */}
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="Add option…"
            value={newOption}
            onChange={e => setNewOption(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addOption()}
            disabled={spinning}
          />
          <button
            onClick={addOption}
            disabled={spinning}
            className="px-3 py-2 rounded-lg text-sm font-medium text-foreground transition-all hover:opacity-90 disabled:opacity-40"
            style={{ backgroundColor: accent }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Spin button */}
      <button
        onClick={spin}
        disabled={spinning || options.length < 2}
        className="w-full py-3.5 rounded-xl text-sm font-bold text-foreground flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
        style={{ backgroundColor: accent }}
      >
        <Shuffle className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
        {spinning ? 'Spinning…' : 'Spin!'}
      </button>

      {/* Result */}
      {result && !spinning && (
        <div
          className="rounded-xl p-5 border text-center space-y-1 animate-in fade-in duration-300"
          style={{ backgroundColor: `${accent}15`, borderColor: `${accent}40` }}
        >
          <p className="text-3xl font-bold text-foreground">{result}</p>
          <p className="text-sm" style={{ color: accent }}>{celebration}</p>
        </div>
      )}
    </div>
  );
}
