import React, { useState, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import * as Haptics from 'expo-haptics';

const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

type CoinSide = 'HEADS' | 'TAILS';

export function CoinDice() {
  // Coin state
  const [coinResult, setCoinResult] = useState<CoinSide | null>(null);
  const [coinHistory, setCoinHistory] = useState<CoinSide[]>([]);
  const [coinFlipping, setCoinFlipping] = useState(false);
  const coinCycleRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Dice state
  const [diceCount, setDiceCount] = useState(2);
  const [diceValues, setDiceValues] = useState<number[]>([]);

  const flipCoin = useCallback(() => {
    if (coinFlipping) return;
    setCoinFlipping(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    let ticks = 0;
    const TOTAL = 10;
    coinCycleRef.current = setInterval(() => {
      setCoinResult(Math.random() < 0.5 ? 'HEADS' : 'TAILS');
      ticks++;
      if (ticks >= TOTAL) {
        clearInterval(coinCycleRef.current!);
        const final: CoinSide = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
        setCoinResult(final);
        setCoinHistory(prev => [final, ...prev].slice(0, 8));
        setCoinFlipping(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 100);
  }, [coinFlipping]);

  const rollDice = useCallback(() => {
    const values = Array.from({ length: diceCount }, () => Math.floor(Math.random() * 6) + 1);
    setDiceValues(values);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, [diceCount]);

  const diceSum = diceValues.reduce((a, b) => a + b, 0);

  return (
    <ScreenWrapper>
      {/* Coin Flip */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Coin Flip</Text>

        <View style={styles.coinDisplay}>
          <View style={[styles.coin, coinResult === 'HEADS' && styles.coinHeads, coinResult === 'TAILS' && styles.coinTails]}>
            <Text style={styles.coinEmoji}>🪙</Text>
            <Text style={styles.coinText}>
              {coinResult ?? '?'}
            </Text>
          </View>
        </View>

        <Button
          label={coinFlipping ? 'Flipping…' : 'Flip Coin'}
          onPress={flipCoin}
          disabled={coinFlipping}
          color={Colors.accent.yellow}
        />

        {coinHistory.length > 0 && (
          <View style={styles.historyRow}>
            {coinHistory.map((r, i) => (
              <View key={i} style={[styles.chip, r === 'HEADS' ? styles.chipH : styles.chipT]}>
                <Text style={styles.chipText}>{r === 'HEADS' ? 'H' : 'T'}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Dice Roller */}
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Dice Roller</Text>

        <View style={styles.stepperRow}>
          <Text style={styles.stepperLabel}>Number of dice</Text>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setDiceCount(d => Math.max(1, d - 1))}
              activeOpacity={0.7}
            >
              <Text style={styles.stepBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.stepValue}>{diceCount}</Text>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => setDiceCount(d => Math.min(6, d + 1))}
              activeOpacity={0.7}
            >
              <Text style={styles.stepBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Button label="Roll Dice" onPress={rollDice} color={Colors.accent.indigo} />

        {diceValues.length > 0 && (
          <>
            <View style={styles.diceRow}>
              {diceValues.map((v, i) => (
                <View key={i} style={styles.dieBox}>
                  <Text style={styles.dieFace}>{DICE_FACES[v - 1]}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.sumText}>Sum: <Text style={styles.sumValue}>{diceSum}</Text></Text>
          </>
        )}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  sectionTitle: {
    color: Colors.text,
    fontWeight: '700',
    fontSize: 16,
  },
  coinDisplay: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  coin: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinHeads: {
    borderColor: Colors.accent.yellow,
    backgroundColor: Colors.accent.yellow + '18',
  },
  coinTails: {
    borderColor: Colors.accent.indigo,
    backgroundColor: Colors.accent.indigo + '18',
  },
  coinEmoji: {
    fontSize: 28,
  },
  coinText: {
    color: Colors.text,
    fontWeight: '700',
    fontSize: 16,
    marginTop: 4,
  },
  historyRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  chip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipH: {
    backgroundColor: Colors.accent.yellow + '33',
    borderWidth: 1,
    borderColor: Colors.accent.yellow,
  },
  chipT: {
    backgroundColor: Colors.accent.indigo + '33',
    borderWidth: 1,
    borderColor: Colors.accent.indigo,
  },
  chipText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepperLabel: {
    color: Colors.muted,
    fontSize: 14,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 22,
  },
  stepValue: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    width: 28,
    textAlign: 'center',
  },
  diceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  dieBox: {
    width: 60,
    height: 60,
    backgroundColor: Colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dieFace: {
    fontSize: 36,
  },
  sumText: {
    color: Colors.muted,
    fontSize: 15,
    textAlign: 'center',
  },
  sumValue: {
    color: Colors.accent.green,
    fontWeight: '700',
    fontSize: 18,
  },
});
