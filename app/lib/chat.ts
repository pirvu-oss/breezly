import { supabase } from '@/lib/supabase';

/** Quick actions travel as messages with a kind, so they show specially and push with their own title. */
export type MessageKind = 'text' | 'photo_request' | 'ok_check' | 'ok' | 'issue';
export type Message = {
  id: number; task_id: string; sender_id: string; body: string | null; image_path: string | null; created_at: string; kind?: MessageKind;
};

/** What the walker can report in one tap (the owner sees it highlighted). */
export const ISSUES = [
  'Șchiopătează / îl doare piciorul',
  'A mâncat ceva de pe jos',
  'S-a speriat și trage tare',
  'Vreme rea, scurtez plimbarea',
  'A făcut diaree / a vomitat',
];

/** Same rule as the database: chat is writable only while the task is still moving. */
export const CHAT_WRITABLE = ['needs_client_auth', 'accepted', 'done', 'disputed'];

export async function loadMessages(taskId: string): Promise<Message[]> {
  const { data } = await supabase.from('messages').select('*').eq('task_id', taskId).order('id');
  return data ?? [];
}

/** Live new messages; returns the unsubscribe function. */
export function onNewMessage(taskId: string, cb: (m: Message) => void): () => void {
  const ch = supabase.channel(`chat:${taskId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `task_id=eq.${taskId}` },
      (p) => cb(p.new as Message))
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

export async function sendText(taskId: string, me: string, body: string, kind?: MessageKind): Promise<void> {
  const { error } = await supabase.from('messages').insert({ task_id: taskId, sender_id: me, body, ...(kind ? { kind } : {}) });
  if (error) throw new Error('Mesajul nu a plecat. Încearcă din nou.');
}

export async function sendPhoto(taskId: string, me: string, uri: string): Promise<void> {
  const path = `${taskId}/${Date.now()}.jpg`;
  const bytes = await (await fetch(uri)).arrayBuffer();
  const up = await supabase.storage.from('chat').upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw new Error('Nu am putut trimite poza.');
  const { error } = await supabase.from('messages').insert({ task_id: taskId, sender_id: me, image_path: path });
  if (error) throw new Error('Nu am putut trimite poza.');
}

export async function photoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('chat').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
