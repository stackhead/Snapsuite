import React, { useState, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

type Difficulty = 'Easy' | 'Medium' | 'Hard';
type GameState = 'idle' | 'playing' | 'won' | 'lost';

interface HistoryEntry {
  result: 'W' | 'L';
  answer: number;
  triesUsed: number;
  maxTries: number;
}

const DIFFICULTIES: Record<Difficulty, { max: number; tries: number }> = {
  Easy:   { max: 50,  tries: 10 },
  Medium: { max: 100, tries: 7 },
  Hard:   { max: 200, tries: 5 },
};

function randomInt(max: number) {
  return Math.floor(Math.random() * max) + 1;
}

export function NumberGuess() {
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [gameState, setGameState] = useState<GameState>('idle');
  const [secret, setSecret] = useState(0);
  const [triesLeft, setTriesLeft] = useState(0);
  const [maxTries, setMaxTries] = useState(0);
  const [guess, setGuess] = useState('');
  const [feedback, setFeedback] = useState('');
  const [feedbackColor, setFeedbackColor] = useState(Colors.muted);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const startGame = useCallback(() => {
    const cfg = DIFFICULTIES[difficulty];
    const num = randomInt(cfg.max);
    setSecret(num);
    setTriesLeft(cfg.tries);
    setMaxTries(cfg.tries);
    setGuess('');
    setFeedback(`Pick a number between 1 and ${cfg.max}`);
    setFeedbackColor(Colors.muted);
    setGameState('playing');
  }, [difficulty]);

  const submitGuess = useCallback(() => {
    const n = parseInt(guess, 10);
    if (isNaN(n)) {
      setFeedback('Enter a valid number');
      setFeedbackColor(Colors.accent.red);
      return;
    }
    const cfg = DIFFICULTIES[difficulty];
    if (n < 1 || n > cfg.max) {
      setFeedback(`Must be between 1 and ${cfg.max}`);
      setFeedbackColor(Colors.accent.red);
      return;
    }

    const newTriesLeft = triesLeft - 1;

    if (n === secret) {
      const triesUsed = maxTries - newTriesLeft;
      setFeedback(`🎉 Correct in ${triesUsed} ${triesUsed === 1 ? 'try' : 'tries'}!`);
      setFeedbackColor(Colors.accent.green);
      setGameState('won');
      setTriesLeft(newTriesLeft);
      setHistory(prev => [{ result: 'W' as const, answer: secret, triesUsed, maxTries }, ...prev].slice(0, 5));
    } else if (newTriesLeft === 0) {
      setFeedback(`Answer was ${secret}`);
      setFeedbackColor(Colors.accent.red);
      setGameState('lost');
      setTriesLeft(0);
      setHistory(prev => [{ result: 'L' as const, answer: secret, triesUsed: maxTries, maxTries }, ...prev].slice(0, 5));
    } else {
      if (n > secret) {
        setFeedback('Too high! ↓');
        setFeedbackColor(Colors.accent.orange);
      } else {
        setFeedback('Too low! ↑');
        setFeedbackColor(Colors.accent.blue);
      }
      setTriesLeft(newTriesLeft);
    }
    setGuess('');
  }, [guess, secret, triesLeft, maxTries, difficulty]);

  const cfg = DIFFICULTIES[difficulty];

  return (
    <ScreenWrapper>
      {/* Difficulty */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Difficulty</Text>
        <View style={styles.diffRow}>
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map(d => (
            <TouchableOpacity
              key={d}
              style={[styles.diffBtn, difficulty === d && styles.diffBtnActive]}
              onPress={() => { setDifficulty(d); setGameState('idle'); setFeedback(''); }}
              activeOpacity={0.7}
              disabled={gameState === 'playing'}
            >
              <Text style={[styles.diffBtnText, difficulty === d && styles.diffBtnTextActive]}>{d}</Text>
              <Text style={styles.diffSub}>1–{DIFFICULTIES[d].max}, {DIFFICULTIES[d].tries} tries</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Game area */}
      <Card style={styles.card}>
        {gameState === 'idle' ? (
          <Button label="Start Game" onPress={startGame} color={Colors.accent.green} />
        ) : (
          <>
            {/* Tries remaining */}
            <View style={styles.triesRow}>
              <Text style={styles.triesLabel}>Tries remaining: </Text>
              <Text style={styles.triesValue}>{triesLeft}/{maxTries}</Text>
            </View>
            <View style={styles.dotsRow}>
              {Array.from({ length: maxTries }).map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i < triesLeft ? styles.dotFull : styles.dotEmpty]}
                />
              ))}
            </View>

            {/* Feedback */}
            {feedback !== '' && (
              <Text style={[styles.feedback, { color: feedbackColor }]}>{feedback}</Text>
            )}

            {/* Input */}
            {(gameState === 'playing') && (
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.guessInput}
                  value={guess}
                  onChangeText={setGuess}
                  placeholder={`1–${cfg.max}`}
                  placeholderTextColor={Colors.dim}
                  keyboardType="number-pad"
                  onSubmitEditing={submitGuess}
                  returnKeyType="done"
                />
                <Button label="Guess" onPress={submitGuess} style={styles.guessBtn} />
              </View>
            )}

            {/* Play again */}
            {(gameState === 'won' || gameState === 'lost') && (
              <Button
                label="Play Again"
                onPress={startGame}
                color={gameState === 'won' ? Colors.accent.green : Colors.accent.indigo}
              />
            )}
          </>
        )}
      </Card>

      {/* History */}
      {history.length > 0 && (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Last {history.length} Games</Text>
          {history.map((h, i) => (
            <View key={i} style={styles.histRow}>
              <View style={[styles.wlBadge, h.result === 'W' ? styles.wBadge : styles.lBadge]}>
                <Text style={styles.wlText}>{h.result}</Text>
              </View>
              <Text style={styles.histText}>Answer: <Text style={styles.histVal}>{h.answer}</Text></Text>
              <Text style={styles.histText}>Tries: <Text style={styles.histVal}>{h.triesUsed}/{h.maxTries}</Text></Text>
            </View>
          ))}
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  sectionTitle: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  diffRow: {
    flexDirection: 'row',
    gap: 8,
  },
  diffBtn: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    alignItems: 'center',
  },
  diffBtnActive: {
    borderColor: Colors.accent.blue,
    backgroundColor: Colors.accent.blue + '22',
  },
  diffBtnText: {
    color: Colors.muted,
    fontWeight: '600',
    fontSize: 14,
  },
  diffBtnTextActive: {
    color: Colors.accent.blue,
  },
  diffSub: {
    color: Colors.dim,
    fontSize: 11,
    marginTop: 2,
  },
  triesRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  triesLabel: {
    color: Colors.muted,
    fontSize: 14,
  },
  triesValue: {
    color: Colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotFull: {
    backgroundColor: Colors.accent.green,
  },
  dotEmpty: {
    backgroundColor: Colors.dim,
  },
  feedback: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 4,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  guessInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 18,
    fontWeight: '600',
    backgroundColor: Colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 16,
    textAlign: 'center',
  },
  guessBtn: {
    paddingHorizontal: 24,
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  wlBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wBadge: {
    backgroundColor: Colors.accent.green + '33',
    borderWidth: 1,
    borderColor: Colors.accent.green,
  },
  lBadge: {
    backgroundColor: Colors.accent.red + '33',
    borderWidth: 1,
    borderColor: Colors.accent.red,
  },
  wlText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  histText: {
    color: Colors.muted,
    fontSize: 13,
  },
  histVal: {
    color: Colors.text,
    fontWeight: '600',
  },
});
