import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

type Mode = 'work' | 'short' | 'long';

const DURATIONS: Record<Mode, number> = {
  work:  25 * 60,
  short:  5 * 60,
  long:  15 * 60,
};

const MODE_LABELS: Record<Mode, string> = {
  work:  'Work',
  short: 'Short Break',
  long:  'Long Break',
};

const MODE_COLORS: Record<Mode, string> = {
  work:  Colors.accent.red,
  short: Colors.accent.green,
  long:  Colors.accent.blue,
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function PomodoroTimer() {
  const [mode, setMode]           = useState<Mode>('work');
  const [timeLeft, setTimeLeft]   = useState(DURATIONS.work);
  const [running, setRunning]     = useState(false);
  const [sessions, setSessions]   = useState(0); // completed work sessions

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const color = MODE_COLORS[mode];
  const total = DURATIONS[mode];
  const progress = 1 - timeLeft / total;

  // Circle params
  const RADIUS  = 90;
  const CIRCUM  = 2 * Math.PI * RADIUS;

  const clearTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const onComplete = useCallback(async () => {
    clearTimer();
    setRunning(false);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (mode === 'work') {
      setSessions(s => s + 1);
    }
  }, [mode]);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 1) {
            onComplete();
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    } else {
      clearTimer();
    }
    return clearTimer;
  }, [running, onComplete]);

  const switchMode = (m: Mode) => {
    clearTimer();
    setRunning(false);
    setMode(m);
    setTimeLeft(DURATIONS[m]);
  };

  const toggle = () => setRunning(r => !r);

  const reset = () => {
    clearTimer();
    setRunning(false);
    setTimeLeft(DURATIONS[mode]);
  };

  // Session dots: 4 dots per round, 5th triggers long break indicator
  const sessionDots = Array.from({ length: 4 }, (_, i) => i < (sessions % 4));
  const roundsComplete = Math.floor(sessions / 4);

  return (
    <ScreenWrapper>
      {/* Mode switcher */}
      <Card>
        <View style={styles.modeRow}>
          {(['work', 'short', 'long'] as Mode[]).map(m => (
            <TouchableOpacity
              key={m}
              style={[styles.modeBtn, mode === m && { backgroundColor: MODE_COLORS[m], borderColor: MODE_COLORS[m] }]}
              onPress={() => switchMode(m)}
            >
              <Text style={[styles.modeBtnText, mode === m && styles.modeBtnTextActive]}>
                {MODE_LABELS[m]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Circular timer */}
      <Card style={styles.timerCard}>
        <View style={styles.circleContainer}>
          {/* Background track */}
          <View style={[styles.circleTrack, { borderColor: color + '22' }]} />
          {/* Progress arc using a simple conic-style overlay with rotation */}
          <View
            style={[
              styles.circleProgress,
              {
                borderColor: color,
                // Simulate arc by rotating and clipping — use two half-circles technique
                transform: [{ rotate: `${progress * 360}deg` }],
                opacity: progress > 0 ? 1 : 0,
              },
            ]}
          />
          {/* Inner content */}
          <View style={styles.circleInner}>
            <Text style={[styles.timerText, { color }]}>{formatTime(timeLeft)}</Text>
            <Text style={styles.modeLabel}>{MODE_LABELS[mode]}</Text>
          </View>
        </View>
      </Card>

      {/* Controls */}
      <View style={styles.controlRow}>
        <Button
          label={running ? 'Pause' : timeLeft === DURATIONS[mode] ? 'Start' : 'Resume'}
          onPress={toggle}
          color={color}
          style={styles.mainBtn}
        />
        <Button
          label="Reset"
          onPress={reset}
          variant="outline"
          color={Colors.muted}
          style={styles.resetBtn}
        />
      </View>

      {/* Session tracker */}
      <Card>
        <Text style={styles.label}>Sessions</Text>
        <View style={styles.dotsRow}>
          {sessionDots.map((filled, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                filled
                  ? { backgroundColor: Colors.accent.red }
                  : { backgroundColor: 'rgba(255,255,255,0.08)' },
              ]}
            />
          ))}
          <Text style={styles.dotsNote}>
            {sessions % 4}/4 — Long break after 4
          </Text>
        </View>
        {roundsComplete > 0 && (
          <Text style={styles.roundsText}>
            {roundsComplete} full round{roundsComplete > 1 ? 's' : ''} completed today
          </Text>
        )}
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{sessions}</Text>
            <Text style={styles.statLabel}>Total Sessions</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{sessions * 25}m</Text>
            <Text style={styles.statLabel}>Focus Time</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{roundsComplete}</Text>
            <Text style={styles.statLabel}>Full Rounds</Text>
          </View>
        </View>
      </Card>

      {/* Duration reference */}
      <Card>
        <Text style={styles.label}>Timer Settings</Text>
        {(['work', 'short', 'long'] as Mode[]).map(m => (
          <View key={m} style={styles.settingRow}>
            <View style={[styles.settingDot, { backgroundColor: MODE_COLORS[m] }]} />
            <Text style={styles.settingName}>{MODE_LABELS[m]}</Text>
            <Text style={styles.settingDuration}>{DURATIONS[m] / 60} min</Text>
          </View>
        ))}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  modeRow:          { flexDirection: 'row', gap: 8 },
  modeBtn:          { flex: 1, paddingVertical: 9, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  modeBtnText:      { color: Colors.muted, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  modeBtnTextActive:{ color: '#fff' },
  timerCard:        { alignItems: 'center', paddingVertical: 32 },
  circleContainer:  { width: 200, height: 200, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  circleTrack:      { position: 'absolute', width: 196, height: 196, borderRadius: 98, borderWidth: 6 },
  circleProgress:   { position: 'absolute', width: 196, height: 196, borderRadius: 98, borderWidth: 6, borderTopColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: 'transparent' },
  circleInner:      { alignItems: 'center', justifyContent: 'center' },
  timerText:        { fontSize: 48, fontWeight: '800', letterSpacing: 2 },
  modeLabel:        { color: Colors.muted, fontSize: 13, marginTop: 4 },
  controlRow:       { flexDirection: 'row', gap: 10 },
  mainBtn:          { flex: 2 },
  resetBtn:         { flex: 1 },
  label:            { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  dotsRow:          { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  dot:              { width: 16, height: 16, borderRadius: 8 },
  dotsNote:         { color: Colors.dim, fontSize: 12, marginLeft: 4 },
  roundsText:       { color: Colors.accent.green, fontSize: 13, fontWeight: '600', marginBottom: 12 },
  statsRow:         { flexDirection: 'row', alignItems: 'center', paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  statItem:         { flex: 1, alignItems: 'center' },
  statValue:        { color: Colors.text, fontSize: 22, fontWeight: '700' },
  statLabel:        { color: Colors.muted, fontSize: 11, marginTop: 2 },
  statDivider:      { width: 1, height: 36, backgroundColor: Colors.border },
  settingRow:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 10 },
  settingDot:       { width: 8, height: 8, borderRadius: 4 },
  settingName:      { flex: 1, color: Colors.text, fontSize: 14 },
  settingDuration:  { color: Colors.muted, fontSize: 14 },
});
