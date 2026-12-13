import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';

/** Public URL of a profile photo (the avatars bucket is public; only approved paths are ever shown to others). */
export const avatarUrl = (path: string) => supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;

/**
 * Lets the person pick a square photo, uploads it to avatars/<uid>/ and sends it for review.
 * Returns the new path, or null if they backed out. Throws a Romanian message on failure.
 */
export async function pickAndUploadAvatar(uid: string): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5 });
  if (res.canceled) return null;
  const path = `${uid}/${Date.now()}.jpg`;
  const bytes = await (await fetch(res.assets[0].uri)).arrayBuffer();
  const up = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw new Error('Nu am putut încărca poza. Încearcă din nou.');
  const { error } = await supabase.rpc('set_avatar', { p_path: path });
  if (error) throw new Error('Nu am putut salva poza. Încearcă din nou.');
  return path;
}
