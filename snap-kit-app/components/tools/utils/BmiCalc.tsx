import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';

type Unit = 'metric' | 'imperial';

interface BmiCategory {
  label: string;
  color: string;
  min: number;
  max: number;
}

const CATEGORIES: BmiCategory[] = [
  { label: 'Underweight', color: Colors.accent.blue,   min: 0,    max: 18.5 },
  { label: 'Normal',      color: Colors.accent.green,  min: 18.5, max: 25   },
  { label: 'Overweight',  color: Colors.accent.yellow, min: 25,   max: 30   },
  { label: 'Obese',       color: Colors.accent.red,    min: 30,   max: 100  },
];

function getCategory(bmi: number): BmiCategory {
  return CATEGORIES.find(c => bmi >= c.min && bmi < c.max) ?? CATEGORIES[3];
}

function calcBmi(unit: Unit, weight: string, heightCm: string, heightFt: string, heightIn: string): number | null {
  if (unit === 'metric') {
    const w = parseFloat(weight);
    const h = parseFloat(heightCm) / 100;
    if (!w || !h) return null;
    return w / (h * h);
  } else {
    const w  = parseFloat(weight); // lbs
    const ft = parseFloat(heightFt) || 0;
    const inc = parseFloat(heightIn) || 0;
    const totalIn = ft * 12 + inc;
    if (!w || !totalIn) return null;
    return (w / (totalIn * totalIn)) * 703;
  }
}

export function BmiCalc() {
  const [unit, setUnit]         = useState<Unit>('metric');
  const [weight, setWeight]     = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [heightFt, setHeightFt] = useState('');
  const [heightIn, setHeightIn] = useState('');

  const bmi = calcBmi(unit, weight, heightCm, heightFt, heightIn);
  const cat = bmi ? getCategory(bmi) : null;

  // BMI bar: map 10–40 range to 0–100%
  const barPct = bmi ? Math.min(100, Math.max(0, ((bmi - 10) / 30) * 100)) : null;

  return (
    <ScreenWrapper>
      {/* Unit Toggle */}
      <Card>
        <View style={styles.unitRow}>
          {(['metric', 'imperial'] as Unit[]).map(u => (
            <TouchableOpacity
              key={u}
              style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
              onPress={() => setUnit(u)}
            >
              <Text style={[styles.unitBtnText, unit === u && styles.unitBtnTextActive]}>
                {u === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lbs / ft)'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Inputs */}
      <Card>
        <Text style={styles.label}>Weight</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={weight}
            onChangeText={setWeight}
            placeholder={unit === 'metric' ? 'kg' : 'lbs'}
            placeholderTextColor={Colors.dim}
            keyboardType="decimal-pad"
          />
          <Text style={styles.unit}>{unit === 'metric' ? 'kg' : 'lbs'}</Text>
        </View>

        <Text style={[styles.label, { marginTop: 16 }]}>Height</Text>
        {unit === 'metric' ? (
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={heightCm}
              onChangeText={setHeightCm}
              placeholder="cm"
              placeholderTextColor={Colors.dim}
              keyboardType="decimal-pad"
            />
            <Text style={styles.unit}>cm</Text>
          </View>
        ) : (
          <View style={styles.ftInRow}>
            <View style={[styles.inputRow, { flex: 1 }]}>
              <TextInput
                style={styles.input}
                value={heightFt}
                onChangeText={setHeightFt}
                placeholder="ft"
                placeholderTextColor={Colors.dim}
                keyboardType="decimal-pad"
              />
              <Text style={styles.unit}>ft</Text>
            </View>
            <View style={[styles.inputRow, { flex: 1 }]}>
              <TextInput
                style={styles.input}
                value={heightIn}
                onChangeText={setHeightIn}
                placeholder="in"
                placeholderTextColor={Colors.dim}
                keyboardType="decimal-pad"
              />
              <Text style={styles.unit}>in</Text>
            </View>
          </View>
        )}
      </Card>

      {/* Result */}
      {bmi !== null && cat !== null && (
        <Card style={styles.resultCard}>
          <Text style={[styles.bmiValue, { color: cat.color }]}>
            {bmi.toFixed(1)}
          </Text>
          <Text style={[styles.bmiCategory, { color: cat.color }]}>{cat.label}</Text>

          {/* Bar */}
          <View style={styles.barContainer}>
            {CATEGORIES.map((c, i) => (
              <View
                key={c.label}
                style={[
                  styles.barSegment,
                  { backgroundColor: c.color + '44' },
                  i === 0 && { borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
                  i === CATEGORIES.length - 1 && { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
                ]}
              />
            ))}
            {barPct !== null && (
              <View style={[styles.barMarker, { left: `${barPct}%` as any }]}>
                <View style={[styles.markerLine, { backgroundColor: cat.color }]} />
                <View style={[styles.markerDot, { backgroundColor: cat.color }]} />
              </View>
            )}
          </View>

          {/* Category labels */}
          <View style={styles.catLabels}>
            {CATEGORIES.map(c => (
              <Text key={c.label} style={[styles.catLabel, { color: c.color }]}>{c.label}</Text>
            ))}
          </View>

          {/* Range note */}
          <Text style={styles.rangeNote}>
            Healthy range: 18.5 – 24.9
          </Text>
        </Card>
      )}

      {/* Reference table */}
      <Card>
        <Text style={styles.label}>BMI Reference</Text>
        {CATEGORIES.map(c => (
          <View key={c.label} style={styles.refRow}>
            <View style={[styles.refDot, { backgroundColor: c.color }]} />
            <Text style={styles.refLabel}>{c.label}</Text>
            <Text style={styles.refRange}>
              {c.label === 'Obese' ? '≥ 30' : c.label === 'Underweight' ? '< 18.5' : `${c.min} – ${c.max}`}
            </Text>
          </View>
        ))}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  label:            { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  unitRow:          { flexDirection: 'row', gap: 8 },
  unitBtn:          { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  unitBtnActive:    { backgroundColor: Colors.accent.teal, borderColor: Colors.accent.teal },
  unitBtnText:      { color: Colors.muted, fontSize: 12, fontWeight: '600' },
  unitBtnTextActive:{ color: '#fff' },
  inputRow:         { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10 },
  input:            { flex: 1, color: Colors.text, fontSize: 18, fontWeight: '600' },
  unit:             { color: Colors.muted, fontSize: 14 },
  ftInRow:          { flexDirection: 'row', gap: 10 },
  resultCard:       { alignItems: 'center', paddingVertical: 24 },
  bmiValue:         { fontSize: 72, fontWeight: '800', lineHeight: 80 },
  bmiCategory:      { fontSize: 22, fontWeight: '700', marginTop: 4, marginBottom: 20 },
  barContainer:     { flexDirection: 'row', height: 12, width: '100%', borderRadius: 6, overflow: 'visible', position: 'relative', marginBottom: 8 },
  barSegment:       { flex: 1 },
  barMarker:        { position: 'absolute', top: -4, alignItems: 'center', marginLeft: -1 },
  markerLine:       { width: 2, height: 20, borderRadius: 1 },
  markerDot:        { width: 8, height: 8, borderRadius: 4, marginTop: 2 },
  catLabels:        { flexDirection: 'row', width: '100%', justifyContent: 'space-between', marginBottom: 12 },
  catLabel:         { fontSize: 9, fontWeight: '600' },
  rangeNote:        { color: Colors.muted, fontSize: 12 },
  refRow:           { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 10 },
  refDot:           { width: 8, height: 8, borderRadius: 4 },
  refLabel:         { flex: 1, color: Colors.text, fontSize: 14 },
  refRange:         { color: Colors.muted, fontSize: 13 },
});
