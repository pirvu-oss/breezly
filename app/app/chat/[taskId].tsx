import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, Text, TextInput, View } from 'react-native';
import { ReportForm } from '@/components/ReportButton';
import { Body, ErrorText } from '@/components/ui';
import { CHAT_WRITABLE, loadMessages, type Message, onNewMessage, photoUrl, sendPhoto, sendText } from '@/lib/chat';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type ChatTask = { status: string; client_id: string; provider_id: string | null; description: string };

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return uri ? <Image source={{ uri }} style={{ width: 200, height: 200, borderRadius: 16 }} accessibilityLabel="Poză" /> : null;
}

export default function Chat() {
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const [me, setMe] = useState<string | null>(null);
  const [task, setTask] = useState<ChatTask | null>(null);
  const [other, setOther] = useState('');
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    let off = () => {};
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      setMe(uid);
      const { data: t } = await supabase.from('tasks').select('status,client_id,provider_id,description').eq('id', taskId).maybeSingle();
      setTask(t);
      if (t?.provider_id) {
        const { data: n } = await supabase.rpc('public_name', { p_id: uid === t.client_id ? t.provider_id : t.client_id });
        setOther(n ?? '');
      }
      setMsgs(await loadMessages(taskId));
      off = onNewMessage(taskId, (m) => setMsgs((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m])));
    })();
    return () => off();
  }, [taskId]);

  async function send() {
    const body = text.trim();
    if (!body || !me) return;
    setError('');
    try { await sendText(taskId, me, body); setText(''); setMsgs(await loadMessages(taskId)); } catch (e) { setError((e as Error).message); }
  }

  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ['images'] });
    if (res.canceled || !me) return;
    setError('');
    try { await sendPhoto(taskId, me, res.assets[0].uri); setMsgs(await loadMessages(taskId)); } catch (e) { setError((e as Error).message); }
  }

  const writable = !!task && CHAT_WRITABLE.includes(task.status);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: other || 'Mesaje' }} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {task && <Body muted style={{ textAlign: 'center', marginBottom: 8 }}>{task.description}</Body>}
        <Body muted style={{ textAlign: 'center', fontSize: 12, marginBottom: 8 }}>
          Vorbiți aici, nu pe telefon: așa vă protejează Beezly dacă apare o problemă.
        </Body>
        {msgs.map((m) => {
          const mine = m.sender_id === me;
          return (
            <Pressable key={m.id} onLongPress={mine ? undefined : () => setReporting(m.id)}
              accessibilityHint={mine ? undefined : 'Apasă lung ca să raportezi mesajul'}
              style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%',
              backgroundColor: mine ? theme.honey : theme.white, borderRadius: 20, padding: m.image_path ? 6 : 12 }}>
              {m.image_path ? <Photo path={m.image_path} /> : <Text style={{ fontFamily: theme.font.medium, color: theme.ink, fontSize: 15 }}>{m.body}</Text>}
            </Pressable>
          );
        })}
        {reporting != null && <ReportForm targetType="message" targetId={String(reporting)} onClose={() => setReporting(null)} />}
      </ScrollView>
      <ErrorText>{error}</ErrorText>
      {task && !writable ? (
        <Body muted style={{ textAlign: 'center', padding: 16 }}>Conversația s-a încheiat.</Body>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 28, alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Trimite o poză" onPress={pick}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.white, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 20 }}>📷</Text>
          </Pressable>
          <TextInput accessibilityLabel="Mesaj" value={text} onChangeText={setText} placeholder="Scrie un mesaj" maxLength={2000}
            placeholderTextColor={theme.muted} multiline
            style={{ flex: 1, backgroundColor: theme.white, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12,
              fontFamily: theme.font.medium, fontSize: 15, color: theme.ink }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Trimite" onPress={send}
            style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: theme.ink, justifyContent: 'center' }}>
            <Text style={{ color: theme.honey, fontFamily: theme.font.black }}>Trimite</Text>
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
