import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import { useStorage } from '@/hooks/useStorage';

type CountdownEvent = { id: string; name: string; dateStr: string };

function parseDate(str: string): Date | null {
  // Accept DD/MM/YYYY
  const ddmm = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmm) {
    const d = new Date(parseInt(ddmm[3]), parseInt(ddmm[2]) - 1, parseInt(ddmm[1]));
    return isNaN(d.getTime()) ? null : d;
  }
  // Accept YYYY-MM-DD or other parseable
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function getCountdown(dateStr: string): { days: number; hours: number; mins: number; secs: number } | null {
  const target = parseDate(dateStr);
  if (!target) return null;
  const diff = target.getTime() - Date.now();
  if (diff <= 0) return null;
  const total = Math.floor(diff / 1000);
  return {
    days:  Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins:  Math.floor((total % 3600) / 60),
    secs:  total % 60,
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function sortByDate(arr: CountdownEvent[]): CountdownEvent[] {
  return [...arr].sort((a, b) => {
    const ta = parseDate(a.dateStr)?.getTime() ?? Infinity;
    const tb = parseDate(b.dateStr)?.getTime() ?? Infinity;
    return ta - tb;
  });
}

export function CountdownTimer() {
  const [events, setEvents] = useStorage<CountdownEvent[]>('snapkit_countdowns_rn', []);
  const [name, setName] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  function addEvent() {
    if (!name.trim()) { Alert.alert('Enter event name'); return; }
    if (!dateStr.trim()) { Alert.alert('Enter a date'); return; }
    const d = parseDate(dateStr.trim());
    if (!d) {
      Alert.alert('Invalid date', 'Use DD/MM/YYYY format, e.g. 31/12/2025');
      return;
    }
    const evt: CountdownEvent = { id: `${Date.now()}`, name: name.trim(), dateStr: dateStr.trim() };
    setEvents(prev => sortByDate([...prev, evt]));
    setName('');
    setDateStr('');
  }

  function deleteEvent(id: string) {
    Alert.alert('Delete event?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => setEvents(prev => prev.filter(e => e.id !== id)) },
    ]);
  }

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>Countdown Timer</Text>
        <Text style={styles.subtitle}>Track days to upcoming events</Text>
      </Card>

      {/* Add Event */}
      <Card>
        <Text style={styles.sectionLabel}>Add Event</Text>
        <Input
          label="Event name"
          value={name}
          onChangeText={setName}
          placeholder="Birthday, Launch, Holiday..."
          style={styles.inputSp}
        />
        <Input
          label="Date (DD/MM/YYYY)"
          value={dateStr}
          onChangeText={setDateStr}
          placeholder="31/12/2025"
          keyboardType="numbers-and-punctuation"
          style={styles.inputSp}
        />
        <Button label="Add Event" color={Colors.accent.purple} onPress={addEvent} />
      </Card>

      {/* Events */}
      {events.length === 0 && (
        <Card>
          <Text style={styles.emptyText}>No events yet. Add one above.</Text>
        </Card>
      )}

      {sortByDate(events).map(evt => {
        const cd = getCountdown(evt.dateStr);
        const passed = !cd;
        return (
          <Card key={evt.id} style={passed ? styles.passedCard : undefined}>
            <View style={styles.evtHeader}>
              <Text style={styles.evtName}>{evt.name}</Text>
              <TouchableOpacity onPress={() => deleteEvent(evt.id)}>
                <Text style={styles.deleteBtn}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.evtDate}>{evt.dateStr}</Text>
            {passed ? (
              <Text style={styles.passedText}>Event passed</Text>
            ) : (
              <View style={styles.cdRow}>
                <View style={styles.cdUnit}>
                  <Text style={styles.cdNum}>{cd!.days}</Text>
                  <Text style={styles.cdLabel}>days</Text>
                </View>
                <Text style={styles.cdSep}>:</Text>
                <View style={styles.cdUnit}>
                  <Text style={styles.cdNum}>{pad(cd!.hours)}</Text>
                  <Text style={styles.cdLabel}>hrs</Text>
                </View>
                <Text style={styles.cdSep}>:</Text>
                <View style={styles.cdUnit}>
                  <Text style={styles.cdNum}>{pad(cd!.mins)}</Text>
                  <Text style={styles.cdLabel}>min</Text>
                </View>
                <Text style={styles.cdSep}>:</Text>
                <View style={styles.cdUnit}>
                  <Text style={styles.cdNum}>{pad(cd!.secs)}</Text>
                  <Text style={styles.cdLabel}>sec</Text>
                </View>
              </View>
            )}
          </Card>
        );
      })}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:        { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:     { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel: { color: Colors.muted, fontSize: 12, marginBottom: 10 },
  inputSp:      { marginBottom: 10 },
  emptyText:    { color: Colors.muted, fontSize: 14, textAlign: 'center' },
  passedCard:   { borderColor: Colors.accent.red, backgroundColor: 'rgba(239,68,68,0.06)' },
  evtHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  evtName:      { color: Colors.text, fontSize: 16, fontWeight: '600', flex: 1 },
  deleteBtn:    { color: Colors.accent.red, fontSize: 14, padding: 4 },
  evtDate:      { color: Colors.muted, fontSize: 12, marginTop: 2, marginBottom: 10 },
  passedText:   { color: Colors.accent.red, fontSize: 15, fontWeight: '600' },
  cdRow:        { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cdUnit:       { alignItems: 'center', minWidth: 44 },
  cdNum:        { color: Colors.accent.purple, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cdLabel:      { color: Colors.muted, fontSize: 10 },
  cdSep:        { color: Colors.dim, fontSize: 20, fontWeight: '700', marginBottom: 10 },
});
