import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';
import * as Clipboard from 'expo-clipboard';

export function JsonFormatter() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  const parse = useCallback((raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch (e: any) {
      setError(e.message ?? 'Invalid JSON');
      return undefined;
    }
  }, []);

  const handleFormat = useCallback(() => {
    setError('');
    setOutput('');
    const parsed = parse(input);
    if (parsed === undefined) return;
    if (parsed === null) { setOutput(''); return; }
    setOutput(JSON.stringify(parsed, null, 2));
  }, [input, parse]);

  const handleMinify = useCallback(() => {
    setError('');
    setOutput('');
    const parsed = parse(input);
    if (parsed === undefined) return;
    if (parsed === null) { setOutput(''); return; }
    setOutput(JSON.stringify(parsed));
  }, [input, parse]);

  const handleCopyOutput = useCallback(async () => {
    if (output) await Clipboard.setStringAsync(output);
  }, [output]);

  const handleClear = useCallback(() => {
    setInput('');
    setOutput('');
    setError('');
  }, []);

  return (
    <ScreenWrapper>
      <Card style={styles.card}>
        <Text style={styles.label}>Input</Text>
        <TextInput
          style={styles.codeInput}
          value={input}
          onChangeText={t => { setInput(t); setError(''); }}
          multiline
          placeholder={'{\n  "key": "value"\n}'}
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
        {error !== '' && (
          <Text style={styles.errorText}>{error}</Text>
        )}
        <View style={styles.btnRow}>
          <Button label="Format" onPress={handleFormat} style={styles.btn} />
          <Button label="Minify" onPress={handleMinify} color={Colors.accent.purple} style={styles.btn} />
          <Button label="Clear" variant="outline" onPress={handleClear} style={styles.btn} />
        </View>
      </Card>

      {output !== '' && (
        <Card style={styles.card}>
          <View style={styles.outputHeader}>
            <Text style={styles.label}>Output</Text>
            <Button label="Copy" variant="ghost" onPress={handleCopyOutput} style={styles.copyBtn} />
          </View>
          <TextInput
            style={styles.codeOutput}
            value={output}
            multiline
            editable={false}
            textAlignVertical="top"
            selectTextOnFocus
          />
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  label: {
    color: Colors.muted,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  codeInput: {
    color: Colors.text,
    fontFamily: 'monospace',
    fontSize: 13,
    minHeight: 160,
    backgroundColor: '#0d1117',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  codeOutput: {
    color: Colors.accent.green,
    fontFamily: 'monospace',
    fontSize: 13,
    minHeight: 100,
    backgroundColor: '#0d1117',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  errorText: {
    color: Colors.accent.red,
    fontSize: 13,
    marginTop: 2,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  btn: {
    flex: 1,
    minWidth: 80,
  },
  outputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  copyBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
});
