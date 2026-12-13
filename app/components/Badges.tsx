import { Text, View } from 'react-native';
import { theme } from '@/lib/theme';

export const BADGES: Record<string, string> = {
  telefon: 'Telefon confirmat',
  identitate: 'Identitate verificată',
  poza: 'Poză verificată',
  albina_harnica: 'Albină harnică',
  cazier: 'Cazier curat',
};

export function Badges({ list }: { list: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.filter((b) => BADGES[b]).map((b) => (
        <View key={b} style={{ backgroundColor: theme.honey, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 }}>
          <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.ink }}>{BADGES[b]}</Text>
        </View>
      ))}
    </View>
  );
}

export const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
