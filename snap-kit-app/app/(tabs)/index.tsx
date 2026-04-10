'use client';
import React, { useState, useMemo } from 'react';
import { View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { TOOLS, CATEGORIES, ToolMeta } from '@/constants/tools';
import { Colors } from '@/constants/colors';

export default function HomeScreen() {
  const router = useRouter();
  const [q, setQ] = useState('');

  const results = useMemo(() => {
    if (!q.trim()) return TOOLS;
    const lower = q.toLowerCase();
    return TOOLS.filter(t => t.label.toLowerCase().includes(lower) || t.description.toLowerCase().includes(lower));
  }, [q]);

  const grouped = useMemo(() => {
    if (q.trim()) return [{ category: 'Results', tools: results }];
    return CATEGORIES.map(cat => ({ category: cat, tools: TOOLS.filter(t => t.category === cat) }));
  }, [q, results]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.searchRow}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search tools…"
          placeholderTextColor={Colors.dim}
          value={q}
          onChangeText={setQ}
        />
        {q.length > 0 && (
          <TouchableOpacity onPress={() => setQ('')}>
            <Text style={styles.clear}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={grouped}
        keyExtractor={item => item.category}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{item.category}</Text>
            <View style={styles.grid}>
              {item.tools.map(tool => (
                <ToolCard key={tool.id} tool={tool} onPress={() => router.push(`/tool/${tool.id}`)} />
              ))}
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function ToolCard({ tool, onPress }: { tool: ToolMeta; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.iconBg, { backgroundColor: tool.color + '22' }]}>
        <Text style={styles.icon}>{tool.icon}</Text>
      </View>
      <Text style={styles.toolLabel} numberOfLines={1}>{tool.label}</Text>
      <Text style={styles.toolDesc} numberOfLines={2}>{tool.description}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe:        { flex: 1, backgroundColor: Colors.bg },
  searchRow:   { flexDirection: 'row', alignItems: 'center', margin: 16, backgroundColor: Colors.card, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12 },
  searchIcon:  { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, color: Colors.text, paddingVertical: 12, fontSize: 14 },
  clear:       { color: Colors.muted, fontSize: 16, paddingLeft: 8 },
  list:        { paddingHorizontal: 16, paddingBottom: 32 },
  section:     { marginBottom: 24 },
  sectionTitle:{ color: Colors.text, fontSize: 16, fontWeight: '700', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  grid:        { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card:        { width: '47%', backgroundColor: Colors.card, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 14 },
  iconBg:      { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  icon:        { fontSize: 22 },
  toolLabel:   { color: Colors.text, fontWeight: '600', fontSize: 13, marginBottom: 3 },
  toolDesc:    { color: Colors.muted, fontSize: 11, lineHeight: 15 },
});
