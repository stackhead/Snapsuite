'use client';

import { useState, useEffect } from 'react';
import { Target, Plus, Trash2, Flame, CheckCircle2, Circle } from 'lucide-react';

interface Habit {
  id: number;
  name: string;
  checks: string[];
}

const KEY = 'snapkit_habits';
const todayStr = () => new Date().toISOString().split('T')[0];

function streak(h: Habit): number {
  let count = 0;
  const d = new Date();
  if (!h.checks.includes(todayStr())) d.setDate(d.getDate() - 1);
  while (true) {
    const key = d.toISOString().split('T')[0];
    if (!h.checks.includes(key)) break;
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

const accent = 'rgb(99,102,241)';

export function HabitTracker() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    try { setHabits(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch {}
  }, []);

  const save = (h: Habit[]) => { setHabits(h); localStorage.setItem(KEY, JSON.stringify(h)); };

  const addHabit = () => {
    const name = newName.trim();
    if (!name) return;
    save([...habits, { id: Date.now(), name, checks: [] }]);
    setNewName('');
  };

  const toggle = (id: number) => {
    const d = todayStr();
    save(habits.map(h => h.id !== id ? h : {
      ...h,
      checks: h.checks.includes(d) ? h.checks.filter(c => c !== d) : [...h.checks, d],
    }));
  };

  const remove = (id: number) => save(habits.filter(h => h.id !== id));

  const today = todayStr();
  const doneCount = habits.filter(h => h.checks.includes(today)).length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Target className="h-5 w-5 text-indigo-600" />
          Habit Tracker
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Daily checkboxes · streak counter</p>
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-indigo-500/40 transition-colors"
          placeholder="Add a habit… e.g. Drink water, Exercise"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addHabit()}
        />
        <button
          onClick={addHabit}
          className="px-3 py-2 rounded-lg text-foreground transition-all hover:opacity-90"
          style={{ backgroundColor: accent }}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {habits.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Target className="h-10 w-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No habits yet — add one above</p>
        </div>
      ) : (
        <>
          {habits.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {doneCount}/{habits.length} done today
            </p>
          )}
          <div className="space-y-2">
            {habits.map(h => {
              const done = h.checks.includes(today);
              const s = streak(h);
              return (
                <div
                  key={h.id}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 border transition-all"
                  style={{
                    backgroundColor: done ? `${accent}12` : 'hsl(var(--muted) / 0.5)',
                    borderColor: done ? `${accent}40` : 'hsl(var(--muted) / 0.5)',
                  }}
                >
                  <button
                    onClick={() => toggle(h.id)}
                    className="shrink-0 transition-transform hover:scale-110"
                  >
                    {done
                      ? <CheckCircle2 className="h-6 w-6" style={{ color: accent }} />
                      : <Circle className="h-6 w-6 text-muted-foreground/80" />
                    }
                  </button>

                  <span className={`flex-1 text-sm font-medium ${done ? 'text-foreground line-through decoration-indigo-400/50' : 'text-foreground/80'}`}>
                    {h.name}
                  </span>

                  {s > 0 && (
                    <div className="flex items-center gap-1 text-orange-600 text-xs font-semibold">
                      <Flame className="h-3.5 w-3.5" />
                      {s}d
                    </div>
                  )}

                  <button
                    onClick={() => remove(h.id)}
                    className="text-foreground hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
