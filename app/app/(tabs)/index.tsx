import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { TaskCard, type TaskRow } from '@/components/TaskCard';
import { Body, ErrorText } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export default function Home() {
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    // RLS decides what comes back: my tasks, plus open S3 tasks if I'm a verified provider.
    const { data, error } = await supabase.from('tasks').select('*, categories(name_ro)')
      .not('status', 'in', '(cancelled,expired)').order('scheduled_at').limit(100);
    setLoading(false);
    if (error) return setError('Nu am putut încărca task-urile.');
    setError(''); setRows(data as TaskRow[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const mine = rows.filter((t) => t.client_id === me || t.provider_id === me);
  const nearby = rows.filter((t) => t.status === 'open' && t.client_id !== me);

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingTop: 0, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ backgroundColor: theme.ink, marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 72, paddingBottom: 28,
        borderBottomLeftRadius: 32, borderBottomRightRadius: 32, marginBottom: 20 }}>
        <Text style={{ fontFamily: theme.font.black, fontSize: 30, color: theme.honey }}>beezly 🐝</Text>
        <Text style={{ fontFamily: theme.font.medium, fontSize: 15, color: theme.cream, marginTop: 6 }}>
          Roiul de vecini din Sector 3. Plată protejată, oameni verificați.
        </Text>
      </View>
      <ErrorText>{error}</ErrorText>
      <Text style={h2}>Lângă tine acum</Text>
      {nearby.length ? nearby.map((t) => <TaskCard key={t.id} t={t} />) : <Body muted>Niciun task deschis acum.</Body>}
      <Text style={[h2, { marginTop: 24 }]}>Task-urile mele</Text>
      {mine.length ? mine.map((t) => <TaskCard key={t.id} t={t} />) : <Body muted>Nu ai încă task-uri. Apasă + ca să postezi unul.</Body>}
    </ScrollView>
  );
}
const h2 = { fontFamily: theme.font.black, fontSize: 20, color: theme.ink, marginBottom: 12 };
