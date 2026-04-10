import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatBox } from '@/components/ui/StatBox';
import { Colors } from '@/constants/colors';

const TIP_OPTIONS = [0, 10, 15, 20, 25] as const;

export function BillSplitter() {
  const [billText, setBillText]   = useState('');
  const [people, setPeople]       = useState(2);
  const [tipPct, setTipPct]       = useState<number>(15);
  const [customTip, setCustomTip] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [names, setNames]         = useState<string[]>(['', '']);

  const bill    = parseFloat(billText) || 0;
  const tip     = showCustom ? (parseFloat(customTip) || 0) : tipPct;
  const tipAmt  = bill * (tip / 100);
  const total   = bill + tipAmt;
  const perPerson = people > 0 ? total / people : 0;

  const adjustPeople = (delta: number) => {
    const next = Math.max(1, people + delta);
    setPeople(next);
    setNames(prev => {
      const arr = [...prev];
      while (arr.length < next) arr.push('');
      return arr.slice(0, next);
    });
  };

  const updateName = (i: number, val: string) => {
    setNames(prev => { const a = [...prev]; a[i] = val; return a; });
  };

  return (
    <ScreenWrapper>
      {/* Bill Input */}
      <Card>
        <Text style={styles.label}>Bill Total</Text>
        <View style={styles.amountRow}>
          <Text style={styles.currencySign}>$</Text>
          <TextInput
            style={styles.amountInput}
            value={billText}
            onChangeText={setBillText}
            placeholder="0.00"
            placeholderTextColor={Colors.dim}
            keyboardType="decimal-pad"
          />
        </View>
      </Card>

      {/* People */}
      <Card>
        <Text style={styles.label}>Number of People</Text>
        <View style={styles.stepRow}>
          <TouchableOpacity style={styles.stepBtn} onPress={() => adjustPeople(-1)}>
            <Text style={styles.stepBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.stepValue}>{people}</Text>
          <TouchableOpacity style={styles.stepBtn} onPress={() => adjustPeople(1)}>
            <Text style={styles.stepBtnText}>+</Text>
          </TouchableOpacity>
        </View>
      </Card>

      {/* Tip */}
      <Card>
        <Text style={styles.label}>Tip</Text>
        <View style={styles.tipRow}>
          {TIP_OPTIONS.map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.tipBtn, !showCustom && tipPct === t && styles.tipBtnActive]}
              onPress={() => { setTipPct(t); setShowCustom(false); }}
            >
              <Text style={[styles.tipBtnText, !showCustom && tipPct === t && styles.tipBtnTextActive]}>
                {t}%
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.tipBtn, showCustom && styles.tipBtnActive]}
            onPress={() => setShowCustom(true)}
          >
            <Text style={[styles.tipBtnText, showCustom && styles.tipBtnTextActive]}>Custom</Text>
          </TouchableOpacity>
        </View>
        {showCustom && (
          <View style={styles.customRow}>
            <TextInput
              style={styles.customInput}
              value={customTip}
              onChangeText={setCustomTip}
              placeholder="Enter %"
              placeholderTextColor={Colors.dim}
              keyboardType="decimal-pad"
              autoFocus
            />
            <Text style={styles.pctSign}>%</Text>
          </View>
        )}
      </Card>

      {/* Stats */}
      <View style={styles.statsRow}>
        <StatBox label="Tip Amount"     value={`$${tipAmt.toFixed(2)}`}    color={Colors.accent.yellow} />
        <StatBox label="Total w/ Tip"   value={`$${total.toFixed(2)}`}     color={Colors.accent.blue}   />
        <StatBox label="Per Person"     value={`$${perPerson.toFixed(2)}`} color={Colors.accent.green}  />
      </View>

      {/* Names */}
      <Card>
        <Text style={styles.label}>Person Names (optional)</Text>
        <View style={styles.nameList}>
          {names.map((name, i) => (
            <View key={i} style={styles.nameRow}>
              <View style={styles.nameIndex}>
                <Text style={styles.nameIndexText}>{i + 1}</Text>
              </View>
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={v => updateName(i, v)}
                placeholder={`Person ${i + 1}`}
                placeholderTextColor={Colors.dim}
              />
              <Text style={styles.nameShare}>${perPerson.toFixed(2)}</Text>
            </View>
          ))}
        </View>
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  label:           { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  amountRow:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currencySign:    { color: Colors.muted, fontSize: 28, fontWeight: '300' },
  amountInput:     { flex: 1, color: Colors.text, fontSize: 32, fontWeight: '700' },
  stepRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 32 },
  stepBtn:         { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  stepBtnText:     { color: Colors.text, fontSize: 24, fontWeight: '300', lineHeight: 28 },
  stepValue:       { color: Colors.text, fontSize: 36, fontWeight: '700', minWidth: 52, textAlign: 'center' },
  tipRow:          { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipBtn:          { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: Colors.border },
  tipBtnActive:    { backgroundColor: Colors.accent.blue, borderColor: Colors.accent.blue },
  tipBtnText:      { color: Colors.muted, fontSize: 13, fontWeight: '600' },
  tipBtnTextActive:{ color: '#fff' },
  customRow:       { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 },
  customInput:     { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 8, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 8, color: Colors.text, fontSize: 16 },
  pctSign:         { color: Colors.muted, fontSize: 16 },
  statsRow:        { flexDirection: 'row', gap: 10 },
  nameList:        { gap: 10 },
  nameRow:         { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameIndex:       { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  nameIndexText:   { color: Colors.muted, fontSize: 12, fontWeight: '700' },
  nameInput:       { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 8, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 10, paddingVertical: 8, color: Colors.text, fontSize: 14 },
  nameShare:       { color: Colors.accent.green, fontSize: 14, fontWeight: '700', minWidth: 60, textAlign: 'right' },
});
