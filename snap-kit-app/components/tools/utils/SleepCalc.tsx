import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';

const CYCLE_MINUTES = 90;
const FALL_ASLEEP_MINUTES = 14;

function parseTime(hh: string, mm: string): { h: number; m: number } | null {
  const h = parseInt(hh, 10);
  const m = parseInt(mm, 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h, m };
}

function addMinutes(h: number, m: number, delta: number): { h: number; m: number } {
  const total = ((h * 60 + m + delta) % 1440 + 1440) % 1440;
  return { h: Math.floor(total / 60), m: total % 60 };
}

function formatTime(h: number, m: number): string {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh   = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${ampm}`;
}

function cycleLabel(cycles: number): string {
  const mins = cycles * CYCLE_MINUTES;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

type Mode = 'wake' | 'sleep';

export function SleepCalc() {
  const [mode, setMode]   = useState<Mode>('wake');
  const [hh, setHh]       = useState('07');
  const [mm, setMm]       = useState('00');

  const parsed = parseTime(hh, mm);

  const options = parsed
    ? [4, 5, 5, 6].map((cycles, i) => {
        const actualCycles = i === 1 ? 5 : i === 2 ? 5 : cycles; // 4,5,5,6 → gives variety
        const cycleCounts  = [4, 5, 5, 6];
        const c = cycleCounts[i];
        if (mode === 'wake') {
          // Count backwards from wake time: sleep time = wakeTime - cycles*90 - fallAsleep
          const totalBack = c * CYCLE_MINUTES + FALL_ASLEEP_MINUTES;
          const t = addMinutes(parsed.h, parsed.m, -totalBack);
          return { time: t, cycles: c };
        } else {
          // Count forward from sleep time: wake time = sleepTime + fallAsleep + cycles*90
          const totalFwd = FALL_ASLEEP_MINUTES + c * CYCLE_MINUTES;
          const t = addMinutes(parsed.h, parsed.m, totalFwd);
          return { time: t, cycles: c };
        }
      })
    : [];

  // Deduplicate if 5 appears twice
  const dedupedOptions = options.filter((o, i, arr) =>
    arr.findIndex(x => x.cycles === o.cycles && x.time.h === o.time.h && x.time.m === o.time.m) === i
  );
  // Ensure 4 options: if deduped < 4, pad with offset
  const finalOptions = (() => {
    const base = [4, 5, 6, 7];
    return base.map(c => {
      if (!parsed) return { time: { h: 0, m: 0 }, cycles: c };
      if (mode === 'wake') {
        const t = addMinutes(parsed.h, parsed.m, -(c * CYCLE_MINUTES + FALL_ASLEEP_MINUTES));
        return { time: t, cycles: c };
      } else {
        const t = addMinutes(parsed.h, parsed.m, FALL_ASLEEP_MINUTES + c * CYCLE_MINUTES);
        return { time: t, cycles: c };
      }
    });
  })();

  return (
    <ScreenWrapper>
      {/* Mode Toggle */}
      <Card>
        <View style={styles.modeRow}>
          {(['wake', 'sleep'] as Mode[]).map(m => (
            <TouchableOpacity
              key={m}
              style={[styles.modeBtn, mode === m && styles.modeBtnActive]}
              onPress={() => setMode(m)}
            >
              <Text style={[styles.modeBtnText, mode === m && styles.modeBtnTextActive]}>
                {m === 'wake' ? 'I want to wake at' : 'I want to sleep at'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Time Input */}
      <Card>
        <Text style={styles.label}>
          {mode === 'wake' ? 'Wake-up time' : 'Bedtime'}
        </Text>
        <View style={styles.timeRow}>
          <TextInput
            style={styles.timeInput}
            value={hh}
            onChangeText={v => setHh(v.replace(/[^0-9]/g, '').slice(0, 2))}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="HH"
            placeholderTextColor={Colors.dim}
          />
          <Text style={styles.timeSep}>:</Text>
          <TextInput
            style={styles.timeInput}
            value={mm}
            onChangeText={v => setMm(v.replace(/[^0-9]/g, '').slice(0, 2))}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="MM"
            placeholderTextColor={Colors.dim}
          />
        </View>
        <Text style={styles.hint}>24-hour format (00–23 : 00–59)</Text>
      </Card>

      {/* Results */}
      {parsed && (
        <View style={styles.optionsList}>
          <Text style={styles.sectionTitle}>
            {mode === 'wake'
              ? `Go to bed at…`
              : `Wake up at…`}
          </Text>
          {finalOptions.map(({ time, cycles }) => {
            const isBest = cycles === 6;
            return (
              <Card key={cycles} style={isBest ? styles.bestCard : undefined}>
                <View style={styles.optionRow}>
                  <View>
                    <Text style={[styles.optionTime, isBest && { color: Colors.accent.green }]}>
                      {formatTime(time.h, time.m)}
                    </Text>
                    <Text style={styles.optionMeta}>
                      {cycles} cycles · {cycleLabel(cycles)}
                    </Text>
                  </View>
                  {isBest && (
                    <View style={styles.bestBadge}>
                      <Text style={styles.bestBadgeText}>Recommended</Text>
                    </View>
                  )}
                </View>
              </Card>
            );
          })}
          <Text style={styles.footnote}>
            * Assumes ~{FALL_ASLEEP_MINUTES} min to fall asleep. Each sleep cycle is 90 minutes.
          </Text>
        </View>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  label:            { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  modeRow:          { flexDirection: 'row', gap: 8 },
  modeBtn:          { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  modeBtnActive:    { backgroundColor: Colors.accent.indigo, borderColor: Colors.accent.indigo },
  modeBtnText:      { color: Colors.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  modeBtnTextActive:{ color: '#fff' },
  timeRow:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  timeInput:        { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 16, paddingVertical: 12, color: Colors.text, fontSize: 36, fontWeight: '700', width: 80, textAlign: 'center' },
  timeSep:          { color: Colors.text, fontSize: 36, fontWeight: '700' },
  hint:             { color: Colors.dim, fontSize: 11, textAlign: 'center', marginTop: 8 },
  sectionTitle:     { color: Colors.muted, fontSize: 13, fontWeight: '600', marginBottom: 4 },
  optionsList:      { gap: 10 },
  optionRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionTime:       { color: Colors.text, fontSize: 26, fontWeight: '700' },
  optionMeta:       { color: Colors.muted, fontSize: 13, marginTop: 2 },
  bestCard:         { borderColor: Colors.accent.green },
  bestBadge:        { backgroundColor: Colors.accent.green + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  bestBadgeText:    { color: Colors.accent.green, fontSize: 11, fontWeight: '700' },
  footnote:         { color: Colors.dim, fontSize: 11, textAlign: 'center' },
});
