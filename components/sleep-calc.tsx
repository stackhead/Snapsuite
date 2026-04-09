'use client';

import { useState, useEffect } from 'react';
import { Moon, Star } from 'lucide-react';

const CYCLE_MINUTES = 90;
const FALL_ASLEEP_MINUTES = 14;
const CYCLES_TO_SHOW = 6;
const accent = 'rgb(99,102,241)';

function addMinutes(date: Date, mins: number): Date {
  return new Date(date.getTime() + mins * 60 * 1000);
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

function timeToDate(timeStr: string): Date {
  const [h, m] = timeStr.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function calcWakeTimes(sleepTime: Date): Date[] {
  const fallAsleepAt = addMinutes(sleepTime, FALL_ASLEEP_MINUTES);
  return Array.from({ length: CYCLES_TO_SHOW }, (_, i) =>
    addMinutes(fallAsleepAt, (i + 1) * CYCLE_MINUTES)
  );
}

function calcBedTimes(wakeTime: Date): Date[] {
  return Array.from({ length: CYCLES_TO_SHOW }, (_, i) => {
    const cyclesBack = CYCLES_TO_SHOW - i;
    const sleepAt = addMinutes(wakeTime, -(cyclesBack * CYCLE_MINUTES + FALL_ASLEEP_MINUTES));
    return sleepAt;
  });
}

export function SleepCalc() {
  const [mode, setMode] = useState<'wake' | 'now'>('wake');
  const [wakeInput, setWakeInput] = useState('07:00');
  const [nowTime, setNowTime] = useState<Date | null>(null);

  useEffect(() => {
    setNowTime(new Date());
  }, []);

  const wakeOptions: { time: Date; cycles: number; best: boolean }[] = (() => {
    if (mode === 'wake') {
      const wakeDate = timeToDate(wakeInput);
      return calcBedTimes(wakeDate).map((t, i) => ({
        time: t,
        cycles: i + 1,
        best: i + 1 === 5 || i + 1 === 6,
      }));
    } else {
      if (!nowTime) return [];
      return calcWakeTimes(nowTime).map((t, i) => ({
        time: t,
        cycles: i + 1,
        best: i + 1 === 5 || i + 1 === 6,
      }));
    }
  })();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-white">Sleep Calculator</h2>
        <p className="text-sm text-gray-400 mt-1">Wake up refreshed — based on 90-min sleep cycles</p>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
        {(['wake', 'now'] as const).map(m => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
              mode === m ? 'text-white' : 'text-gray-400 hover:text-white'
            }`}
            style={mode === m ? { backgroundColor: `${accent}30` } : {}}
          >
            {m === 'wake' ? 'I want to wake up at…' : 'Going to sleep now'}
          </button>
        ))}
      </div>

      {mode === 'wake' && (
        <div className="space-y-1.5">
          <label className="text-xs text-gray-500">Wake-up time</label>
          <input
            type="time"
            className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:border-white/30 transition-colors"
            value={wakeInput}
            onChange={e => setWakeInput(e.target.value)}
          />
        </div>
      )}

      {mode === 'now' && nowTime && (
        <div
          className="rounded-xl px-4 py-3 border text-sm"
          style={{ backgroundColor: `${accent}15`, borderColor: `${accent}30` }}
        >
          <span className="text-gray-400">Sleeping at </span>
          <span className="text-white font-semibold">{formatTime(nowTime)}</span>
          <span className="text-gray-400"> — wake up at one of these times:</span>
        </div>
      )}

      {mode === 'wake' && (
        <p className="text-sm text-gray-400">
          Go to bed at one of these times to wake up feeling refreshed:
        </p>
      )}

      {/* Options grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {wakeOptions.map((opt, i) => (
          <div
            key={i}
            className={`relative rounded-xl p-3.5 border text-center transition-all ${
              opt.best ? 'border-opacity-60' : 'border-white/10 bg-white/5'
            }`}
            style={opt.best ? {
              backgroundColor: `${accent}15`,
              borderColor: `${accent}50`,
            } : {}}
          >
            {opt.best && (
              <div
                className="absolute -top-2.5 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold"
                style={{ backgroundColor: accent, color: 'white' }}
              >
                <Star className="h-2.5 w-2.5 fill-white" />
                Best
              </div>
            )}
            <p className="text-lg font-bold text-white mt-1">{formatTime(opt.time)}</p>
            <p className="text-xs mt-0.5" style={{ color: opt.best ? accent : 'rgb(107,114,128)' }}>
              {opt.cycles} cycle{opt.cycles !== 1 ? 's' : ''}
            </p>
            <p className="text-xs text-gray-600 mt-0.5">{opt.cycles * 1.5}h sleep</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-gray-600 bg-white/5 rounded-lg px-3 py-2.5 border border-white/10">
        <Moon className="h-3.5 w-3.5 shrink-0" />
        <span>Includes {FALL_ASLEEP_MINUTES} min to fall asleep. Each cycle is {CYCLE_MINUTES} minutes.</span>
      </div>
    </div>
  );
}
