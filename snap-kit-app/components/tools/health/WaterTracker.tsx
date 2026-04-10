import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';
import { useStorage } from '@/hooks/useStorage';
import { todayISO } from '@/lib/utils';

const GOAL = 8;
const ML_PER_GLASS = 250;

type WaterData = { date: string; count: number };

export function WaterTracker() {
  const [data, setData, loaded] = useStorage<WaterData>('snapkit_water_rn', { date: '', count: 0 });
  const [unit, setUnit] = useStorage<'glasses' | 'ml'>('snapkit_water_unit_rn', 'glasses');

  useEffect(() => {
    if (!loaded) return;
    const today = todayISO();
    if (data.date !== today) {
      setData({ date: today, count: 0 });
    }
  }, [loaded]);

  const count = data.count;
  const pct = Math.round((count / GOAL) * 100);
  const goalReached = count >= GOAL;

  function add() {
    if (count >= GOAL) return;
    setData(prev => ({ ...prev, count: prev.count + 1 }));
  }

  function undo() {
    if (count <= 0) return;
    setData(prev => ({ ...prev, count: Math.max(0, prev.count - 1) }));
  }

  const displayConsumed = unit === 'glasses' ? `${count}` : `${count * ML_PER_GLASS}`;
  const displayGoal = unit === 'glasses' ? `${GOAL}` : `${GOAL * ML_PER_GLASS}`;
  const displayUnit = unit === 'glasses' ? 'glasses' : 'ml';

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>Water Tracker</Text>
        <Text style={styles.subtitle}>Stay hydrated — 8 glasses a day</Text>
      </Card>

      {/* Unit Toggle */}
      <Card>
        <Text style={styles.sectionLabel}>Display unit</Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, unit === 'glasses' && styles.toggleActive]}
            onPress={() => setUnit('glasses')}
          >
            <Text style={[styles.toggleText, unit === 'glasses' && styles.toggleTextActive]}>
              Glasses
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, unit === 'ml' && styles.toggleActive]}
            onPress={() => setUnit('ml')}
          >
            <Text style={[styles.toggleText, unit === 'ml' && styles.toggleTextActive]}>
              ml
            </Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Stats */}
      <Card>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{displayConsumed}</Text>
            <Text style={styles.statLabel}>consumed ({displayUnit})</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{displayGoal}</Text>
            <Text style={styles.statLabel}>goal ({displayUnit})</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: Colors.accent.blue }]}>{pct}%</Text>
            <Text style={styles.statLabel}>complete</Text>
          </View>
        </View>
      </Card>

      {/* Glasses Visual */}
      <Card>
        <Text style={styles.sectionLabel}>Today's progress</Text>
        <View style={styles.glassesRow}>
          {Array.from({ length: GOAL }).map((_, i) => (
            <Text key={i} style={styles.glassEmoji}>
              {i < count ? '💧' : '🫙'}
            </Text>
          ))}
        </View>
      </Card>

      {/* Goal reached */}
      {goalReached && (
        <Card style={styles.goalCard}>
          <Text style={styles.goalText}>Goal reached! 🎉</Text>
          <Text style={styles.goalSub}>Great job staying hydrated today!</Text>
        </Card>
      )}

      {/* Controls */}
      <View style={styles.controlsRow}>
        <TouchableOpacity style={styles.undoBtn} onPress={undo} disabled={count === 0} activeOpacity={0.7}>
          <Text style={[styles.undoBtnText, count === 0 && styles.disabledText]}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.addBtn, goalReached && styles.addBtnDisabled]}
          onPress={add}
          disabled={goalReached}
          activeOpacity={0.75}
        >
          <Text style={styles.addBtnText}>+</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.hint}>Tap + to log a glass · Tap − to undo</Text>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:            { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:         { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel:     { color: Colors.muted, fontSize: 12, marginBottom: 10 },
  toggleRow:        { flexDirection: 'row', gap: 10 },
  toggleBtn:        { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' },
  toggleActive:     { borderColor: Colors.accent.blue, backgroundColor: 'rgba(59,130,246,0.15)' },
  toggleText:       { color: Colors.muted, fontSize: 14, fontWeight: '600' },
  toggleTextActive: { color: Colors.accent.blue },
  statsRow:         { flexDirection: 'row', alignItems: 'center' },
  statItem:         { flex: 1, alignItems: 'center' },
  statValue:        { color: Colors.text, fontSize: 22, fontWeight: '700' },
  statLabel:        { color: Colors.muted, fontSize: 11, marginTop: 2 },
  statDivider:      { width: 1, height: 40, backgroundColor: Colors.border },
  glassesRow:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', paddingTop: 4 },
  glassEmoji:       { fontSize: 30 },
  goalCard:         { borderColor: Colors.accent.green, backgroundColor: 'rgba(16,185,129,0.1)' },
  goalText:         { color: Colors.accent.green, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  goalSub:          { color: Colors.muted, fontSize: 13, textAlign: 'center', marginTop: 4 },
  controlsRow:      { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 24 },
  addBtn:           { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.accent.blue, alignItems: 'center', justifyContent: 'center' },
  addBtnDisabled:   { backgroundColor: Colors.dim },
  addBtnText:       { color: '#fff', fontSize: 40, fontWeight: '300', lineHeight: 48 },
  undoBtn:          { width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  undoBtnText:      { color: Colors.text, fontSize: 28, fontWeight: '300', lineHeight: 34 },
  disabledText:     { opacity: 0.3 },
  hint:             { color: Colors.dim, fontSize: 12, textAlign: 'center' },
});
