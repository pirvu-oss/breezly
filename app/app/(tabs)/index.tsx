import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { catIcon, Icon, type ICONS } from '@/components/CategoryIcon';
import { BeeMark, Hex } from '@/components/Hex';
import { TaskCard, type TaskRow } from '@/components/TaskCard';
import { Avatar, Body, ErrorText } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

type Category = { id: string; name_ro: string };

// Honeycomb in the hero: [left, top, colour]; the first three coloured cells show open tasks.
const CELL = 76;
const COMB: [number, number, string][] = [
  [45, 0, theme.honey], [82, 63, theme.honeyPale], [45, 126, theme.inkSofter],
  [120, 0, theme.inkSoft], [7, 63, theme.inkSoft], [120, 126, theme.inkSoft],
];
const TRUST: [keyof typeof ICONS, string][] = [['lock', 'Plată protejată'], ['shield', 'Recenzii reale'], ['id', 'Buletin verificat']];

export default function Home() {
  const top = useSafeAreaInsets().top;
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [me, setMe] = useState<{ id: string; name: string | null; avatar: string | null; provider: boolean } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id ?? null;
    const [tasks, c, p] = await Promise.all([
      // RLS decides what comes back: my tasks, plus open S3 tasks if I'm a verified provider.
      supabase.from('tasks').select('*, categories(name_ro)').not('status', 'in', '(cancelled,expired)').order('scheduled_at').limit(100),
      supabase.from('categories').select('id,name_ro').eq('active', true),
      supabase.from('profiles').select('full_name,avatar_path,id_verified,payouts_enabled').single(),
    ]);
    setLoading(false);
    setMe(uid ? { id: uid, name: p.data?.full_name ?? null, avatar: p.data?.avatar_path ?? null,
      provider: !!(p.data?.id_verified && p.data?.payouts_enabled) } : null);
    setCats(c.data ?? []);
    if (tasks.error) return setError('Nu am putut încărca task-urile.');
    setError(''); setRows(tasks.data as TaskRow[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const mine = rows.filter((t) => t.client_id === me?.id || t.provider_id === me?.id);
  const nearby = rows.filter((t) => t.status === 'open' && t.client_id !== me?.id);

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ paddingTop: top + 12, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={s.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <BeeMark size={44} />
          <View>
            <Text style={s.brand}>beezly</Text>
            <Text style={s.place}>Sector 3, București</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Profilul meu" onPress={() => router.push('/profile')}>
          <Avatar name={me?.name ?? 'Eu'} path={me?.avatar} />
        </Pressable>
      </View>

      <View style={s.hero}>
        <View style={s.comb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {COMB.map(([left, t, fill], i) => {
            const task = i < 3 ? nearby[i] : undefined;
            const dark = fill === theme.inkSofter;
            return (
              <Hex key={i} size={CELL} fill={fill} style={{ position: 'absolute', left, top: t }}>
                {task && <>
                  <Text style={[s.cellPrice, dark && { color: theme.honey }]}>{lei(task.labor_bani)}</Text>
                  <Text style={[s.cellCat, dark && { color: theme.honey }]} numberOfLines={1}>
                    {task.categories?.name_ro.split(' ')[0] ?? ''}
                  </Text>
                </>}
              </Hex>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {nearby.length > 0 && <View style={s.dot} />}
          <Text style={s.kicker}>
            {nearby.length === 1 ? '1 task deschis lângă tine' : nearby.length ? `${nearby.length} task-uri deschise lângă tine` : 'Roi de vecini harnici'}
          </Text>
        </View>
        <Text accessibilityRole="header" style={s.headline}>Ai un task? <Text style={{ color: theme.honey }}>Roiul</Text> te ajută.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/task/new')} style={s.cta}>
          <Text style={s.ctaText}>Postează un task →</Text>
        </Pressable>
      </View>

      <View style={s.trust}>
        {TRUST.map(([icon, label]) => (
          <View key={label} style={s.trustCell}>
            <Icon name={icon} color={theme.ink} size={20} />
            <Text style={s.trustText}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText>{error}</ErrorText>
        {cats.length > 0 && <Text style={s.h2}>Cu ce te ajutăm?</Text>}
        <View style={s.grid}>
          {cats.map((c, i) => {
            const bg = i === 0 ? theme.honey : i === cats.length - 1 ? theme.ink : theme.white;
            const fg = bg === theme.ink ? theme.cream : theme.ink;
            return (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push(`/task/new?category=${c.id}`)}
                style={[s.cat, { backgroundColor: bg }]}>
                <Icon name={catIcon(c.id)} color={bg === theme.ink ? theme.honey : theme.ink} size={24} />
                <Text style={[s.catText, { color: fg }]}>{c.name_ro}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={s.h2}>Lângă tine acum</Text>
        {nearby.length ? nearby.map((t) => <TaskCard key={t.id} t={t} />)
          : me && !me.provider ? (
            // RLS shows other people's open tasks only to verified providers, so an empty list here means "not yet a provider".
            <Pressable accessibilityRole="button" onPress={() => router.push('/provider/onboard')} style={s.join}>
              <Text style={s.joinTitle}>Vrei să ajuți și tu și să câștigi bani?</Text>
              <Text style={s.joinBody}>Devino prestator verificat ca să vezi task-urile vecinilor din Sector 3. →</Text>
            </Pressable>
          ) : <Body muted>Niciun task deschis acum.</Body>}
        <Text style={s.h2}>Task-urile mele</Text>
        {mine.length ? mine.map((t) => <TaskCard key={t.id} t={t} />) : <Body muted>Nu ai încă task-uri. Apasă + ca să postezi unul.</Body>}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  brand: { fontFamily: theme.font.black, fontSize: 24, letterSpacing: -0.5, color: theme.ink, lineHeight: 26 },
  place: { fontFamily: theme.font.bold, fontSize: 12, color: theme.muted },
  hero: { marginHorizontal: 16, height: 320, borderRadius: 32, backgroundColor: theme.ink, padding: 22, overflow: 'hidden' },
  comb: { position: 'absolute', right: -24, top: 46, width: 200, height: 210 },
  cellPrice: { fontFamily: theme.font.black, fontSize: 14, color: theme.ink },
  cellCat: { fontFamily: theme.font.bold, fontSize: 9, color: theme.ink, maxWidth: 56 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.live },
  kicker: { fontFamily: theme.font.bold, fontSize: 12, color: theme.honey, maxWidth: 170 },
  headline: { fontFamily: theme.font.black, fontSize: 30, lineHeight: 32, letterSpacing: -1, color: theme.cream, width: 170, marginTop: 14 },
  cta: { position: 'absolute', left: 22, bottom: 22, height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: theme.honey, justifyContent: 'center' },
  ctaText: { fontFamily: theme.font.black, fontSize: 16, color: theme.ink },
  trust: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 14 },
  trustCell: { flex: 1, backgroundColor: theme.white, borderRadius: 18, padding: 12, gap: 6 },
  trustText: { fontFamily: theme.font.bold, fontSize: 12, lineHeight: 15, color: theme.ink },
  h2: { fontFamily: theme.font.black, fontSize: 18, color: theme.ink, marginTop: 24, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cat: { width: '48%', flexGrow: 1, height: 96, borderRadius: 24, padding: 14, justifyContent: 'space-between' },
  join: { backgroundColor: theme.honeyPale, borderRadius: 20, padding: 16 },
  joinTitle: { fontFamily: theme.font.black, fontSize: 15, color: theme.ink },
  joinBody: { fontFamily: theme.font.medium, fontSize: 13, color: theme.ink, marginTop: 4 },
  catText: { fontFamily: theme.font.black, fontSize: 14, lineHeight: 18 },
});
