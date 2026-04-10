import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const NUMBERS   = '0123456789';
const SYMBOLS   = '!@#$%^&*()_+-=[]{}|;:,.<>?';

function generatePassword(length: number, upper: boolean, lower: boolean, nums: boolean, syms: boolean): string {
  let charset = '';
  if (upper) charset += UPPERCASE;
  if (lower) charset += LOWERCASE;
  if (nums)  charset += NUMBERS;
  if (syms)  charset += SYMBOLS;
  if (!charset) charset = LOWERCASE;
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset.charAt(Math.floor(Math.random() * charset.length));
  }
  return result;
}

function getStrength(length: number, charsetCount: number): { label: string; color: string; width: number } {
  const score = (length >= 16 ? 2 : length >= 12 ? 1 : 0) + (charsetCount >= 4 ? 2 : charsetCount >= 3 ? 1 : charsetCount >= 2 ? 1 : 0);
  if (score <= 1) return { label: 'Weak',   color: Colors.accent.red,    width: 0.25 };
  if (score === 2) return { label: 'Fair',   color: Colors.accent.orange, width: 0.5  };
  if (score === 3) return { label: 'Good',   color: Colors.accent.yellow, width: 0.75 };
  return              { label: 'Strong', color: Colors.accent.green,  width: 1.0  };
}

export function PasswordTool() {
  const [length, setLength]   = useState(16);
  const [upper, setUpper]     = useState(true);
  const [lower, setLower]     = useState(true);
  const [nums, setNums]       = useState(true);
  const [syms, setSyms]       = useState(true);
  const [password, setPassword] = useState('');
  const [copied, setCopied]   = useState(false);

  const charsetCount = [upper, lower, nums, syms].filter(Boolean).length;
  const strength = password ? getStrength(length, charsetCount) : null;

  const generate = useCallback(() => {
    setPassword(generatePassword(length, upper, lower, nums, syms));
    setCopied(false);
  }, [length, upper, lower, nums, syms]);

  const copy = async () => {
    if (!password) return;
    await Clipboard.setStringAsync(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggle = (fn: (v: boolean) => void, current: boolean) => {
    const active = [upper, lower, nums, syms].filter(Boolean).length;
    if (current && active === 1) return;
    fn(!current);
  };

  return (
    <ScreenWrapper>
      {/* Length */}
      <Card>
        <Text style={styles.sectionLabel}>Password Length</Text>
        <View style={styles.row}>
          <TouchableOpacity style={styles.stepBtn} onPress={() => setLength(l => Math.max(8, l - 1))}>
            <Text style={styles.stepBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.lengthValue}>{length}</Text>
          <TouchableOpacity style={styles.stepBtn} onPress={() => setLength(l => Math.min(64, l + 1))}>
            <Text style={styles.stepBtnText}>+</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.trackBar}>
          <View style={[styles.trackFill, { width: `${((length - 8) / 56) * 100}%` }]} />
        </View>
        <Text style={styles.trackHint}>8 — 64 characters</Text>
      </Card>

      {/* Toggles */}
      <Card>
        <Text style={styles.sectionLabel}>Character Types</Text>
        <View style={styles.toggleGrid}>
          {([
            { label: 'Uppercase (A-Z)', value: upper, set: setUpper },
            { label: 'Lowercase (a-z)', value: lower, set: setLower },
            { label: 'Numbers (0-9)',   value: nums,  set: setNums  },
            { label: 'Symbols (!@#…)', value: syms,  set: setSyms  },
          ] as const).map(({ label, value, set }) => (
            <TouchableOpacity
              key={label}
              style={[styles.toggleRow]}
              onPress={() => toggle(set as (v: boolean) => void, value)}
            >
              <View style={[styles.toggleBox, value && styles.toggleBoxOn]}>
                {value && <Text style={styles.toggleCheck}>✓</Text>}
              </View>
              <Text style={styles.toggleLabel}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Generate */}
      <Button label="Generate Password" onPress={generate} color={Colors.accent.blue} />

      {/* Output */}
      {password !== '' && (
        <Card>
          <Text style={styles.passwordText} selectable>{password}</Text>
          {strength && (
            <View style={styles.strengthRow}>
              <View style={styles.strengthTrack}>
                <View style={[styles.strengthFill, { width: `${strength.width * 100}%`, backgroundColor: strength.color }]} />
              </View>
              <Text style={[styles.strengthLabel, { color: strength.color }]}>{strength.label}</Text>
            </View>
          )}
          <Button
            label={copied ? 'Copied!' : 'Copy Password'}
            onPress={copy}
            variant="outline"
            color={copied ? Colors.accent.green : Colors.accent.blue}
            style={styles.copyBtn}
          />
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  sectionLabel:  { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  row:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  stepBtn:       { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  stepBtnText:   { color: Colors.text, fontSize: 22, fontWeight: '300', lineHeight: 26 },
  lengthValue:   { color: Colors.text, fontSize: 32, fontWeight: '700', minWidth: 52, textAlign: 'center' },
  trackBar:      { height: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, marginTop: 12, overflow: 'hidden' },
  trackFill:     { height: '100%', backgroundColor: Colors.accent.blue, borderRadius: 2 },
  trackHint:     { color: Colors.dim, fontSize: 11, textAlign: 'center', marginTop: 6 },
  toggleGrid:    { gap: 10 },
  toggleRow:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleBox:     { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.dim, alignItems: 'center', justifyContent: 'center' },
  toggleBoxOn:   { backgroundColor: Colors.accent.blue, borderColor: Colors.accent.blue },
  toggleCheck:   { color: '#fff', fontSize: 13, fontWeight: '700' },
  toggleLabel:   { color: Colors.text, fontSize: 14 },
  passwordText:  { fontFamily: 'monospace', fontSize: 16, color: Colors.text, letterSpacing: 1, lineHeight: 24, textAlign: 'center', marginBottom: 14 },
  strengthRow:   { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  strengthTrack: { flex: 1, height: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' },
  strengthFill:  { height: '100%', borderRadius: 2 },
  strengthLabel: { fontSize: 12, fontWeight: '600', minWidth: 44 },
  copyBtn:       { marginTop: 4 },
});
