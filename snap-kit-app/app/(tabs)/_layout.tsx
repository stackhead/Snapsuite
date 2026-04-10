import { Tabs } from 'expo-router';
import { Colors } from '@/constants/colors';
import { Text } from 'react-native';

function TabIcon({ emoji, color }: { emoji: string; color: string }) {
  return <Text style={{ fontSize: 20, opacity: color === Colors.dim ? 0.5 : 1 }}>{emoji}</Text>;
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: Colors.card,
          borderTopColor: Colors.border,
          height: 60,
        },
        tabBarActiveTintColor: Colors.accent.blue,
        tabBarInactiveTintColor: Colors.dim,
        tabBarLabelStyle: { fontSize: 10, marginBottom: 4 },
        headerStyle: { backgroundColor: Colors.card },
        headerTintColor: Colors.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="index"   options={{ title: 'Home',       tabBarIcon: ({ color }) => <TabIcon emoji="🏠" color={color} />, headerTitle: '⚡ SnapKit' }} />
      <Tabs.Screen name="utils"   options={{ title: 'Utils',      tabBarIcon: ({ color }) => <TabIcon emoji="🔧" color={color} /> }} />
      <Tabs.Screen name="health"  options={{ title: 'Health',     tabBarIcon: ({ color }) => <TabIcon emoji="❤️" color={color} /> }} />
      <Tabs.Screen name="daily"   options={{ title: 'Daily',      tabBarIcon: ({ color }) => <TabIcon emoji="🌍" color={color} /> }} />
      <Tabs.Screen name="devfun"  options={{ title: 'Dev & Fun',  tabBarIcon: ({ color }) => <TabIcon emoji="✨" color={color} /> }} />
    </Tabs>
  );
}
