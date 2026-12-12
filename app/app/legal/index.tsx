import { router } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';
import { Card } from '@/components/ui';
import { LEGAL_DOCS } from '@/lib/legal';
import { theme } from '@/lib/theme';

export default function LegalIndex() {
  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20 }}>
      {LEGAL_DOCS.map((d) => (
        <Pressable key={d.slug} accessibilityRole="link" onPress={() => router.push(`/legal/${d.slug}`)}>
          <Card><Text style={{ fontFamily: theme.font.bold, fontSize: 16, color: theme.ink }}>{d.title} ›</Text></Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
