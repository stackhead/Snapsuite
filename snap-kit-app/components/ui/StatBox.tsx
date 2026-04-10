import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';

interface StatBoxProps { label: string; value: string; color?: string; }

export function StatBox({ label, value, color }: StatBoxProps) {
  return (
    <View style={styles.box}>
      <Text style={[styles.value, color ? { color } : {}]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box:   { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, padding: 12, alignItems: 'center' },
  value: { color: Colors.text, fontSize: 20, fontWeight: '700', marginBottom: 2 },
  label: { color: Colors.muted, fontSize: 11, textAlign: 'center' },
});
