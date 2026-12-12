'use client';

import { useState, useRef } from 'react';
import { Users2, Trophy, Shuffle } from 'lucide-react';

const ACCENT = 'rgb(168,85,247)';

export function NamePicker() {
  const [input, setInput] = useState('');
  const [winner, setWinner] = useState<string | null>(null);
  const [animating, setAnimating] = useState(false);
  const [teams, setTeams] = useState<string[][] | null>(null);
  const [teamCount, setTeamCount] = useState(2);
  const [mode, setMode] = useState<'pick' | 'teams'>('pick');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const names = input.split('\n').map(n => n.trim()).filter(Boolean);

  const pickRandom = () => {
    if (names.length < 2 || animating) return;
    setTeams(null);
    setAnimating(true);
    setWinner(null);
    let count = 0;
    const total = 20;
    intervalRef.current = setInterval(() => {
      setWinner(names[Math.floor(Math.random() * names.length)]);
      count++;
      if (count >= total) {
        clearInterval(intervalRef.current!);
        setAnimating(false);
      }
    }, 75);
  };

  const pickTeams = () => {
    if (names.length < 2) return;
    const shuffled = [...names].sort(() => Math.random() - 0.5);
    const count = Math.max(2, Math.min(teamCount, names.length));
    const result: string[][] = Array.from({ length: count }, () => []);
    shuffled.forEach((name, i) => result[i % count].push(name));
    setTeams(result);
    setWinner(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Users2 className="h-5 w-5" style={{ color: ACCENT }} />
          Name Picker
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Pick a random name or split into teams</p>
      </div>

      <textarea
        rows={6}
        placeholder={"Alice\nBob\nCarol\nDave"}
        value={input}
        onChange={e => { setInput(e.target.value); setWinner(null); setTeams(null); }}
        className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[rgb(168,85,247)]/40 transition-colors resize-none"
      />
      <p className="text-xs text-muted-foreground -mt-3">{names.length} name{names.length !== 1 ? 's' : ''} entered</p>

      <div className="flex gap-2">
        <button
          onClick={() => setMode('pick')}
          className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{ backgroundColor: mode === 'pick' ? `${ACCENT}25` : 'hsl(var(--muted) / 0.5)', color: mode === 'pick' ? ACCENT : '#9ca3af', border: `1px solid ${mode === 'pick' ? `${ACCENT}50` : 'hsl(var(--border))'}` }}
        >
          Pick One
        </button>
        <button
          onClick={() => setMode('teams')}
          className="flex-1 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{ backgroundColor: mode === 'teams' ? `${ACCENT}25` : 'hsl(var(--muted) / 0.5)', color: mode === 'teams' ? ACCENT : '#9ca3af', border: `1px solid ${mode === 'teams' ? `${ACCENT}50` : 'hsl(var(--border))'}` }}
        >
          Pick Teams
        </button>
      </div>

      {mode === 'pick' && (
        <button
          onClick={pickRandom}
          disabled={names.length < 2 || animating}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium text-foreground transition-colors disabled:opacity-40"
          style={{ backgroundColor: ACCENT }}
        >
          <Shuffle className="h-4 w-4" />
          Pick Random
        </button>
      )}

      {mode === 'teams' && (
        <div className="flex gap-2 items-center">
          <input
            type="number"
            min={2}
            max={names.length || 2}
            value={teamCount}
            onChange={e => setTeamCount(parseInt(e.target.value) || 2)}
            className="w-20 bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-[rgb(168,85,247)]/40 transition-colors"
          />
          <span className="text-sm text-muted-foreground">teams</span>
          <button
            onClick={pickTeams}
            disabled={names.length < 2}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium text-foreground transition-colors disabled:opacity-40"
            style={{ backgroundColor: ACCENT }}
          >
            <Shuffle className="h-4 w-4" />
            Split Teams
          </button>
        </div>
      )}

      {winner && mode === 'pick' && (
        <div className="text-center py-6 bg-muted/50 rounded-xl border border-border">
          <Trophy className="h-8 w-8 mx-auto mb-2" style={{ color: ACCENT }} />
          <p className="text-3xl font-bold text-foreground" style={{ color: animating ? '#9ca3af' : ACCENT }}>{winner}</p>
          {!animating && <p className="text-xs text-muted-foreground mt-2">Winner!</p>}
        </div>
      )}

      {teams && mode === 'teams' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {teams.map((team, i) => (
            <div key={i} className="bg-muted/50 rounded-xl p-3 border border-border">
              <p className="text-xs font-semibold mb-2" style={{ color: ACCENT }}>Team {i + 1}</p>
              {team.map(name => (
                <p key={name} className="text-sm text-foreground py-0.5">{name}</p>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
