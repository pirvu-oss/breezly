import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, TextInput, View } from 'react-native';
import { ReportForm } from '@/components/ReportButton';
import { Body, ErrorText } from '@/components/ui';
import { CHAT_WRITABLE, ISSUES, loadMessages, type Message, type MessageKind, onNewMessage, photoUrl, sendPhoto, sendText } from '@/lib/chat';
import { supabase } from '@/lib/supabase';
import { markRead } from '@/lib/unread';
import { theme } from '@/lib/theme';

type ChatTask = { status: string; client_id: string; provider_id: string | null; description: string };

const ASK_PHOTO = 'Îmi trimiți o poză?';
const ASK_OK = 'E totul în regulă?';
const SAY_OK = 'Totul e în regulă 👍';

function Photo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return uri ? <Image source={{ uri }} style={{ width: 220, height: 220, borderRadius: 16 }} accessibilityLabel="Poză" /> : null;
}

function Chip({ label, onPress, tone = 'light' }: { label: string; onPress: () => void; tone?: 'light' | 'ink' | 'alert' }) {
  const bg = tone === 'ink' ? theme.ink : tone === 'alert' ? '#FBE3E1' : theme.white;
  const fg = tone === 'ink' ? theme.honey : tone === 'alert' ? theme.danger : theme.ink;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.chip, { backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[s.chipText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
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
  const [issues, setIssues] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    let off = () => {};
    let gone = false; // left the screen before loading finished: don't open a live channel nobody closes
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
      if (gone) return;
      off = onNewMessage(taskId, (m) => setMsgs((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m])));
    })();
    return () => { gone = true; off(); };
  }, [taskId]);

  useEffect(() => { if (msgs.length) markRead(taskId, msgs[msgs.length - 1].id); }, [taskId, msgs]);

  /** Sends a text or a quick action; true when it went. */
  async function post(body: string, kind?: MessageKind): Promise<boolean> {
    if (!me) return false;
    setError('');
    try {
      await (kind ? sendText(taskId, me, body, kind) : sendText(taskId, me, body));
      setMsgs(await loadMessages(taskId));
      return true;
    } catch (e) { setError((e as Error).message); return false; }
  }

  async function send() {
    const body = text.trim();
    if (body && (await post(body))) setText('');
  }

  /** Camera first (a photo from the walk right now), the gallery if the camera is refused. */
  async function photo(fromCamera: boolean) {
    if (!me) return;
    const cam = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: false };
    const res = cam.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ['images'] });
    if (res.canceled) return;
    setError('');
    try { await sendPhoto(taskId, me, res.assets[0].uri); setMsgs(await loadMessages(taskId)); } catch (e) { setError((e as Error).message); }
  }

  const writable = !!task && CHAT_WRITABLE.includes(task.status);
  const isClient = !!task && me === task.client_id;
  const isProvider = !!task && me === task.provider_id;
  // The last request from the owner still waiting for an answer gets a one-tap reply button.
  const lastAsk = [...msgs].reverse().find((m) => m.sender_id !== me && (m.kind === 'photo_request' || m.kind === 'ok_check'));
  const answered = lastAsk && msgs.some((m) => m.id > lastAsk.id && m.sender_id === me);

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
          const kind = m.kind ?? 'text';
          if (kind === 'issue') return (
            <View key={m.id} style={[s.special, s.issue, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
              <Text style={[s.specialTitle, { color: theme.danger }]}>⚠️ Problemă</Text>
              <Text style={s.specialBody}>{m.body}</Text>
              {!mine && <Text style={s.specialHint}>Scrie-i aici ce să facă. Dacă e grav, deschide o reclamație din task.</Text>}
            </View>
          );
          if (kind === 'photo_request' || kind === 'ok_check') return (
            <View key={m.id} style={[s.special, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
              <Text style={s.specialTitle}>{kind === 'photo_request' ? '📸 Cere o poză' : '💛 Întreabă cum merge'}</Text>
              <Text style={s.specialBody}>{m.body}</Text>
            </View>
          );
          return (
            <Pressable key={m.id} onLongPress={mine ? undefined : () => setReporting(m.id)}
              accessibilityHint={mine ? undefined : 'Apasă lung ca să raportezi mesajul'}
              style={[s.bubble, { alignSelf: mine ? 'flex-end' : 'flex-start', padding: m.image_path ? 6 : 12,
                backgroundColor: kind === 'ok' ? '#DDF5E3' : mine ? theme.honey : theme.white }]}>
              {m.image_path ? <Photo path={m.image_path} /> : <Text style={s.text}>{m.body}</Text>}
            </Pressable>
          );
        })}
        {reporting != null && <ReportForm targetType="message" targetId={String(reporting)} onClose={() => setReporting(null)} />}
      </ScrollView>
      <ErrorText>{error}</ErrorText>
      {task && !writable ? (
        <Body muted style={{ textAlign: 'center', padding: 16 }}>Conversația s-a încheiat.</Body>
      ) : (
        <>
          {isProvider && lastAsk && !answered && (
            <View style={s.answer}>
              <Text style={s.answerText}>{lastAsk.kind === 'photo_request' ? `${other || 'Clientul'} vrea o poză acum.` : `${other || 'Clientul'} întreabă dacă e totul ok.`}</Text>
              {lastAsk.kind === 'photo_request'
                ? <Chip label="📸 Fă poza" tone="ink" onPress={() => photo(true)} />
                : <Chip label="👍 Totul e ok" tone="ink" onPress={() => post(SAY_OK, 'ok')} />}
            </View>
          )}
          {issues && (
            <View style={s.issues}>
              {ISSUES.map((i) => <Chip key={i} label={i} tone="alert" onPress={() => { setIssues(false); post(i, 'issue'); }} />)}
              <Chip label="Anulează" onPress={() => setIssues(false)} />
            </View>
          )}
          {(isClient || isProvider) && !issues && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
              {isClient && <Chip label="📸 Cere o poză" onPress={() => post(ASK_PHOTO, 'photo_request')} />}
              {isClient && <Chip label="Totul ok?" onPress={() => post(ASK_OK, 'ok_check')} />}
              {isProvider && <Chip label="👍 Totul e ok" onPress={() => post(SAY_OK, 'ok')} />}
              {isProvider && <Chip label="⚠️ Problemă" tone="alert" onPress={() => setIssues(true)} />}
            </ScrollView>
          )}
          <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: 28, alignItems: 'center' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Trimite o poză" onPress={() => photo(isProvider)} style={s.round}>
              <Text style={{ fontSize: 20 }}>📷</Text>
            </Pressable>
            <TextInput accessibilityLabel="Mesaj" value={text} onChangeText={setText} placeholder="Scrie un mesaj" maxLength={2000}
              placeholderTextColor={theme.muted} multiline style={s.input} />
            <Pressable accessibilityRole="button" accessibilityLabel="Trimite" onPress={send} style={s.send}>
              <Text style={{ color: theme.honey, fontFamily: theme.font.black }}>Trimite</Text>
            </Pressable>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  bubble: { maxWidth: '80%', borderRadius: 20 },
  text: { fontFamily: theme.font.medium, color: theme.ink, fontSize: 15 },
  special: { maxWidth: '85%', backgroundColor: theme.honeyPale, borderRadius: 20, padding: 14, borderWidth: 1.5, borderColor: theme.honey },
  issue: { backgroundColor: '#FBE3E1', borderColor: theme.danger },
  specialTitle: { fontFamily: theme.font.black, fontSize: 13, color: theme.ink, marginBottom: 2 },
  specialBody: { fontFamily: theme.font.bold, fontSize: 15, color: theme.ink },
  specialHint: { fontFamily: theme.font.medium, fontSize: 12, color: theme.inkSofter, marginTop: 6 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1, borderColor: theme.line },
  chipText: { fontFamily: theme.font.bold, fontSize: 14 },
  answer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginBottom: 8, backgroundColor: theme.white,
    borderRadius: 20, padding: 10, paddingLeft: 14 },
  answerText: { flex: 1, fontFamily: theme.font.bold, fontSize: 14, color: theme.ink },
  issues: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.white, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, backgroundColor: theme.white, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12,
    fontFamily: theme.font.medium, fontSize: 15, color: theme.ink },
  send: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: theme.ink, justifyContent: 'center' },
});
