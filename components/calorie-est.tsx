'use client';

import { useState } from 'react';
import { Flame, X } from 'lucide-react';

const accent = 'rgb(239,68,68)';

const FOODS: { name: string; cal: number }[] = [
  { name: 'Rice',          cal: 130 },
  { name: 'Bread',         cal: 265 },
  { name: 'Egg',           cal: 155 },
  { name: 'Chicken breast',cal: 165 },
  { name: 'Beef',          cal: 250 },
  { name: 'Fish',          cal: 150 },
  { name: 'Milk',          cal: 61  },
  { name: 'Yogurt',        cal: 59  },
  { name: 'Apple',         cal: 52  },
  { name: 'Banana',        cal: 89  },
  { name: 'Orange',        cal: 47  },
  { name: 'Potato',        cal: 77  },
  { name: 'Sweet potato',  cal: 86  },
  { name: 'Oats',          cal: 389 },
  { name: 'Pasta',         cal: 131 },
  { name: 'Cheese',        cal: 402 },
  { name: 'Butter',        cal: 717 },
  { name: 'Olive oil',     cal: 884 },
  { name: 'Almonds',       cal: 579 },
  { name: 'Sugar',         cal: 387 },
];

interface FoodEntry {
  id: number;
  name: string;
  grams: number;
  calories: number;
}

export function CalorieEst() {
  const [selectedFood, setSelectedFood] = useState('');
  const [grams, setGrams] = useState('100');
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [nextId, setNextId] = useState(1);

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(239,68,68)]/40 transition-colors';

  const food = FOODS.find(f => f.name === selectedFood);
  const gramsNum = parseFloat(grams) || 0;
  const preview = food && gramsNum > 0 ? Math.round((food.cal * gramsNum) / 100) : null;

  const addEntry = () => {
    if (!food || gramsNum <= 0) return;
    const calories = Math.round((food.cal * gramsNum) / 100);
    setEntries(prev => [...prev, { id: nextId, name: food.name, grams: gramsNum, calories }]);
    setNextId(n => n + 1);
    setGrams('100');
    setSelectedFood('');
  };

  const removeEntry = (id: number) => {
    setEntries(prev => prev.filter(e => e.id !== id));
  };

  const total = entries.reduce((sum, e) => sum + e.calories, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Flame className="h-5 w-5" style={{ color: accent }} />
          Calorie Estimator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Estimate calories from common foods</p>
      </div>

      {/* Food select */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">Select Food</label>
        <select
          className={inputCls}
          value={selectedFood}
          onChange={e => setSelectedFood(e.target.value)}
          style={{ backgroundColor: 'hsl(var(--muted) / 0.5)' }}
        >
          <option value="" disabled style={{ backgroundColor: '#111827' }}>Choose a food…</option>
          {FOODS.map(f => (
            <option key={f.name} value={f.name} style={{ backgroundColor: '#111827' }}>
              {f.name} — {f.cal} kcal/100g
            </option>
          ))}
        </select>
      </div>

      {/* Portion input */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">Portion (grams)</label>
        <input
          type="number"
          min="1"
          className={inputCls}
          placeholder="100"
          value={grams}
          onChange={e => setGrams(e.target.value)}
        />
      </div>

      {/* Preview */}
      {preview !== null && (
        <div
          className="rounded-xl p-3 border text-sm"
          style={{ backgroundColor: `${accent}10`, borderColor: `${accent}30` }}
        >
          <span className="text-muted-foreground">{gramsNum}g of {selectedFood} ≈ </span>
          <span className="font-bold text-foreground">{preview} kcal</span>
        </div>
      )}

      {/* Add button */}
      <button
        onClick={addEntry}
        disabled={!food || gramsNum <= 0}
        className="w-full py-2.5 rounded-xl font-semibold text-foreground text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        style={{ backgroundColor: accent }}
      >
        Add to List
      </button>

      {/* Entries list */}
      {entries.length > 0 && (
        <div className="space-y-3">
          <div className="space-y-2">
            {entries.map(e => (
              <div
                key={e.id}
                className="bg-muted/50 rounded-xl p-3 border border-border flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm text-foreground font-medium">{e.name}</p>
                  <p className="text-xs text-muted-foreground">{e.grams}g</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold" style={{ color: accent }}>{e.calories} kcal</span>
                  <button
                    onClick={() => removeEntry(e.id)}
                    className="text-muted-foreground/80 hover:text-foreground/80 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Total */}
          <div
            className="rounded-xl p-4 border text-center"
            style={{ backgroundColor: `${accent}15`, borderColor: `${accent}40` }}
          >
            <p className="text-xs text-muted-foreground mb-1">Total Calories</p>
            <p className="text-3xl font-bold text-foreground">{total.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground mt-1">kcal</p>
          </div>
        </div>
      )}
    </div>
  );
}
