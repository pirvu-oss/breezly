import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badges, stars } from '@/components/Badges';
import { ReportButton } from '@/components/ReportButton';
import { Avatar, Body, Button, Card, DarkHeader } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export type PublicProfile = {
  id: string; name: string; avatar_path: string | null; member_since: string; is_provider: boolean; rating: number | null; reviews_count: number;
  tasks_done: number; on_time_pct: number | null; can_request: boolean; badges: string[]; backouts_90d?: number;
  reviews: { task_id: string; author_id: string; stars: number; body: string | null; created_at: string; author_name: string; author_avatar: string | null }[];
};

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    supabase.rpc('public_profile', { p_id: id }).then(({ data }) => setP(data ?? null));
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, [id]);

  if (p === undefined) return <View style={{ flex: 1, backgroundColor: theme.cream }} />;
  if (p === null) return <View style={{ flex: 1, backgroundColor: theme.cream, padding: 20 }}><Body muted>Profilul nu mai există.</Body></View>;
  const since = new Date(p.member_since).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  const canAsk = p.can_request && me && me !== p.id;
  return (
    <View style={{ flex: 1, backgroundColor: theme.cream }}>
    <ScrollView contentContainerStyle={{ paddingBottom: canAsk ? 120 : 60 }}>
      <Stack.Screen options={{ title: '' }} />
      <DarkHeader top={0}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ borderWidth: 4, borderColor: theme.white, borderRadius: 60 }}><Avatar name={p.name} path={p.avatar_path} size={96} /></View>
          <Text accessibilityRole="header" style={s.name}>{p.name}</Text>
          <Text style={s.since}>Din roiul Sector 3 · din {since}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Stat big={p.rating != null ? `${String(p.rating).replace('.', ',')} ★` : '–'} small={`Notă · ${p.reviews_count} recenzii`} />
          <Stat big={String(p.tasks_done)} small="Task-uri" />
          <Stat big={p.on_time_pct != null ? `${p.on_time_pct}%` : '–'} small="La timp" />
        </View>
      </DarkHeader>
      <View style={{ padding: 20 }}>
      <Badges list={p.badges} />
      {!!p.backouts_90d && (
        <Body muted style={{ marginTop: 8 }}>A renunțat la {p.backouts_90d === 1 ? 'un task acceptat' : `${p.backouts_90d} task-uri acceptate`} în ultimele 90 de zile.</Body>
      )}
      <Text style={s.h2}>Ce spun vecinii</Text>
      {!p.reviews.length && <Body muted>Încă nicio recenzie.</Body>}
      {p.reviews.map((r, i) => (
        <Card key={i}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <Avatar name={r.author_name} path={r.author_avatar} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: theme.font.black, fontSize: 14, color: theme.ink }}>{r.author_name}</Text>
              <Text style={{ fontFamily: theme.font.medium, fontSize: 12, color: theme.muted }}>{new Date(r.created_at).toLocaleDateString('ro-RO')}</Text>
            </View>
            <Text style={{ color: theme.honey, fontSize: 15 }} accessibilityLabel={`${r.stars} stele`}>{stars(r.stars)}</Text>
          </View>
          {r.body ? <Body>{r.body}</Body> : null}
          {me && me !== r.author_id && <ReportButton targetType="review" targetId={`${r.task_id}/${r.author_id}`} />}
        </Card>
      ))}
      <View style={s.safe}>
        <Text style={s.safeTitle}>Plată protejată</Text>
        <Text style={s.safeBody}>Banii ajung la prestator abia după ce confirmi că treaba e gata.</Text>
      </View>
      {me && me !== p.id && <ReportButton targetType="user" targetId={p.id} />}
      </View>
    </ScrollView>
    {canAsk && (
      <View style={s.bottom}>
        <Button title="Cere ajutor →" variant="honey" onPress={() => router.push(`/task/new?provider=${p.id}`)} />
      </View>
    )}
    </View>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: theme.white, borderRadius: 22, paddingVertical: 12, alignItems: 'center' }}>
      <Text style={{ fontFamily: theme.font.black, fontSize: 22, color: theme.ink }}>{big}</Text>
      <Text style={{ fontFamily: theme.font.bold, fontSize: 11, color: theme.muted, textAlign: 'center' }}>{small}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  name: { fontFamily: theme.font.black, fontSize: 26, color: theme.cream, marginTop: 12 },
  since: { fontFamily: theme.font.bold, fontSize: 13, color: theme.mutedOnInk, marginTop: 4 },
  h2: { fontFamily: theme.font.black, fontSize: 18, color: theme.ink, marginTop: 24, marginBottom: 10 },
  safe: { backgroundColor: theme.ink, borderRadius: 24, padding: 18, marginTop: 8, marginBottom: 12 },
  safeTitle: { fontFamily: theme.font.black, fontSize: 16, color: theme.honey, marginBottom: 4 },
  safeBody: { fontFamily: theme.font.medium, fontSize: 14, lineHeight: 20, color: theme.cream },
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 24 },
});
