'use client';

import { useState, useEffect } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';

const ACCENT = 'rgb(239,68,68)';
const STORAGE_KEY = 'snapkit_countdowns';

interface CountdownEvent {
  id: string;
  name: string;
  target: string; // ISO datetime string
}

function getRemaining(target: string) {
  const diff = new Date(target).getTime() - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return { days, hours, mins, secs };
}

export function Countdown() {
  const [events, setEvents] = useState<CountdownEvent[]>([]);
  const [name, setName] = useState('');
  const [datetime, setDatetime] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setEvents(JSON.parse(stored));
    } catch {}
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const save = (updated: CountdownEvent[]) => {
    setEvents(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const add = () => {
    if (!name.trim() || !datetime) return;
    const event: CountdownEvent = { id: Date.now().toString(), name: name.trim(), target: datetime };
    save([...events, event]);
    setName('');
    setDatetime('');
  };

  const remove = (id: string) => save(events.filter(e => e.id !== id));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <CalendarClock className="h-5 w-5" style={{ color: ACCENT }} />
          Countdown
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Track time until your important events</p>
      </div>

      <div className="bg-muted/50 rounded-xl p-4 border border-border space-y-3">
        <input
          type="text"
          placeholder="Event name"
          value={name}
          onChange={e => setName(e.target.value)}
          className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(239,68,68)]/40 transition-colors"
        />
        <input
          type="datetime-local"
          value={datetime}
          onChange={e => setDatetime(e.target.value)}
          className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-[rgb(239,68,68)]/40 transition-colors [color-scheme:dark]"
        />
        <button
          onClick={add}
          disabled={!name.trim() || !datetime}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-foreground transition-colors disabled:opacity-40"
          style={{ backgroundColor: ACCENT }}
        >
          <Plus className="h-4 w-4" />
          Add Event
        </button>
      </div>

      <div className="space-y-3">
        {events.length === 0 && (
          <p className="text-center text-sm text-muted-foreground py-4">No events yet. Add one above.</p>
        )}
        {events.map(event => {
          const rem = getRemaining(event.target);
          return (
            <div key={event.id} className="bg-muted/50 rounded-xl p-4 border border-border">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{event.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {new Date(event.target).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </div>
                <button onClick={() => remove(event.id)} className="text-muted-foreground hover:text-red-600 transition-colors shrink-0">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {rem ? (
                <div className="grid grid-cols-4 gap-2 mt-3">
                  {[['days', rem.days], ['hrs', rem.hours], ['min', rem.mins], ['sec', rem.secs]].map(([label, val]) => (
                    <div key={label as string} className="text-center rounded-lg py-2" style={{ backgroundColor: `${ACCENT}15` }}>
                      <p className="text-xl font-mono font-bold" style={{ color: ACCENT }}>{String(val).padStart(2, '0')}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 text-center py-2 rounded-lg bg-red-500/10 border border-red-500/20">
                  <p className="text-sm font-medium text-red-600">Event passed</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
