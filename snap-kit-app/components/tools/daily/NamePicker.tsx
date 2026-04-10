import React, { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import * as Haptics from 'expo-haptics';

const TEAM_COLORS = [
  Colors.accent.blue,
  Colors.accent.green,
  Colors.accent.orange,
  Colors.accent.purple,
  Colors.accent.pink,
  Colors.accent.teal,
  Colors.accent.yellow,
  Colors.accent.red,
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function NamePicker() {
  const [rawNames, setRawNames] = useState('');
  const [mode, setMode] = useState<'pick' | 'teams'>('pick');
  const [teamCount, setTeamCount] = useState('2');
  const [winner, setWinner] = useState<string | null>(null);
  const [animName, setAnimName] = useState<string | null>(null);
  const [teams, setTeams] = useState<string[][]>([]);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function getNames(): string[] {
    return rawNames
      .split('\n')
      .map(n => n.trim())
      .filter(n => n.length > 0);
  }

  function pickRandom() {
    const names = getNames();
    if (names.length < 2) {
      Alert.alert('Need names', 'Enter at least 2 names (one per line).');
      return;
    }
    setWinner(null);
    setTeams([]);
    setRunning(true);

    let elapsed = 0;
    intervalRef.current = setInterval(() => {
      setAnimName(names[Math.floor(Math.random() * names.length)]);
      elapsed += 80;
      if (elapsed >= 1500) {
        clearInterval(intervalRef.current!);
        const picked = names[Math.floor(Math.random() * names.length)];
        setAnimName(null);
        setWinner(picked);
        setRunning(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 80);
  }

  function splitTeams() {
    const names = getNames();
    const n = parseInt(teamCount);
    if (isNaN(n) || n < 2) { Alert.alert('Invalid', 'Team count must be 2 or more.'); return; }
    if (names.length < n) { Alert.alert('Not enough names', `Need at least ${n} names.`); return; }
    setWinner(null);
    const shuffled = shuffle(names);
    const result: string[][] = Array.from({ length: n }, () => []);
    shuffled.forEach((name, i) => result[i % n].push(name));
    setTeams(result);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>Name Picker</Text>
        <Text style={styles.subtitle}>Random winner picker and team splitter</Text>
      </Card>

      {/* Names Input */}
      <Card>
        <Text style={styles.sectionLabel}>Names (one per line)</Text>
        <TextInput
          style={styles.namesInput}
          value={rawNames}
          onChangeText={setRawNames}
          multiline
          numberOfLines={6}
          placeholder={'Alice\nBob\nCarol\nDave'}
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
        />
        <Text style={styles.countHint}>{getNames().length} names entered</Text>
      </Card>

      {/* Mode Toggle */}
      <Card>
        <View style={styles.modeRow}>
          <TouchableOpacity
            style={[styles.modeBtn, mode === 'pick' && styles.modeBtnActive]}
            onPress={() => { setMode('pick'); setTeams([]); setWinner(null); }}
          >
            <Text style={[styles.modeBtnText, mode === 'pick' && styles.modeBtnTextActive]}>
              Pick Winner
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeBtn, mode === 'teams' && styles.modeBtnActive]}
            onPress={() => { setMode('teams'); setWinner(null); setAnimName(null); }}
          >
            <Text style={[styles.modeBtnText, mode === 'teams' && styles.modeBtnTextActive]}>
              Split Teams
            </Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Pick Mode */}
      {mode === 'pick' && (
        <>
          <Button
            label={running ? 'Picking...' : 'Pick Random'}
            color={Colors.accent.indigo}
            onPress={pickRandom}
            disabled={running}
          />

          {animName !== null && running && (
            <Card style={styles.animCard}>
              <Text style={styles.animName}>{animName}</Text>
            </Card>
          )}

          {winner !== null && !running && (
            <Card style={styles.winnerCard}>
              <Text style={styles.winnerEmoji}>🏆</Text>
              <Text style={styles.winnerLabel}>Winner</Text>
              <Text style={styles.winnerName}>{winner}</Text>
            </Card>
          )}
        </>
      )}

      {/* Teams Mode */}
      {mode === 'teams' && (
        <>
          <Card>
            <Text style={styles.sectionLabel}>Number of teams</Text>
            <TextInput
              style={styles.teamCountInput}
              value={teamCount}
              onChangeText={setTeamCount}
              keyboardType="numeric"
              placeholderTextColor={Colors.dim}
              placeholder="2"
            />
          </Card>

          <Button label="Split into Teams" color={Colors.accent.teal} onPress={splitTeams} />

          {teams.map((team, idx) => (
            <Card
              key={idx}
              style={[styles.teamCard, { borderColor: TEAM_COLORS[idx % TEAM_COLORS.length] }]}
            >
              <Text style={[styles.teamTitle, { color: TEAM_COLORS[idx % TEAM_COLORS.length] }]}>
                Team {idx + 1}
              </Text>
              {team.map((name, ni) => (
                <Text key={ni} style={styles.teamMember}>• {name}</Text>
              ))}
            </Card>
          ))}
        </>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:              { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:           { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel:       { color: Colors.muted, fontSize: 12, marginBottom: 10 },
  namesInput:         { backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, padding: 12, color: Colors.text, fontSize: 14, minHeight: 120 },
  countHint:          { color: Colors.dim, fontSize: 12, marginTop: 8, textAlign: 'right' },
  modeRow:            { flexDirection: 'row', gap: 10 },
  modeBtn:            { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' },
  modeBtnActive:      { borderColor: Colors.accent.indigo, backgroundColor: 'rgba(99,102,241,0.15)' },
  modeBtnText:        { color: Colors.muted, fontSize: 14, fontWeight: '600' },
  modeBtnTextActive:  { color: Colors.accent.indigo },
  animCard:           { alignItems: 'center', borderColor: Colors.accent.indigo, backgroundColor: 'rgba(99,102,241,0.1)' },
  animName:           { color: Colors.accent.indigo, fontSize: 28, fontWeight: '700' },
  winnerCard:         { alignItems: 'center', borderColor: Colors.accent.yellow, backgroundColor: 'rgba(234,179,8,0.08)' },
  winnerEmoji:        { fontSize: 48, marginBottom: 4 },
  winnerLabel:        { color: Colors.muted, fontSize: 13 },
  winnerName:         { color: Colors.accent.yellow, fontSize: 32, fontWeight: '700', marginTop: 4 },
  teamCountInput:     { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10, color: Colors.text, fontSize: 18, textAlign: 'center' },
  teamCard:           { borderWidth: 1 },
  teamTitle:          { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  teamMember:         { color: Colors.text, fontSize: 14, paddingVertical: 3 },
});
