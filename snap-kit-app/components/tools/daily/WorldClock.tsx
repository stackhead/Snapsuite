import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';

const CITIES = [
  { name: 'Karachi',      tz: 'Asia/Karachi' },
  { name: 'London',       tz: 'Europe/London' },
  { name: 'New York',     tz: 'America/New_York' },
  { name: 'Dubai',        tz: 'Asia/Dubai' },
  { name: 'Tokyo',        tz: 'Asia/Tokyo' },
  { name: 'Sydney',       tz: 'Australia/Sydney' },
  { name: 'Paris',        tz: 'Europe/Paris' },
  { name: 'Los Angeles',  tz: 'America/Los_Angeles' },
];

function getTime(tz: string): string {
  return new Date().toLocaleTimeString('en-US', { timeZone: tz, hour12: false });
}

function getDate(tz: string): string {
  return new Date().toLocaleDateString('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function WorldClock() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>World Clock</Text>
        <Text style={styles.subtitle}>Live times across 8 cities</Text>
      </Card>

      {CITIES.map(city => (
        <Card key={city.name} style={styles.cityCard}>
          <View style={styles.cityLeft}>
            <Text style={styles.cityName}>{city.name}</Text>
            <Text style={styles.cityDate}>{getDate(city.tz)}</Text>
          </View>
          <Text style={styles.cityTime}>{getTime(city.tz)}</Text>
        </Card>
      ))}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:    { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle: { color: Colors.muted, fontSize: 13, marginTop: 4 },
  cityCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cityLeft: { flex: 1 },
  cityName: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  cityDate: { color: Colors.muted, fontSize: 12, marginTop: 3 },
  cityTime: { color: Colors.accent.blue, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
