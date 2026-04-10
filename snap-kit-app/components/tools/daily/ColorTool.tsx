import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';
import { useStorage } from '@/hooks/useStorage';
import * as Clipboard from 'expo-clipboard';

const PRESETS = ['#3B82F6', '#10B981', '#EAB308', '#EF4444', '#A855F7', '#F97316'];

// HEX -> RGB
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  if (isNaN(num)) return null;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

// RGB -> HSL
function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rr: h = ((gg - bb) / d + (gg < bb ? 6 : 0)) / 6; break;
    case gg: h = ((bb - rr) / d + 2) / 6; break;
    case bb: h = ((rr - gg) / d + 4) / 6; break;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function isValidHex(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex);
}

export function ColorTool() {
  const [hex, setHex] = useState('#3B82F6');
  const [input, setInput] = useState('#3B82F6');
  const [recent, setRecent] = useStorage<string[]>('snapkit_colors_rn', []);

  const rgb = hexToRgb(hex);
  const hsl = rgb ? rgbToHsl(rgb.r, rgb.g, rgb.b) : null;

  function applyColor(color: string) {
    const norm = (color.startsWith('#') ? color : `#${color}`).toUpperCase();
    if (!isValidHex(norm)) {
      Alert.alert('Invalid hex', 'Enter a valid 6-digit hex like #A3C4FF');
      return;
    }
    setHex(norm);
    setInput(norm);
    setRecent(prev => {
      const filtered = prev.filter(c => c !== norm);
      return [norm, ...filtered].slice(0, 8);
    });
  }

  function handleInputSubmit() {
    const val = input.trim().startsWith('#') ? input.trim() : `#${input.trim()}`;
    applyColor(val);
  }

  async function copyText(text: string) {
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied', `${text} copied to clipboard.`);
  }

  const hexStr = hex;
  const rgbStr = rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : '—';
  const hslStr = hsl ? `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` : '—';
  const swatchColor = isValidHex(hex) ? hex : '#333333';

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>Color Tool</Text>
        <Text style={styles.subtitle}>HEX · RGB · HSL converter with history</Text>
      </Card>

      {/* Color Preview */}
      <Card>
        <View style={[styles.swatch, { backgroundColor: swatchColor }]} />
        <Text style={styles.swatchHex}>{hex}</Text>
      </Card>

      {/* Presets */}
      <Card>
        <Text style={styles.sectionLabel}>Preset Colors</Text>
        <View style={styles.presetRow}>
          {PRESETS.map(p => (
            <TouchableOpacity
              key={p}
              style={[styles.presetChip, { backgroundColor: p }, hex === p && styles.chipSelected]}
              onPress={() => applyColor(p)}
            />
          ))}
        </View>
      </Card>

      {/* Custom HEX Input */}
      <Card>
        <Text style={styles.sectionLabel}>Custom HEX</Text>
        <View style={styles.hexRow}>
          <TextInput
            style={styles.hexInput}
            value={input}
            onChangeText={setInput}
            placeholder="#RRGGBB"
            placeholderTextColor={Colors.dim}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
            onSubmitEditing={handleInputSubmit}
            returnKeyType="done"
          />
          <TouchableOpacity style={styles.applyBtn} onPress={handleInputSubmit}>
            <Text style={styles.applyBtnText}>Apply</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Values */}
      <Card>
        <Text style={styles.sectionLabel}>Color Values</Text>
        {([
          { label: 'HEX', value: hexStr },
          { label: 'RGB', value: rgbStr },
          { label: 'HSL', value: hslStr },
        ] as const).map(row => (
          <View key={row.label} style={styles.valueRow}>
            <Text style={styles.valueLabel}>{row.label}</Text>
            <Text style={styles.valueText}>{row.value}</Text>
            <TouchableOpacity style={styles.copyBtn} onPress={() => copyText(row.value)}>
              <Text style={styles.copyBtnText}>Copy</Text>
            </TouchableOpacity>
          </View>
        ))}
      </Card>

      {/* Recent Colors */}
      {recent.length > 0 && (
        <Card>
          <Text style={styles.sectionLabel}>Recent Colors</Text>
          <View style={styles.recentRow}>
            {recent.map(c => (
              <TouchableOpacity
                key={c}
                style={[styles.recentChip, { backgroundColor: c }, hex === c && styles.chipSelected]}
                onPress={() => applyColor(c)}
              >
                <Text style={styles.recentHex}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:        { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:     { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel: { color: Colors.muted, fontSize: 12, marginBottom: 10 },
  swatch:       { height: 100, borderRadius: 10, marginBottom: 12 },
  swatchHex:    { color: Colors.text, fontSize: 22, fontWeight: '700', textAlign: 'center', letterSpacing: 2 },
  presetRow:    { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  presetChip:   { width: 44, height: 44, borderRadius: 22 },
  chipSelected: { borderWidth: 3, borderColor: '#fff' },
  hexRow:       { flexDirection: 'row', gap: 10, alignItems: 'center' },
  hexInput:     { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10, color: Colors.text, fontSize: 16, letterSpacing: 1 },
  applyBtn:     { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.accent.blue, alignItems: 'center', justifyContent: 'center' },
  applyBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  valueRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  valueLabel:   { color: Colors.muted, fontSize: 13, width: 40 },
  valueText:    { color: Colors.text, fontSize: 13, flex: 1 },
  copyBtn:      { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: Colors.border },
  copyBtnText:  { color: Colors.muted, fontSize: 12 },
  recentRow:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recentChip:   { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  recentHex:    { color: '#fff', fontSize: 10, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
});
