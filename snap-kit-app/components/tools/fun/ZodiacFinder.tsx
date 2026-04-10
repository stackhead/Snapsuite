import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

interface WesternSign {
  name: string;
  symbol: string;
  dateRange: string;
  personality: string;
}

const WESTERN_SIGNS: WesternSign[] = [
  { name: 'Aries',       symbol: '♈', dateRange: 'Mar 21 – Apr 19', personality: 'Bold, ambitious, impulsive. Natural leader with boundless energy.' },
  { name: 'Taurus',      symbol: '♉', dateRange: 'Apr 20 – May 20', personality: 'Reliable, patient, stubborn. Loves comfort and stability.' },
  { name: 'Gemini',      symbol: '♊', dateRange: 'May 21 – Jun 20', personality: 'Curious, adaptable, witty. Great communicator, quick thinker.' },
  { name: 'Cancer',      symbol: '♋', dateRange: 'Jun 21 – Jul 22', personality: 'Intuitive, emotional, loyal. Deeply caring and protective.' },
  { name: 'Leo',         symbol: '♌', dateRange: 'Jul 23 – Aug 22', personality: 'Confident, creative, generous. Born performer and leader.' },
  { name: 'Virgo',       symbol: '♍', dateRange: 'Aug 23 – Sep 22', personality: 'Analytical, practical, perfectionist. Pays attention to every detail.' },
  { name: 'Libra',       symbol: '♎', dateRange: 'Sep 23 – Oct 22', personality: 'Diplomatic, fair, social. Seeks harmony and balance.' },
  { name: 'Scorpio',     symbol: '♏', dateRange: 'Oct 23 – Nov 21', personality: 'Intense, passionate, secretive. Deeply perceptive and determined.' },
  { name: 'Sagittarius', symbol: '♐', dateRange: 'Nov 22 – Dec 21', personality: 'Adventurous, optimistic, philosophical. Free spirit and truth-seeker.' },
  { name: 'Capricorn',   symbol: '♑', dateRange: 'Dec 22 – Jan 19', personality: 'Disciplined, responsible, ambitious. Works hard for long-term goals.' },
  { name: 'Aquarius',    symbol: '♒', dateRange: 'Jan 20 – Feb 18', personality: 'Innovative, independent, humanitarian. Thinks outside the box.' },
  { name: 'Pisces',      symbol: '♓', dateRange: 'Feb 19 – Mar 20', personality: 'Empathetic, artistic, dreamy. Deeply intuitive and spiritual.' },
];

const CHINESE_ANIMALS = [
  { animal: 'Rat',     emoji: '🐭', description: 'Clever, resourceful, quick-witted and charming.' },
  { animal: 'Ox',      emoji: '🐮', description: 'Diligent, dependable, strong and determined.' },
  { animal: 'Tiger',   emoji: '🐯', description: 'Brave, confident, competitive and unpredictable.' },
  { animal: 'Rabbit',  emoji: '🐰', description: 'Gentle, quiet, elegant and alert.' },
  { animal: 'Dragon',  emoji: '🐲', description: 'Energetic, fearless, warm-hearted and charismatic.' },
  { animal: 'Snake',   emoji: '🐍', description: 'Enigmatic, intuitive, introspective and refined.' },
  { animal: 'Horse',   emoji: '🐴', description: 'Animated, active, energetic and free-spirited.' },
  { animal: 'Goat',    emoji: '🐑', description: 'Calm, gentle, sympathetic and creative.' },
  { animal: 'Monkey',  emoji: '🐒', description: 'Sharp, smart, curious and mischievous.' },
  { animal: 'Rooster', emoji: '🐓', description: 'Observant, hardworking, courageous and talented.' },
  { animal: 'Dog',     emoji: '🐶', description: 'Loyal, honest, kind and prudent.' },
  { animal: 'Pig',     emoji: '🐷', description: 'Compassionate, generous, diligent and optimistic.' },
];

function getWesternSign(day: number, month: number): WesternSign | null {
  // month is 1-based
  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return WESTERN_SIGNS[0];  // Aries
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return WESTERN_SIGNS[1];  // Taurus
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return WESTERN_SIGNS[2];  // Gemini
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return WESTERN_SIGNS[3];  // Cancer
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return WESTERN_SIGNS[4];  // Leo
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return WESTERN_SIGNS[5];  // Virgo
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return WESTERN_SIGNS[6]; // Libra
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return WESTERN_SIGNS[7];// Scorpio
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return WESTERN_SIGNS[8];// Sagittarius
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return WESTERN_SIGNS[9]; // Capricorn
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return WESTERN_SIGNS[10]; // Aquarius
  if ((month === 2 && day >= 19) || (month === 3 && day <= 20)) return WESTERN_SIGNS[11]; // Pisces
  return null;
}

function getChineseSign(year: number) {
  // Year 1900 = Rat (index 0)
  const index = ((year - 1900) % 12 + 12) % 12;
  return CHINESE_ANIMALS[index];
}

const SIGN_COLORS = [
  Colors.accent.red, Colors.accent.green, Colors.accent.yellow, Colors.accent.blue,
  Colors.accent.orange, Colors.accent.teal, Colors.accent.pink, Colors.accent.indigo,
  Colors.accent.purple, Colors.accent.blue, Colors.accent.teal, Colors.accent.indigo,
];

export function ZodiacFinder() {
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState('');
  const [western, setWestern] = useState<WesternSign | null>(null);
  const [chinese, setChinese] = useState<typeof CHINESE_ANIMALS[0] | null>(null);
  const [westernIndex, setWesternIndex] = useState(0);

  const handleFind = useCallback(() => {
    setError('');
    setWestern(null);
    setChinese(null);

    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    if (isNaN(d) || isNaN(m) || isNaN(y)) {
      setError('Please enter a valid date.');
      return;
    }
    if (d < 1 || d > 31 || m < 1 || m > 12) {
      setError('Day must be 1–31 and month 1–12.');
      return;
    }
    if (y < 1 || y > 2100) {
      setError('Please enter a valid year.');
      return;
    }

    const w = getWesternSign(d, m);
    if (!w) {
      setError('Could not determine sign. Check the date.');
      return;
    }
    const c = getChineseSign(y);
    const wIdx = WESTERN_SIGNS.findIndex(s => s.name === w.name);
    setWesternIndex(wIdx);
    setWestern(w);
    setChinese(c);
  }, [day, month, year]);

  const accentColor = western ? SIGN_COLORS[westernIndex] : Colors.accent.blue;

  return (
    <ScreenWrapper>
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Date of Birth</Text>
        <View style={styles.inputRow}>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Day</Text>
            <TextInput
              style={styles.dateInput}
              value={day}
              onChangeText={setDay}
              placeholder="DD"
              placeholderTextColor={Colors.dim}
              keyboardType="number-pad"
              maxLength={2}
              textAlign="center"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Month</Text>
            <TextInput
              style={styles.dateInput}
              value={month}
              onChangeText={setMonth}
              placeholder="MM"
              placeholderTextColor={Colors.dim}
              keyboardType="number-pad"
              maxLength={2}
              textAlign="center"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Year</Text>
            <TextInput
              style={[styles.dateInput, styles.yearInput]}
              value={year}
              onChangeText={setYear}
              placeholder="YYYY"
              placeholderTextColor={Colors.dim}
              keyboardType="number-pad"
              maxLength={4}
              textAlign="center"
            />
          </View>
        </View>
        {error !== '' && <Text style={styles.errorText}>{error}</Text>}
        <Button label="Find My Signs" onPress={handleFind} color={Colors.accent.purple} />
      </Card>

      {western && (
        <Card style={[styles.card, { borderColor: accentColor + '55' }]}>
          <Text style={styles.sectionLabel}>Western Zodiac</Text>
          <View style={styles.signHeader}>
            <View style={[styles.symbolBadge, { backgroundColor: accentColor + '22', borderColor: accentColor + '55' }]}>
              <Text style={[styles.symbolText, { color: accentColor }]}>{western.symbol}</Text>
            </View>
            <View style={styles.signInfo}>
              <Text style={[styles.signName, { color: accentColor }]}>{western.name}</Text>
              <Text style={styles.signRange}>{western.dateRange}</Text>
            </View>
          </View>
          <Text style={styles.personality}>{western.personality}</Text>
        </Card>
      )}

      {chinese && (
        <Card style={styles.card}>
          <Text style={styles.sectionLabel}>Chinese Zodiac</Text>
          <View style={styles.signHeader}>
            <View style={[styles.symbolBadge, { backgroundColor: Colors.accent.orange + '22', borderColor: Colors.accent.orange + '55' }]}>
              <Text style={styles.chineseEmoji}>{chinese.emoji}</Text>
            </View>
            <View style={styles.signInfo}>
              <Text style={[styles.signName, { color: Colors.accent.orange }]}>Year of the {chinese.animal}</Text>
              <Text style={styles.signRange}>12-year cycle</Text>
            </View>
          </View>
          <Text style={styles.personality}>{chinese.description}</Text>
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  sectionTitle: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  sectionLabel: {
    color: Colors.muted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputGroup: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    color: Colors.muted,
    fontSize: 12,
    textAlign: 'center',
  },
  dateInput: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '600',
    backgroundColor: Colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
  },
  yearInput: {
    flex: 2,
  },
  errorText: {
    color: Colors.accent.red,
    fontSize: 13,
  },
  signHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  symbolBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolText: {
    fontSize: 26,
  },
  chineseEmoji: {
    fontSize: 26,
  },
  signInfo: {
    flex: 1,
    gap: 2,
  },
  signName: {
    fontSize: 20,
    fontWeight: '700',
  },
  signRange: {
    color: Colors.muted,
    fontSize: 13,
  },
  personality: {
    color: Colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
});
