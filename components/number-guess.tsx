'use client';

import { useState, useRef, KeyboardEvent } from 'react';
import { Hash } from 'lucide-react';

const ACCENT = 'rgb(239,68,68)';

type Difficulty = 'easy' | 'medium' | 'hard';

const DIFFICULTIES: Record<Difficulty, { label: string; max: number; tries: number }> = {
  easy:   { label: 'Easy',   max: 50,  tries: 10 },
  medium: { label: 'Medium', max: 100, tries: 7  },
  hard:   { label: 'Hard',   max: 200, tries: 5  },
};

type GameState = 'idle' | 'playing' | 'won' | 'lost';

interface GameRecord {
  outcome: 'win' | 'lose';
  answer: number;
  triesUsed: number;
  maxTries: number;
  difficulty: Difficulty;
}

function randomInt(max: number) {
  return Math.floor(Math.random() * max) + 1;
}

export function NumberGuess() {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [gameState, setGameState] = useState<GameState>('idle');
  const [secret, setSecret] = useState(0);
  const [guess, setGuess] = useState('');
  const [feedback, setFeedback] = useState('');
  const [triesLeft, setTriesLeft] = useState(0);
  const [triesUsed, setTriesUsed] = useState(0);
  const [history, setHistory] = useState<GameRecord[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const cfg = DIFFICULTIES[difficulty];

  const startGame = () => {
    const s = randomInt(cfg.max);
    setSecret(s);
    setTriesLeft(cfg.tries);
    setTriesUsed(0);
    setFeedback('');
    setGuess('');
    setGameState('playing');
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const submitGuess = () => {
    const n = parseInt(guess, 10);
    if (isNaN(n) || n < 1 || n > cfg.max) {
      setFeedback(`Enter a number between 1 and ${cfg.max}`);
      return;
    }
    const used = triesUsed + 1;
    const left = triesLeft - 1;
    setTriesUsed(used);
    setTriesLeft(left);
    setGuess('');

    if (n === secret) {
      setFeedback('');
      setGameState('won');
      setHistory(prev => [{ outcome: 'win' as const, answer: secret, triesUsed: used, maxTries: cfg.tries, difficulty }, ...prev].slice(0, 5));
    } else if (left === 0) {
      setFeedback('');
      setGameState('lost');
      setHistory(prev => [{ outcome: 'lose' as const, answer: secret, triesUsed: used, maxTries: cfg.tries, difficulty }, ...prev].slice(0, 5));
    } else if (n > secret) {
      setFeedback('Too high! ↓');
    } else {
      setFeedback('Too low! ↑');
    }
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submitGuess();
  };

  const progressPct = gameState === 'playing' ? (triesUsed / cfg.tries) * 100 : gameState === 'won' || gameState === 'lost' ? 100 : 0;

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Hash className="h-5 w-5" style={{ color: ACCENT }} />
        Number Game
      </h2>

      {/* Difficulty selector */}
      <div className="flex gap-2">
        {(Object.keys(DIFFICULTIES) as Difficulty[]).map(d => (
          <button
            key={d}
            onClick={() => { setDifficulty(d); setGameState('idle'); setFeedback(''); }}
            className="flex-1 py-2 rounded-lg text-sm font-medium transition-all border"
            style={{
              backgroundColor: difficulty === d ? `rgba(239,68,68,0.2)` : 'hsl(var(--muted) / 0.5)',
              borderColor: difficulty === d ? ACCENT : 'hsl(var(--border))',
              color: difficulty === d ? ACCENT : 'rgb(156,163,175)',
            }}
          >
            {DIFFICULTIES[d].label}
            <span className="block text-xs opacity-70">1–{DIFFICULTIES[d].max}, {DIFFICULTIES[d].tries} tries</span>
          </button>
        ))}
      </div>

      {/* Game area */}
      <div className="bg-muted/50 rounded-xl p-5 border border-border space-y-4">
        {(gameState === 'idle') && (
          <div className="text-center space-y-3">
            <p className="text-muted-foreground text-sm">Guess a number between 1 and {cfg.max}. You have {cfg.tries} tries.</p>
            <button
              onClick={startGame}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold text-foreground transition-all"
              style={{ backgroundColor: ACCENT }}
            >
              Start Game
            </button>
          </div>
        )}

        {gameState === 'playing' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Tries left: <span className="text-foreground font-semibold">{triesLeft}</span></span>
              <span className="text-muted-foreground">Range: 1–{cfg.max}</span>
            </div>

            {/* Progress bar */}
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: progressPct > 70 ? 'rgb(239,68,68)' : progressPct > 40 ? 'rgb(234,179,8)' : 'rgb(34,197,94)' }}
              />
            </div>

            {feedback && (
              <p className="text-center font-semibold text-base" style={{ color: ACCENT }}>{feedback}</p>
            )}

            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="number"
                min={1}
                max={cfg.max}
                value={guess}
                onChange={e => setGuess(e.target.value)}
                onKeyDown={handleKey}
                placeholder={`1–${cfg.max}`}
                className="flex-1 bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors focus:border-primary"
              />
              <button
                onClick={submitGuess}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-foreground transition-all"
                style={{ backgroundColor: ACCENT }}
              >
                Guess
              </button>
            </div>
          </div>
        )}

        {gameState === 'won' && (
          <div className="text-center space-y-3">
            <div className="text-4xl">🎉🎊🥳</div>
            <p className="text-foreground font-semibold text-lg">Correct! The number was <span style={{ color: ACCENT }}>{secret}</span></p>
            <p className="text-muted-foreground text-sm">You got it in {triesUsed} {triesUsed === 1 ? 'try' : 'tries'}!</p>
            <button onClick={startGame} className="px-5 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>
              Play Again
            </button>
          </div>
        )}

        {gameState === 'lost' && (
          <div className="text-center space-y-3">
            <div className="text-4xl">😞</div>
            <p className="text-foreground font-semibold text-lg">Out of tries! The number was <span style={{ color: ACCENT }}>{secret}</span></p>
            <button onClick={startGame} className="px-5 py-2 rounded-lg text-sm font-semibold text-white" style={{ backgroundColor: ACCENT }}>
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="bg-muted/50 rounded-xl p-4 border border-border space-y-2">
          <h3 className="text-xs text-muted-foreground uppercase tracking-wider">Last {history.length} games</h3>
          <div className="space-y-1.5">
            {history.map((rec, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span>{rec.outcome === 'win' ? '✅' : '❌'}</span>
                  <span className="text-muted-foreground capitalize">{rec.difficulty}</span>
                  <span className="text-muted-foreground">answer: <span className="text-foreground">{rec.answer}</span></span>
                </div>
                <span className="text-muted-foreground text-xs">{rec.triesUsed}/{rec.maxTries} tries</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
