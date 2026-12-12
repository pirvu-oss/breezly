import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Badges, stars } from '@/components/Badges';
import { Body, Card, H1 } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export type PublicProfile = {
  id: string; name: string; member_since: string; is_provider: boolean; rating: number | null; reviews_count: number;
  tasks_done: number; badges: string[]; reviews: { stars: number; body: string | null; created_at: string; author_name: string }[];
};

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  useEffect(() => { supabase.rpc('public_profile', { p_id: id }).then(({ data }) => setP(data ?? null)); }, [id]);

  if (p === undefined) return <View style={{ flex: 1, backgroundColor: theme.cream }} />;
  if (p === null) return <View style={{ flex: 1, backgroundColor: theme.cream, padding: 20 }}><Body muted>Profilul nu mai există.</Body></View>;
  const since = new Date(p.member_since).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: p.name }} />
      <H1>{p.name}</H1>
      <Body muted>În roi din {since}</Body>
      <View style={{ flexDirection: 'row', gap: 12, marginVertical: 16 }}>
        <Stat big={p.rating != null ? String(p.rating).replace('.', ',') : '–'} small={`${p.reviews_count} recenzii`} />
        <Stat big={String(p.tasks_done)} small="task-uri făcute" />
      </View>
      <Badges list={p.badges} />
      <Text style={{ fontFamily: theme.font.black, fontSize: 20, color: theme.ink, marginTop: 24, marginBottom: 12 }}>Ce spun vecinii</Text>
      {!p.reviews.length && <Body muted>Încă nicio recenzie.</Body>}
      {p.reviews.map((r, i) => (
        <Card key={i}>
          <Text style={{ color: theme.honey, fontSize: 16 }} accessibilityLabel={`${r.stars} stele`}>{stars(r.stars)}</Text>
          {r.body ? <Body>{r.body}</Body> : null}
          <Body muted style={{ fontSize: 13 }}>{r.author_name} · {new Date(r.created_at).toLocaleDateString('ro-RO')}</Body>
        </Card>
      ))}
    </ScrollView>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: theme.ink, borderRadius: theme.radius.card, padding: 16 }}>
      <Text style={{ fontFamily: theme.font.black, fontSize: 28, color: theme.honey }}>{big}</Text>
      <Text style={{ fontFamily: theme.font.medium, fontSize: 13, color: theme.cream }}>{small}</Text>
    </View>
  );
}
