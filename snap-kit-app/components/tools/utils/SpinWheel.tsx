import React, { useState, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, Animated } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

const DEFAULT_ITEMS = ['Yes', 'No', 'Maybe', 'Definitely', 'Never', 'Ask again'];

const ITEM_COLORS = [
  Colors.accent.blue,
  Colors.accent.green,
  Colors.accent.yellow,
  Colors.accent.purple,
  Colors.accent.orange,
  Colors.accent.pink,
  Colors.accent.teal,
  Colors.accent.red,
];

export function SpinWheel() {
  const [items, setItems]       = useState<string[]>(DEFAULT_ITEMS);
  const [newItem, setNewItem]   = useState('');
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner]     = useState<string | null>(null);
  const [displayIdx, setDisplayIdx] = useState<number>(0);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scaleAnim   = useRef(new Animated.Value(1)).current;

  const addItem = () => {
    const trimmed = newItem.trim();
    if (!trimmed || items.includes(trimmed)) return;
    setItems(prev => [...prev, trimmed]);
    setNewItem('');
  };

  const removeItem = (idx: number) => {
    if (items.length <= 2) return;
    setItems(prev => prev.filter((_, i) => i !== idx));
  };

  const spin = useCallback(() => {
    if (spinning || items.length < 2) return;
    setSpinning(true);
    setWinner(null);

    const totalMs    = 2500;
    const startTime  = Date.now();
    let   interval   = 60;

    const tick = () => {
      const elapsed  = Date.now() - startTime;
      const progress = elapsed / totalMs;

      setDisplayIdx(Math.floor(Math.random() * items.length));

      if (progress < 1) {
        // Ease out: slow down toward the end
        interval = 60 + progress * progress * 300;
        intervalRef.current = setTimeout(tick, interval);
      } else {
        const winnerIdx = Math.floor(Math.random() * items.length);
        setDisplayIdx(winnerIdx);
        setWinner(items[winnerIdx]);
        setSpinning(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Animated.sequence([
          Animated.spring(scaleAnim, { toValue: 1.12, useNativeDriver: true }),
          Animated.spring(scaleAnim, { toValue: 1,    useNativeDriver: true }),
        ]).start();
      }
    };

    intervalRef.current = setTimeout(tick, interval);
  }, [spinning, items, scaleAnim]);

  const reset = () => {
    if (intervalRef.current) clearTimeout(intervalRef.current);
    setSpinning(false);
    setWinner(null);
    setDisplayIdx(0);
  };

  return (
    <ScreenWrapper>
      {/* Display */}
      <Card style={styles.displayCard}>
        <Text style={styles.displayLabel}>
          {spinning ? 'Spinning…' : winner ? 'Winner!' : 'Press SPIN to start'}
        </Text>
        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <View style={[
            styles.displayCircle,
            { borderColor: spinning
                ? ITEM_COLORS[displayIdx % ITEM_COLORS.length]
                : winner
                  ? Colors.accent.green
                  : Colors.border
            }
          ]}>
            <Text
              style={[
                styles.displayText,
                { color: spinning
                    ? ITEM_COLORS[displayIdx % ITEM_COLORS.length]
                    : winner
                      ? Colors.accent.green
                      : Colors.muted
                }
              ]}
              numberOfLines={2}
              adjustsFontSizeToFit
            >
              {spinning
                ? items[displayIdx]
                : winner
                  ? winner
                  : items[0]}
            </Text>
          </View>
        </Animated.View>
        {winner && (
          <Text style={styles.celebrationText}>Congratulations! 🎉</Text>
        )}
      </Card>

      {/* Controls */}
      <View style={styles.controlRow}>
        <Button
          label={spinning ? 'Spinning…' : 'SPIN'}
          onPress={spin}
          disabled={spinning || items.length < 2}
          color={Colors.accent.purple}
          style={styles.spinBtn}
        />
        <Button
          label="Reset"
          onPress={reset}
          variant="outline"
          color={Colors.muted}
          style={styles.resetBtn}
        />
      </View>

      {/* Items list */}
      <Card>
        <Text style={styles.label}>Items ({items.length})</Text>
        <View style={styles.addRow}>
          <TextInput
            style={styles.addInput}
            value={newItem}
            onChangeText={setNewItem}
            placeholder="Add an item…"
            placeholderTextColor={Colors.dim}
            onSubmitEditing={addItem}
            returnKeyType="done"
          />
          <TouchableOpacity style={styles.addBtn} onPress={addItem}>
            <Text style={styles.addBtnText}>+</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.chipWrap}>
          {items.map((item, i) => (
            <View key={i} style={[styles.chip, { borderColor: ITEM_COLORS[i % ITEM_COLORS.length] + '66' }]}>
              <Text style={[styles.chipText, { color: ITEM_COLORS[i % ITEM_COLORS.length] }]}>{item}</Text>
              <TouchableOpacity onPress={() => removeItem(i)} disabled={items.length <= 2}>
                <Text style={[styles.chipRemove, items.length <= 2 && { opacity: 0.2 }]}>×</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
        {items.length <= 2 && (
          <Text style={styles.minNote}>Minimum 2 items required</Text>
        )}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  displayCard:    { alignItems: 'center', paddingVertical: 28 },
  displayLabel:   { color: Colors.muted, fontSize: 13, marginBottom: 20 },
  displayCircle:  { width: 180, height: 180, borderRadius: 90, borderWidth: 3, alignItems: 'center', justifyContent: 'center', padding: 16 },
  displayText:    { fontSize: 28, fontWeight: '800', textAlign: 'center' },
  celebrationText:{ color: Colors.accent.yellow, fontSize: 16, fontWeight: '700', marginTop: 16 },
  controlRow:     { flexDirection: 'row', gap: 10 },
  spinBtn:        { flex: 2 },
  resetBtn:       { flex: 1 },
  label:          { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  addRow:         { flexDirection: 'row', gap: 8, marginBottom: 12 },
  addInput:       { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 8, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 8, color: Colors.text, fontSize: 14 },
  addBtn:         { width: 40, height: 40, borderRadius: 8, backgroundColor: Colors.accent.purple, alignItems: 'center', justifyContent: 'center' },
  addBtnText:     { color: '#fff', fontSize: 22, fontWeight: '300', lineHeight: 26 },
  chipWrap:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip:           { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, gap: 6 },
  chipText:       { fontSize: 13, fontWeight: '600' },
  chipRemove:     { color: Colors.muted, fontSize: 18, lineHeight: 20 },
  minNote:        { color: Colors.dim, fontSize: 11, marginTop: 8, textAlign: 'center' },
});
