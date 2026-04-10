import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';
import * as Clipboard from 'expo-clipboard';

function encodeBase64(text: string): string {
  try {
    return btoa(unescape(encodeURIComponent(text)));
  } catch {
    return '';
  }
}

function decodeBase64(b64: string): { result: string; error: boolean } {
  try {
    return { result: decodeURIComponent(escape(atob(b64))), error: false };
  } catch {
    return { result: '', error: true };
  }
}

export function Base64Tool() {
  const [plain, setPlain] = useState('');
  const [b64, setB64] = useState('');
  const [decodeError, setDecodeError] = useState(false);

  const handlePlainChange = useCallback((text: string) => {
    setPlain(text);
    setB64(encodeBase64(text));
    setDecodeError(false);
  }, []);

  const handleB64Change = useCallback((text: string) => {
    setB64(text);
    if (text.trim() === '') {
      setPlain('');
      setDecodeError(false);
      return;
    }
    const { result, error } = decodeBase64(text.trim());
    setDecodeError(error);
    if (!error) setPlain(result);
  }, []);

  const handleSwap = useCallback(() => {
    const newPlain = plain;
    const newB64 = b64;
    setPlain(newB64);
    setB64(encodeBase64(newB64));
    setDecodeError(false);
    // Just swap: plain becomes b64 value decoded
    const { result, error } = decodeBase64(newB64.trim());
    if (!error) {
      setPlain(result);
      setB64(newB64);
    } else {
      setPlain(newPlain);
      setB64(encodeBase64(newPlain));
    }
  }, [plain, b64]);

  const copyPlain = useCallback(async () => {
    if (plain) await Clipboard.setStringAsync(plain);
  }, [plain]);

  const copyB64 = useCallback(async () => {
    if (b64) await Clipboard.setStringAsync(b64);
  }, [b64]);

  return (
    <ScreenWrapper>
      <Card style={styles.card}>
        <View style={styles.panelHeader}>
          <Text style={styles.panelLabel}>Plain Text</Text>
          <TouchableOpacity onPress={copyPlain}>
            <Text style={styles.copyBtn}>Copy</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.input}
          value={plain}
          onChangeText={handlePlainChange}
          multiline
          placeholder="Enter plain text…"
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Card>

      <TouchableOpacity style={styles.swapBtn} onPress={handleSwap} activeOpacity={0.7}>
        <Text style={styles.swapText}>⇅  Swap</Text>
      </TouchableOpacity>

      <Card style={styles.card}>
        <View style={styles.panelHeader}>
          <Text style={styles.panelLabel}>Base64</Text>
          <TouchableOpacity onPress={copyB64}>
            <Text style={styles.copyBtn}>Copy</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.input}
          value={b64}
          onChangeText={handleB64Change}
          multiline
          placeholder="Enter Base64 string…"
          placeholderTextColor={Colors.dim}
          textAlignVertical="top"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />
        {decodeError && (
          <Text style={styles.errorText}>Invalid Base64</Text>
        )}
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  panelLabel: {
    color: Colors.text,
    fontWeight: '600',
    fontSize: 15,
  },
  copyBtn: {
    color: Colors.accent.blue,
    fontSize: 14,
    fontWeight: '500',
  },
  input: {
    color: Colors.text,
    fontFamily: 'monospace',
    fontSize: 13,
    minHeight: 120,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  errorText: {
    color: Colors.accent.red,
    fontSize: 13,
  },
  swapBtn: {
    alignSelf: 'center',
    backgroundColor: Colors.card,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  swapText: {
    color: Colors.accent.blue,
    fontWeight: '600',
    fontSize: 14,
  },
});
