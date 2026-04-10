import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import * as Clipboard from 'expo-clipboard';

function formatTime(minutes: number): string {
  if (minutes < 1) return '< 1 min';
  const m = Math.floor(minutes);
  const s = Math.round((minutes - m) * 60);
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

function computeStats(text: string) {
  const trimmed = text.trim();
  const words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
  const chars = text.length;
  const charsNoSpaces = text.replace(/\s/g, '').length;
  const sentences = trimmed === '' ? 0 : (text.match(/[.!?]+/g) ?? []).length;
  const paragraphs = trimmed === '' ? 0 : text.split(/\n\s*\n/).filter(p => p.trim() !== '').length || (trimmed !== '' ? 1 : 0);
  const lines = trimmed === '' ? 0 : text.split('\n').filter(l => l.trim() !== '').length;
  const readingTime = words / 238;
  const speakingTime = words / 130;
  return { words, chars, charsNoSpaces, sentences, paragraphs, lines, readingTime, speakingTime };
}

interface StatCellProps {
  label: string;
  value: string | number;
}

function StatCell({ label, value }: StatCellProps) {
  return (
    <View style={styles.statCell}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function WordCounter() {
  const [text, setText] = useState('');

  const stats = computeStats(text);

  const handleCopy = useCallback(async () => {
    if (text.length > 0) await Clipboard.setStringAsync(text);
  }, [text]);

  return (
    <ScreenWrapper>
      <Card style={styles.inputCard}>
        <View style={styles.inputHeader}>
          <Text style={styles.sectionTitle}>Text</Text>
          <TouchableOpacity onPress={() => setText('')}>
            <Text style={styles.clearBtn}>Clear</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.textInput}
          value={text}
          onChangeText={setText}
          multiline
          placeholder="Start typing or paste text here…"
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
        />
        <Button
          label="Copy Text"
          variant="outline"
          style={styles.copyBtn}
          onPress={handleCopy}
        />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Statistics</Text>
        <View style={styles.statsGrid}>
          <StatCell label="Words" value={stats.words} />
          <StatCell label="Characters" value={stats.chars} />
          <StatCell label="Chars (no spaces)" value={stats.charsNoSpaces} />
          <StatCell label="Sentences" value={stats.sentences} />
          <StatCell label="Paragraphs" value={stats.paragraphs} />
          <StatCell label="Lines" value={stats.lines} />
          <StatCell label="Reading Time" value={formatTime(stats.readingTime)} />
          <StatCell label="Speaking Time" value={formatTime(stats.speakingTime)} />
        </View>
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  inputCard: {
    gap: 12,
  },
  inputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  clearBtn: {
    color: Colors.accent.red,
    fontSize: 14,
    fontWeight: '500',
  },
  textInput: {
    color: Colors.text,
    fontSize: 15,
    minHeight: 160,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  copyBtn: {
    alignSelf: 'flex-start',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 8,
  },
  statCell: {
    width: '47%',
    backgroundColor: Colors.bg,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    color: Colors.accent.blue,
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    color: Colors.muted,
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
});
