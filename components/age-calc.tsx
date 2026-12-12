'use client';

import { useState, useMemo } from 'react';
import { Cake } from 'lucide-react';

const accent = 'rgb(20,184,166)';

interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  nextBirthdayDays: number;
}

function calcAge(dob: string): AgeResult | null {
  if (!dob) return null;

  const birth = new Date(dob);
  const today = new Date();

  if (isNaN(birth.getTime()) || birth > today) return null;

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  let days = today.getDate() - birth.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const msPerDay = 1000 * 60 * 60 * 24;
  const totalDays = Math.floor((today.getTime() - birth.getTime()) / msPerDay);
  const totalWeeks = Math.floor(totalDays / 7);

  // Next birthday
  let nextBirthday = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (nextBirthday <= today) {
    nextBirthday = new Date(today.getFullYear() + 1, birth.getMonth(), birth.getDate());
  }
  const nextBirthdayDays = Math.ceil((nextBirthday.getTime() - today.getTime()) / msPerDay);

  return { years, months, days, totalDays, totalWeeks, nextBirthdayDays };
}

export function AgeCalc() {
  const [dob, setDob] = useState('');

  const inputCls =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(20,184,166)]/40 transition-colors';

  const result = useMemo(() => calcAge(dob), [dob]);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Cake className="h-5 w-5" style={{ color: accent }} />
          Age Calculator
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Find out your exact age and birthday countdown</p>
      </div>

      {/* DOB input */}
      <div className="space-y-1.5">
        <label className="text-sm text-muted-foreground font-medium">Date of Birth</label>
        <input
          type="date"
          className={inputCls}
          value={dob}
          max={todayStr}
          onChange={e => setDob(e.target.value)}
          style={{ colorScheme: 'dark' }}
        />
      </div>

      {result && (
        <>
          {/* Main age display */}
          <div
            className="rounded-xl p-5 border text-center"
            style={{ backgroundColor: `${accent}12`, borderColor: `${accent}35` }}
          >
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-3">Your Age</p>
            <div className="flex items-end justify-center gap-4">
              <div>
                <p className="text-5xl font-bold text-foreground">{result.years}</p>
                <p className="text-xs text-muted-foreground mt-1">years</p>
              </div>
              <div className="pb-1 text-muted-foreground/80 text-2xl font-light">·</div>
              <div>
                <p className="text-3xl font-bold" style={{ color: accent }}>{result.months}</p>
                <p className="text-xs text-muted-foreground mt-1">months</p>
              </div>
              <div className="pb-1 text-muted-foreground/80 text-2xl font-light">·</div>
              <div>
                <p className="text-3xl font-bold" style={{ color: accent }}>{result.days}</p>
                <p className="text-xs text-muted-foreground mt-1">days</p>
              </div>
            </div>
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
              <p className="text-xs text-muted-foreground mb-1">Total Days</p>
              <p className="text-base font-bold text-foreground">{result.totalDays.toLocaleString()}</p>
            </div>
            <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
              <p className="text-xs text-muted-foreground mb-1">Total Weeks</p>
              <p className="text-base font-bold text-foreground">{result.totalWeeks.toLocaleString()}</p>
            </div>
            <div className="bg-muted/50 rounded-xl p-3 border border-border text-center">
              <p className="text-xs text-muted-foreground mb-1">Next Birthday</p>
              <p className="text-base font-bold" style={{ color: accent }}>
                {result.nextBirthdayDays === 0 ? '🎂 Today!' : `${result.nextBirthdayDays}d`}
              </p>
            </div>
          </div>

          {result.nextBirthdayDays > 0 && result.nextBirthdayDays <= 30 && (
            <div
              className="rounded-xl p-3 border text-center text-sm"
              style={{ backgroundColor: `${accent}12`, borderColor: `${accent}35` }}
            >
              <Cake className="h-4 w-4 inline-block mr-1.5 mb-0.5" style={{ color: accent }} />
              <span className="text-foreground/80">Birthday coming up in </span>
              <span className="font-bold text-foreground">{result.nextBirthdayDays} day{result.nextBirthdayDays !== 1 ? 's' : ''}!</span>
            </div>
          )}
        </>
      )}

      {dob && !result && (
        <p className="text-sm text-muted-foreground text-center">Please enter a valid past date.</p>
      )}
    </div>
  );
}
