'use client';

import { useState, useEffect } from 'react';
import { Globe2, Plus, X } from 'lucide-react';

const ACCENT = 'rgb(59,130,246)';

const ALL_CITIES = [
  { name: 'Karachi',      tz: 'Asia/Karachi' },
  { name: 'London',       tz: 'Europe/London' },
  { name: 'New York',     tz: 'America/New_York' },
  { name: 'Los Angeles',  tz: 'America/Los_Angeles' },
  { name: 'Dubai',        tz: 'Asia/Dubai' },
  { name: 'Tokyo',        tz: 'Asia/Tokyo' },
  { name: 'Sydney',       tz: 'Australia/Sydney' },
  { name: 'Paris',        tz: 'Europe/Paris' },
  { name: 'Toronto',      tz: 'America/Toronto' },
  { name: 'Singapore',    tz: 'Asia/Singapore' },
];

function getUtcOffset(tz: string): string {
  try {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(now);
    const offsetPart = parts.find(p => p.type === 'timeZoneName')?.value ?? '';
    // offsetPart looks like "GMT+5" or "GMT-4"
    return offsetPart.replace('GMT', 'UTC');
  } catch {
    return 'UTC';
  }
}

function getCityTime(tz: string, now: Date) {
  const time = now.toLocaleTimeString('en-US', {
    timeZone: tz,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const date = now.toLocaleDateString('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return { time, date };
}

export function WorldClock() {
  const [now, setNow] = useState<Date>(new Date());
  const [active, setActive] = useState<string[]>(ALL_CITIES.map(c => c.name));
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const visible = ALL_CITIES.filter(c => active.includes(c.name));
  const hidden = ALL_CITIES.filter(c => !active.includes(c.name));

  const remove = (name: string) => setActive(prev => prev.filter(n => n !== name));
  const add = (name: string) => { setActive(prev => [...prev, name]); setAddOpen(false); };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Globe2 className="h-5 w-5" style={{ color: ACCENT }} />
          World Clock
        </h2>
        <p className="text-sm text-gray-400 mt-1">Live time across major cities</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {visible.map(city => {
          const { time, date } = getCityTime(city.tz, now);
          const offset = getUtcOffset(city.tz);
          return (
            <div key={city.name} className="bg-white/5 rounded-xl p-3 border border-white/10 relative group">
              <button
                onClick={() => remove(city.name)}
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity text-gray-500 hover:text-red-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <p className="text-xs text-gray-400 mb-1">{city.name}</p>
              <p className="text-2xl font-mono font-semibold text-white tracking-wider">{time}</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs text-gray-500">{date}</p>
                <span className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: `${ACCENT}20`, color: ACCENT }}>{offset}</span>
              </div>
            </div>
          );
        })}
      </div>

      {hidden.length > 0 && (
        <div className="relative">
          <button
            onClick={() => setAddOpen(o => !o)}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-white hover:border-white/20 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add city
          </button>
          {addOpen && (
            <div className="absolute left-0 top-full mt-1 z-20 bg-[#111827] border border-white/10 rounded-xl shadow-2xl overflow-hidden">
              {hidden.map(city => (
                <button
                  key={city.name}
                  onClick={() => add(city.name)}
                  className="w-full text-left px-4 py-2.5 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                >
                  {city.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
