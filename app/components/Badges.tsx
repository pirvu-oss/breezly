import { Text, View } from 'react-native';
import { theme } from '@/lib/theme';

export const BADGES: Record<string, string> = {
  telefon: '📱 Telefon confirmat',
  identitate: '🪪 Identitate verificată',
  albina_harnica: '🐝 Albină harnică',
  cazier: '✅ Cazier curat',
};

export function Badges({ list }: { list: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.filter((b) => BADGES[b]).map((b) => (
        <View key={b} style={{ backgroundColor: b === 'albina_harnica' ? theme.honey : theme.white, borderRadius: 14,
          paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: theme.line }}>
          <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.ink }}>{BADGES[b]}</Text>
        </View>
      ))}
    </View>
  );
}

export const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
