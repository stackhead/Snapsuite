import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Colors } from '@/constants/colors';
import * as Clipboard from 'expo-clipboard';

function normalizeUrl(input: string): string {
  const t = input.trim();
  if (!t) return t;
  if (/^https?:\/\//i.test(t)) return t;
  if (t.includes('.') && !t.includes(' ')) return `https://${t}`;
  return t;
}

function buildQrUrl(text: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=256x256&data=${encodeURIComponent(text)}&bgcolor=111827&color=ffffff&margin=10`;
}

export function QrGenerator() {
  const [input, setInput] = useState('');
  const [qrText, setQrText] = useState('');
  const [loading, setLoading] = useState(false);

  const normalized = normalizeUrl(input);
  const showNormalizedHint = input.trim().length > 0 && normalized !== input.trim();

  function generate() {
    if (!input.trim()) { Alert.alert('Enter text or URL'); return; }
    setLoading(true);
    setQrText(normalized || input.trim());
  }

  async function copyUrl() {
    const text = normalized || input.trim();
    if (!text) { Alert.alert('Nothing to copy'); return; }
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied!', 'URL copied to clipboard.');
  }

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>QR Generator</Text>
        <Text style={styles.subtitle}>Generate a QR code for any text or URL</Text>
      </Card>

      {/* Input */}
      <Card>
        <Input
          label="Text or URL"
          value={input}
          onChangeText={v => { setInput(v); setQrText(''); }}
          placeholder="https://example.com or any text"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {showNormalizedHint && (
          <Text style={styles.normalizedHint}>Will use: {normalized}</Text>
        )}
        <View style={styles.btnRow}>
          <Button
            label="Generate QR"
            color={Colors.accent.blue}
            onPress={generate}
            style={styles.btn}
          />
          <Button
            label="Copy URL"
            color={Colors.accent.green}
            variant="outline"
            onPress={copyUrl}
            style={styles.btn}
          />
        </View>
      </Card>

      {/* QR Display */}
      {qrText ? (
        <Card style={styles.qrCard}>
          <Text style={styles.sectionLabel}>QR Code</Text>
          <View style={styles.qrWrapper}>
            <Image
              source={{ uri: buildQrUrl(qrText) }}
              style={styles.qrImage}
              resizeMode="contain"
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
            />
            {loading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator color={Colors.accent.blue} size="large" />
              </View>
            )}
          </View>
          <Text style={styles.qrText} numberOfLines={2}>{qrText}</Text>
          <Text style={styles.qrHint}>Powered by api.qrserver.com</Text>
        </Card>
      ) : (
        <Card style={styles.placeholderCard}>
          <Text style={styles.placeholderEmoji}>⬛</Text>
          <Text style={styles.placeholderText}>Enter text above and tap Generate</Text>
        </Card>
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:            { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:         { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel:     { color: Colors.muted, fontSize: 12, marginBottom: 12 },
  normalizedHint:   { color: Colors.accent.yellow, fontSize: 12, marginTop: 6 },
  btnRow:           { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn:              { flex: 1 },
  qrCard:           { alignItems: 'center' },
  qrWrapper:        { width: 256, height: 256, backgroundColor: '#111827', borderRadius: 12, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  qrImage:          { width: 256, height: 256 },
  loadingOverlay:   { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(17,24,39,0.8)' },
  qrText:           { color: Colors.muted, fontSize: 12, marginTop: 12, textAlign: 'center', paddingHorizontal: 8 },
  qrHint:           { color: Colors.dim, fontSize: 11, marginTop: 6 },
  placeholderCard:  { alignItems: 'center', paddingVertical: 32 },
  placeholderEmoji: { fontSize: 64, opacity: 0.2 },
  placeholderText:  { color: Colors.dim, fontSize: 13, marginTop: 12 },
});
