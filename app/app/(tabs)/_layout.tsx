import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import { router, Tabs } from 'expo-router';
import { theme } from '@/lib/theme';

type Sym = React.ComponentProps<typeof SymbolView>['name'];
const icon = (name: Sym) => ({ color }: { color: ColorValue }) => <SymbolView name={name} tintColor={color} size={24} />;

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.honey,
        tabBarInactiveTintColor: '#B8A98C',
        tabBarLabelStyle: { fontFamily: theme.font.bold, fontSize: 11 },
        // Floating dark bar, as in the Fagure mockups.
        tabBarStyle: { position: 'absolute', backgroundColor: theme.ink, borderTopWidth: 0, marginHorizontal: 16,
          marginBottom: 16, borderRadius: 32, height: 68, paddingTop: 8 },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Acasă', tabBarIcon: icon({ ios: 'house.fill', android: 'home', web: 'home' }) }} />
      <Tabs.Screen name="search" options={{ title: 'Caută', tabBarIcon: icon({ ios: 'magnifyingglass', android: 'search', web: 'search' }) }} />
      <Tabs.Screen name="post" options={{ title: 'Postează', tabBarIcon: icon({ ios: 'plus.circle.fill', android: 'add_circle', web: 'add_circle' }) }}
        listeners={{ tabPress: (e) => { e.preventDefault(); router.push('/task/new'); } }} />
      <Tabs.Screen name="messages" options={{ title: 'Mesaje', tabBarIcon: icon({ ios: 'bubble.left.fill', android: 'chat', web: 'chat' }) }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon({ ios: 'person.fill', android: 'person', web: 'person' }) }} />
    </Tabs>
  );
}
