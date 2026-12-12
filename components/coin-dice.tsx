'use client';

import { useState, useRef } from 'react';
import { Dices } from 'lucide-react';

const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const ACCENT = 'rgb(234,179,8)';

type CoinResult = 'H' | 'T';

export function CoinDice() {
  const [flipping, setFlipping] = useState(false);
  const [coinResult, setCoinResult] = useState<'Heads' | 'Tails' | null>(null);
  const [coinHistory, setCoinHistory] = useState<CoinResult[]>([]);

  const [diceCount, setDiceCount] = useState(2);
  const [rolling, setRolling] = useState(false);
  const [diceResults, setDiceResults] = useState<number[]>([]);
  const [showDice, setShowDice] = useState(false);

  const flipCoin = () => {
    if (flipping) return;
    setFlipping(true);
    setTimeout(() => {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      setCoinResult(result);
      const r: CoinResult = result === 'Heads' ? 'H' : 'T';
      setCoinHistory(prev => [r, ...prev].slice(0, 10));
      setFlipping(false);
    }, 650);
  };

  const rollDice = () => {
    if (rolling) return;
    setRolling(true);
    setShowDice(false);
    setTimeout(() => {
      const results = Array.from({ length: diceCount }, () => Math.floor(Math.random() * 6) + 1);
      setDiceResults(results);
      setShowDice(true);
      setRolling(false);
    }, 450);
  };

  const total = diceResults.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Dices className="h-5 w-5" style={{ color: ACCENT }} />
        Coin &amp; Dice
      </h2>

      {/* Coin Flip Section */}
      <div className="bg-muted/50 rounded-xl p-5 border border-border space-y-4">
        <h3 className="text-sm font-medium text-foreground/80 uppercase tracking-wider">Coin Flip</h3>

        <div className="flex flex-col items-center gap-4">
          {/* Coin */}
          <div
            className="w-24 h-24 rounded-full flex items-center justify-center text-5xl cursor-pointer select-none"
            style={{
              background: `radial-gradient(circle at 35% 35%, rgb(253,224,71), rgb(161,120,0))`,
              boxShadow: `0 4px 20px rgba(234,179,8,0.4)`,
              transition: 'transform 0.65s cubic-bezier(0.4,0,0.2,1)',
              transform: flipping ? 'rotateY(720deg) scale(1.1)' : 'rotateY(0deg) scale(1)',
            }}
            onClick={flipCoin}
          >
            {coinResult === null ? '🪙' : coinResult === 'Heads' ? '👑' : '🦅'}
          </div>

          {coinResult && !flipping && (
            <p className="text-lg font-semibold" style={{ color: ACCENT }}>
              {coinResult}!
            </p>
          )}

          <button
            onClick={flipCoin}
            disabled={flipping}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-black transition-all disabled:opacity-50"
            style={{ backgroundColor: ACCENT }}
          >
            {flipping ? 'Flipping…' : 'Flip Coin'}
          </button>
        </div>

        {/* History pills */}
        {coinHistory.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="text-xs text-muted-foreground self-center">Last {coinHistory.length}:</span>
            {coinHistory.map((r, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-full text-xs font-semibold"
                style={{
                  backgroundColor: r === 'H' ? 'rgba(234,179,8,0.2)' : 'rgba(148,163,184,0.15)',
                  color: r === 'H' ? ACCENT : 'rgb(148,163,184)',
                }}
              >
                {r}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Dice Roller Section */}
      <div className="bg-muted/50 rounded-xl p-5 border border-border space-y-4">
        <h3 className="text-sm font-medium text-foreground/80 uppercase tracking-wider">Dice Roller</h3>

        {/* Dice count selector */}
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">Number of dice:</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDiceCount(c => Math.max(1, c - 1))}
              className="w-7 h-7 rounded-md bg-muted text-foreground hover:bg-muted transition-colors flex items-center justify-center text-lg font-bold"
            >
              −
            </button>
            <span className="w-6 text-center text-foreground font-semibold">{diceCount}</span>
            <button
              onClick={() => setDiceCount(c => Math.min(6, c + 1))}
              className="w-7 h-7 rounded-md bg-muted text-foreground hover:bg-muted transition-colors flex items-center justify-center text-lg font-bold"
            >
              +
            </button>
          </div>
        </div>

        {/* Dice faces */}
        {showDice && diceResults.length > 0 && (
          <div className="flex flex-wrap gap-3 justify-center">
            {diceResults.map((val, i) => (
              <div
                key={i}
                className="w-14 h-14 rounded-xl bg-muted border border-input flex items-center justify-center text-3xl"
                style={{
                  animation: rolling ? 'none' : undefined,
                  boxShadow: `0 2px 12px rgba(234,179,8,0.2)`,
                }}
              >
                {DICE_FACES[val - 1]}
              </div>
            ))}
          </div>
        )}

        {showDice && diceResults.length > 1 && (
          <p className="text-center text-sm text-foreground/80">
            Total: <span className="font-bold text-lg" style={{ color: ACCENT }}>{total}</span>
          </p>
        )}

        <button
          onClick={rollDice}
          disabled={rolling}
          className="w-full px-5 py-2.5 rounded-lg text-sm font-semibold text-black transition-all disabled:opacity-50"
          style={{ backgroundColor: ACCENT }}
        >
          {rolling ? 'Rolling…' : 'Roll Dice'}
        </button>
      </div>
    </div>
  );
}
