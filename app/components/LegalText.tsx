import { FlatList, Text, View } from 'react-native';
import { theme } from '@/lib/theme';

/** Renders the tiny markdown used in lib/legal: "# ", "## ", "> ", "- ", paragraphs. */
export function LegalText({ body }: { body: string }) {
  const lines = body.split('\n').filter((l) => l.trim());
  return (
    <FlatList data={lines} keyExtractor={(_, i) => String(i)} style={{ backgroundColor: theme.cream }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }} renderItem={({ item: l }) => {
        if (l.startsWith('# ')) return <Text accessibilityRole="header" style={[t.p, t.h1]}>{l.slice(2)}</Text>;
        if (l.startsWith('## ')) return <Text accessibilityRole="header" style={[t.p, t.h2]}>{l.slice(3)}</Text>;
        if (l.startsWith('> ')) return <View style={t.box}><Text style={t.p}>{l.slice(2)}</Text></View>;
        if (l.startsWith('- ')) return <Text style={[t.p, { paddingLeft: 12 }]}>• {l.slice(2)}</Text>;
        return <Text style={t.p}>{l}</Text>;
      }} />
  );
}

const t = {
  p: { fontFamily: theme.font.regular, fontSize: 14, lineHeight: 21, color: theme.ink, marginBottom: 8 },
  h1: { fontFamily: theme.font.black, fontSize: 22, lineHeight: 28 },
  h2: { fontFamily: theme.font.bold, fontSize: 15, marginTop: 14 },
  box: { backgroundColor: theme.white, borderRadius: theme.radius.card, padding: 16, marginBottom: 12 },
} as const;
