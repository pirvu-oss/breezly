import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TaskCard, type TaskRow } from '@/components/TaskCard';
import { Body, ErrorText, Field, H1 } from '@/components/ui';
import { matches } from '@/lib/search';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Category = { id: string; name_ro: string };

export default function Search() {
  const top = useSafeAreaInsets().top;
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Same query as Home: RLS returns my tasks plus open Sector 3 tasks if I'm a verified provider.
  const load = useCallback(async () => {
    setLoading(true);
    const [t, c] = await Promise.all([
      supabase.from('tasks').select('*, categories(name_ro)').not('status', 'in', '(cancelled,expired)').order('scheduled_at').limit(200),
      supabase.from('categories').select('id,name_ro').eq('active', true),
    ]);
    setLoading(false);
    setCats(c.data ?? []);
    if (t.error) return setError('Nu am putut încărca task-urile.');
    setError(''); setRows(t.data as TaskRow[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const found = rows.filter((t) => matches(t, q, cat));

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ paddingTop: top + 12, paddingHorizontal: 16, paddingBottom: 120 }}
      keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <H1>Caută</H1>
      <Field label="Caută un task" value={q} onChangeText={setQ} placeholder="Ex: etajeră, farmacie, Titan" autoCorrect={false} />
      <View style={s.wrap}>
        {cats.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: cat === c.id }}
            onPress={() => setCat(cat === c.id ? null : c.id)} style={[s.chip, cat === c.id && { backgroundColor: theme.honey }]}>
            <Text style={s.chipText}>{c.name_ro}</Text>
          </Pressable>
        ))}
      </View>
      <ErrorText>{error}</ErrorText>
      {found.length ? found.map((t) => <TaskCard key={t.id} t={t} />)
        : <Body muted>{q || cat ? 'Nimic găsit. Încearcă alte cuvinte.' : 'Niciun task acum. Trage în jos ca să reîncarci.'}</Body>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { borderRadius: 20, backgroundColor: theme.white, paddingHorizontal: 14, paddingVertical: 9 },
  chipText: { fontFamily: theme.font.bold, color: theme.ink, fontSize: 13 },
});
