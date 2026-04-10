import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';

const ALL_FLAGS = ['g', 'i', 'm'] as const;
type Flag = typeof ALL_FLAGS[number];

export function RegexTester() {
  const [pattern, setPattern] = useState('');
  const [flags, setFlags] = useState<Set<Flag>>(new Set(['g']));
  const [testStr, setTestStr] = useState('');

  const toggleFlag = useCallback((f: Flag) => {
    setFlags(prev => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f); else next.add(f);
      return next;
    });
  }, []);

  const result = useMemo(() => {
    if (pattern === '') return { error: '', matches: [] as { match: string; index: number }[], count: 0 };
    try {
      const flagStr = Array.from(flags).join('');
      const re = new RegExp(pattern, flagStr.includes('g') ? flagStr : flagStr + 'g');
      const matches: { match: string; index: number }[] = [];
      let m: RegExpExecArray | null;
      // reset
      re.lastIndex = 0;
      while ((m = re.exec(testStr)) !== null) {
        matches.push({ match: m[0], index: m.index });
        if (!re.global) break;
      }
      return { error: '', matches, count: matches.length };
    } catch (e: any) {
      return { error: e.message ?? 'Invalid regex', matches: [], count: 0 };
    }
  }, [pattern, flags, testStr]);

  return (
    <ScreenWrapper>
      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Pattern</Text>
        <View style={styles.patternRow}>
          <Text style={styles.slash}>/</Text>
          <TextInput
            style={styles.patternInput}
            value={pattern}
            onChangeText={setPattern}
            placeholder="regex pattern"
            placeholderTextColor={Colors.dim}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
          />
          <Text style={styles.slash}>/</Text>
          <Text style={styles.flagDisplay}>{Array.from(flags).join('')}</Text>
        </View>
        {result.error !== '' && (
          <Text style={styles.errorText}>{result.error}</Text>
        )}

        <Text style={[styles.sectionTitle, { marginTop: 4 }]}>Flags</Text>
        <View style={styles.flagRow}>
          {ALL_FLAGS.map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.flagPill, flags.has(f) && styles.flagPillActive]}
              onPress={() => toggleFlag(f)}
              activeOpacity={0.7}
            >
              <Text style={[styles.flagPillText, flags.has(f) && styles.flagPillTextActive]}>
                {f}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Test String</Text>
        <TextInput
          style={styles.testInput}
          value={testStr}
          onChangeText={setTestStr}
          multiline
          placeholder="Enter text to test against…"
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
      </Card>

      <Card style={styles.card}>
        <View style={styles.resultHeader}>
          <Text style={styles.sectionTitle}>Results</Text>
          <View style={[styles.countBadge, result.count > 0 ? styles.countBadgeGreen : styles.countBadgeGray]}>
            <Text style={styles.countText}>{result.count} match{result.count !== 1 ? 'es' : ''}</Text>
          </View>
        </View>
        {result.matches.length > 0 ? (
          <View style={styles.matchList}>
            {result.matches.map((m, i) => (
              <View key={i} style={styles.matchChip}>
                <Text style={styles.matchText}>"{m.match}"</Text>
                <Text style={styles.matchIndex}>@{m.index}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.noMatches}>
            {pattern === '' ? 'Enter a pattern above' : result.error ? '' : 'No matches'}
          </Text>
        )}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  sectionTitle: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  patternRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
  },
  slash: {
    color: Colors.accent.purple,
    fontSize: 18,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  patternInput: {
    flex: 1,
    color: Colors.text,
    fontFamily: 'monospace',
    fontSize: 15,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  flagDisplay: {
    color: Colors.accent.yellow,
    fontFamily: 'monospace',
    fontSize: 15,
    marginLeft: 2,
    minWidth: 20,
  },
  errorText: {
    color: Colors.accent.red,
    fontSize: 13,
  },
  flagRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flagPill: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  flagPillActive: {
    backgroundColor: Colors.accent.blue,
    borderColor: Colors.accent.blue,
  },
  flagPillText: {
    color: Colors.muted,
    fontFamily: 'monospace',
    fontWeight: '600',
    fontSize: 14,
  },
  flagPillTextActive: {
    color: '#fff',
  },
  testInput: {
    color: Colors.text,
    fontFamily: 'monospace',
    fontSize: 14,
    minHeight: 120,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  countBadge: {
    borderRadius: 12,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  countBadgeGreen: {
    backgroundColor: Colors.accent.green + '33',
  },
  countBadgeGray: {
    backgroundColor: Colors.dim + '55',
  },
  countText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  matchList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  matchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.accent.blue + '55',
    paddingVertical: 4,
    paddingHorizontal: 10,
    gap: 6,
  },
  matchText: {
    color: Colors.accent.blue,
    fontFamily: 'monospace',
    fontSize: 13,
  },
  matchIndex: {
    color: Colors.muted,
    fontSize: 12,
  },
  noMatches: {
    color: Colors.dim,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 12,
  },
});
