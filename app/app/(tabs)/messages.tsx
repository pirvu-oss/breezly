import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { Body, Button, H1 } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { lastRead } from '@/lib/unread';

type Convo = { taskId: string; title: string; other: string; last: string; unread: boolean };

export default function Messages() {
  const [rows, setRows] = useState<Convo[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: u } = await supabase.auth.getUser();
    const me = u.user?.id;
    // RLS returns only my tasks plus open ones; chat exists once someone accepted.
    const { data: tasks } = await supabase.from('tasks').select('id,description,client_id,provider_id,status')
      .not('provider_id', 'is', null).in('status', ['needs_client_auth', 'accepted', 'done', 'disputed', 'paid_out'])
      .order('scheduled_at', { ascending: false }).limit(50);
    const mine = (tasks ?? []).filter((t) => t.client_id === me || t.provider_id === me);
    const { data: msgs } = mine.length
      ? await supabase.from('messages').select('id,task_id,sender_id,body,image_path').in('task_id', mine.map((t) => t.id)).order('id', { ascending: false }).limit(300)
      : { data: [] };
    const seen = await Promise.all(mine.map((t) => lastRead(t.id)));
    const names = await Promise.all(mine.map((t) =>
      supabase.rpc('public_name', { p_id: t.client_id === me ? t.provider_id : t.client_id }).then((r) => (r.data as string) ?? '')));
    setRows(mine.map((t, i) => {
      const m = (msgs ?? []).find((x) => x.task_id === t.id);
      return { taskId: t.id, title: t.description, other: names[i], last: m ? (m.body ?? '📷 Poză') : 'Niciun mesaj încă',
        unread: !!m && m.sender_id !== me && m.id > seen[i] };
    }));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingTop: 72, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <H1>Mesaje</H1>
      {!rows.length && !loading && (
        <>
          <Body muted>Conversațiile apar aici după ce cineva acceptă un task de-al tău sau accepți tu unul.</Body>
          <Button title="Postează un task" variant="honey" onPress={() => router.push('/task/new')} />
        </>
      )}
      {rows.map((c) => (
        <Pressable key={c.taskId} accessibilityRole="button" onPress={() => router.push(`/chat/${c.taskId}`)}
          style={{ backgroundColor: theme.white, borderRadius: theme.radius.card, padding: 16, marginBottom: 12 }}>
          <Text style={{ fontFamily: theme.font.black, color: theme.ink, fontSize: 16 }}>
            {c.unread && <Text accessibilityLabel="Mesaj necitit" style={{ color: theme.honey }}>● </Text>}{c.other}
          </Text>
          <Text style={{ fontFamily: theme.font.bold, color: theme.muted, fontSize: 12, marginVertical: 2 }} numberOfLines={1}>{c.title}</Text>
          <Text style={{ fontFamily: c.unread ? theme.font.bold : theme.font.regular, color: theme.ink, fontSize: 14 }} numberOfLines={1}>{c.last}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
