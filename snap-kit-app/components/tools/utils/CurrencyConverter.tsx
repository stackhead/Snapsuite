import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, Modal, FlatList } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

interface Currency { code: string; name: string; symbol: string; rate: number; }

const CURRENCIES: Currency[] = [
  { code: 'USD', name: 'US Dollar',         symbol: '$',  rate: 1      },
  { code: 'PKR', name: 'Pakistani Rupee',   symbol: '₨',  rate: 278    },
  { code: 'INR', name: 'Indian Rupee',      symbol: '₹',  rate: 83     },
  { code: 'EUR', name: 'Euro',              symbol: '€',  rate: 0.92   },
  { code: 'GBP', name: 'British Pound',     symbol: '£',  rate: 0.79   },
  { code: 'AED', name: 'UAE Dirham',        symbol: 'د.إ', rate: 3.67  },
  { code: 'SAR', name: 'Saudi Riyal',       symbol: '﷼',  rate: 3.75   },
  { code: 'CAD', name: 'Canadian Dollar',   symbol: 'C$', rate: 1.36   },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', rate: 1.53   },
  { code: 'JPY', name: 'Japanese Yen',      symbol: '¥',  rate: 149    },
  { code: 'CNY', name: 'Chinese Yuan',      symbol: '¥',  rate: 7.24   },
  { code: 'TRY', name: 'Turkish Lira',      symbol: '₺',  rate: 32     },
];

function convert(amount: number, from: Currency, to: Currency): number {
  const usd = amount / from.rate;
  return usd * to.rate;
}

export function CurrencyConverter() {
  const [amountText, setAmountText] = useState('');
  const [from, setFrom]   = useState<Currency>(CURRENCIES[0]);
  const [to, setTo]       = useState<Currency>(CURRENCIES[1]);
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);

  const amount = parseFloat(amountText) || 0;
  const result = convert(amount, from, to);

  const swap = () => { setFrom(to); setTo(from); };

  const selectCurrency = (c: Currency) => {
    if (picker === 'from') {
      if (c.code === to.code) setTo(from);
      setFrom(c);
    } else {
      if (c.code === from.code) setFrom(to);
      setTo(c);
    }
    setPicker(null);
  };

  return (
    <ScreenWrapper>
      {/* Amount */}
      <Card>
        <Text style={styles.label}>Amount</Text>
        <TextInput
          style={styles.amountInput}
          value={amountText}
          onChangeText={setAmountText}
          placeholder="0.00"
          placeholderTextColor={Colors.dim}
          keyboardType="decimal-pad"
        />
      </Card>

      {/* Currency pickers */}
      <Card>
        <View style={styles.pairRow}>
          <View style={styles.pickerCol}>
            <Text style={styles.label}>From</Text>
            <TouchableOpacity style={styles.currencyBtn} onPress={() => setPicker('from')}>
              <Text style={styles.currencyCode}>{from.code}</Text>
              <Text style={styles.currencyName}>{from.name}</Text>
              <Text style={styles.chevron}>▾</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.swapBtn} onPress={swap}>
            <Text style={styles.swapIcon}>⇄</Text>
          </TouchableOpacity>

          <View style={styles.pickerCol}>
            <Text style={styles.label}>To</Text>
            <TouchableOpacity style={styles.currencyBtn} onPress={() => setPicker('to')}>
              <Text style={styles.currencyCode}>{to.code}</Text>
              <Text style={styles.currencyName}>{to.name}</Text>
              <Text style={styles.chevron}>▾</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Card>

      {/* Result */}
      <Card style={styles.resultCard}>
        <Text style={styles.resultFrom}>
          {amount.toLocaleString()} {from.code}
        </Text>
        <Text style={styles.resultEquals}>=</Text>
        <Text style={styles.resultValue}>
          {to.symbol}{result.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
        </Text>
        <Text style={styles.resultCode}>{to.code}</Text>
        <Text style={styles.rateNote}>
          1 {from.code} = {to.symbol}{convert(1, from, to).toLocaleString('en', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} {to.code}
        </Text>
      </Card>

      <Text style={styles.disclaimer}>* Rates are approximate and for reference only</Text>

      {/* Picker Modal */}
      <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Currency</Text>
              <TouchableOpacity onPress={() => setPicker(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={CURRENCIES}
              keyExtractor={item => item.code}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.currencyItem} onPress={() => selectCurrency(item)}>
                  <Text style={styles.currencyItemCode}>{item.code}</Text>
                  <View style={styles.currencyItemInfo}>
                    <Text style={styles.currencyItemName}>{item.name}</Text>
                    <Text style={styles.currencyItemRate}>{item.symbol}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  label:             { color: Colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  amountInput:       { color: Colors.text, fontSize: 32, fontWeight: '700' },
  pairRow:           { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pickerCol:         { flex: 1 },
  currencyBtn:       { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, padding: 12 },
  currencyCode:      { color: Colors.text, fontSize: 20, fontWeight: '700' },
  currencyName:      { color: Colors.muted, fontSize: 11, marginTop: 2 },
  chevron:           { color: Colors.dim, fontSize: 14, position: 'absolute', right: 10, top: 14 },
  swapBtn:           { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  swapIcon:          { color: Colors.accent.blue, fontSize: 20 },
  resultCard:        { alignItems: 'center', paddingVertical: 24 },
  resultFrom:        { color: Colors.muted, fontSize: 15 },
  resultEquals:      { color: Colors.dim, fontSize: 20, marginVertical: 4 },
  resultValue:       { color: Colors.accent.green, fontSize: 42, fontWeight: '800' },
  resultCode:        { color: Colors.muted, fontSize: 16, marginTop: 2 },
  rateNote:          { color: Colors.dim, fontSize: 12, marginTop: 12 },
  disclaimer:        { color: Colors.dim, fontSize: 11, textAlign: 'center' },
  modalOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet:        { backgroundColor: Colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '75%', paddingBottom: 32 },
  modalHeader:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  modalTitle:        { color: Colors.text, fontSize: 16, fontWeight: '700' },
  modalClose:        { color: Colors.muted, fontSize: 18, padding: 4 },
  currencyItem:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 12 },
  currencyItemCode:  { color: Colors.text, fontSize: 16, fontWeight: '700', minWidth: 44 },
  currencyItemInfo:  { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  currencyItemName:  { color: Colors.muted, fontSize: 14 },
  currencyItemRate:  { color: Colors.dim, fontSize: 16 },
});
