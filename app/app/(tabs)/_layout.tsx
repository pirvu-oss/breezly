import { SymbolView } from 'expo-symbols';
import { type ColorValue, View } from 'react-native';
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
        tabBarInactiveTintColor: theme.mutedOnInk,
        // Icons only, as in the Fagure mockups; the titles stay as screen-reader labels.
        tabBarShowLabel: false,
        // Floating dark bar.
        tabBarStyle: { position: 'absolute', backgroundColor: theme.ink, borderTopWidth: 0, marginHorizontal: 16,
          marginBottom: 16, borderRadius: 34, height: 68, paddingTop: 12 },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Acasă', tabBarIcon: icon({ ios: 'house.fill', android: 'home', web: 'home' }) }} />
      <Tabs.Screen name="search" options={{ title: 'Caută', tabBarIcon: icon({ ios: 'magnifyingglass', android: 'search', web: 'search' }) }} />
      <Tabs.Screen name="post" options={{ title: 'Postează', tabBarIcon: () => (
        <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: theme.honey, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={theme.ink} size={28} />
        </View>
      ) }}
        listeners={{ tabPress: (e) => { e.preventDefault(); router.push('/task/new'); } }} />
      <Tabs.Screen name="messages" options={{ title: 'Mesaje', tabBarIcon: icon({ ios: 'bubble.left.fill', android: 'chat', web: 'chat' }) }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon({ ios: 'person.fill', android: 'person', web: 'person' }) }} />
    </Tabs>
  );
}
