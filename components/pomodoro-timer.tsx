'use client';

import { useState, useEffect, useRef } from 'react';
import { Timer, Play, Pause, RotateCcw } from 'lucide-react';

const WORK_SECS = 25 * 60;
const BREAK_SECS = 5 * 60;

export function PomodoroTimer() {
  const [mode, setMode] = useState<'work' | 'break'>('work');
  const [seconds, setSeconds] = useState(WORK_SECS);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSeconds(s => {
          if (s <= 1) {
            setRunning(false);
            if (mode === 'work') {
              setSessions(n => n + 1);
              setMode('break');
              return BREAK_SECS;
            } else {
              setMode('work');
              return WORK_SECS;
            }
          }
          return s - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running, mode]);

  const reset = () => {
    setRunning(false);
    setSeconds(mode === 'work' ? WORK_SECS : BREAK_SECS);
  };

  const switchMode = (m: 'work' | 'break') => {
    setRunning(false);
    setMode(m);
    setSeconds(m === 'work' ? WORK_SECS : BREAK_SECS);
  };

  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  const total = mode === 'work' ? WORK_SECS : BREAK_SECS;
  const progress = 1 - seconds / total;
  const r = 54;
  const circumference = 2 * Math.PI * r;
  const color = mode === 'work' ? 'rgb(239,68,68)' : 'rgb(34,197,94)';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Timer className="h-5 w-5 text-red-600" />
          Pomodoro Timer
        </h2>
        <p className="text-sm text-muted-foreground mt-1">25 min focus · 5 min break</p>
      </div>

      <div className="flex gap-2">
        {(['work', 'break'] as const).map(m => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all border ${
              mode === m ? 'text-foreground' : 'text-muted-foreground border-border bg-muted/50 hover:bg-muted'
            }`}
            style={mode === m ? { backgroundColor: `${color}25`, borderColor: `${color}60`, color } : {}}
          >
            {m === 'work' ? '🎯 Focus' : '☕ Break'}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="relative">
          <svg width="148" height="148" className="-rotate-90">
            <circle cx="74" cy="74" r={r} fill="none" stroke="hsl(var(--muted) / 0.5)" strokeWidth="8" />
            <circle
              cx="74" cy="74" r={r}
              fill="none"
              stroke={color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-bold text-foreground tabular-nums">{mins}:{secs}</span>
            <span className="text-xs text-muted-foreground mt-1">{mode === 'work' ? 'Focus' : 'Break'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={reset}
            className="p-3 rounded-full bg-muted/50 border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
          <button
            onClick={() => setRunning(r => !r)}
            className="px-8 py-3 rounded-full font-semibold text-foreground transition-all hover:opacity-90 flex items-center"
            style={{ backgroundColor: color }}
          >
            {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {sessions > 0 && (
        <p className="text-center text-sm text-muted-foreground">
          {sessions} session{sessions > 1 ? 's' : ''} completed 🎉
        </p>
      )}

      <div className="flex justify-center gap-1.5">
        {Array.from({ length: Math.min(sessions, 8) }).map((_, i) => (
          <div key={i} className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
        ))}
      </div>
    </div>
  );
}
