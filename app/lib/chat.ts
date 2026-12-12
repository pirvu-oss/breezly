import { supabase } from '@/lib/supabase';

export type Message = { id: number; task_id: string; sender_id: string; body: string | null; image_path: string | null; created_at: string };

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

export async function sendText(taskId: string, me: string, body: string): Promise<void> {
  const { error } = await supabase.from('messages').insert({ task_id: taskId, sender_id: me, body });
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
