import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { TOOLS, ToolCategory, ToolMeta } from '@/constants/tools';
import { Colors } from '@/constants/colors';

export default function CategoryScreen({ category }: { category: ToolCategory }) {
  const router = useRouter();
  const tools = TOOLS.filter(t => t.category === category);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <FlatList
        data={tools}
        keyExtractor={t => t.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => <ToolRow tool={item} onPress={() => router.push(`/tool/${item.id}`)} />}
      />
    </SafeAreaView>
  );
}

function ToolRow({ tool, onPress }: { tool: ToolMeta; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.iconBox, { backgroundColor: tool.color + '22' }]}>
        <Text style={styles.icon}>{tool.icon}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.label}>{tool.label}</Text>
        <Text style={styles.desc}>{tool.description}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: Colors.bg },
  list:    { padding: 16, gap: 8 },
  row:     { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 14, gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  icon:    { fontSize: 22 },
  info:    { flex: 1 },
  label:   { color: Colors.text, fontWeight: '600', fontSize: 14, marginBottom: 2 },
  desc:    { color: Colors.muted, fontSize: 12 },
  arrow:   { color: Colors.dim, fontSize: 22 },
});
