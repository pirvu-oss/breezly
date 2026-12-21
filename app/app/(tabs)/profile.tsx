import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badges } from '@/components/Badges';
import { Avatar, Body, Button, ErrorText, DarkHeader, Field } from '@/components/ui';
import { pickAndUploadAvatar } from '@/lib/avatar';
import { supabase } from '@/lib/supabase';
import { SUPPORT_EMAIL } from '@/lib/support';
import { theme } from '@/lib/theme';

type Profile = { id: string; full_name: string | null; phone: string | null; is_provider: boolean; id_verified: boolean; payouts_enabled: boolean;
  is_admin: boolean; avatar_path: string | null; avatar_status: 'pending' | 'approved' | 'rejected' | null; notify_categories: string[] | null };
type Pub = { rating: number | null; reviews_count: number; badges: string[] };
type Honey = { honey: number; level: string | null; next: number | null };

export default function ProfileTab() {
  const top = useSafeAreaInsets().top;
  const [p, setP] = useState<Profile | null>(null);
  const [pub, setPub] = useState<Pub | null>(null);
  const [honey, setHoney] = useState<Honey | null>(null);
  const [cats, setCats] = useState<{ id: string; name_ro: string }[]>([]);
  const [name, setName] = useState('');
  const [nameErr, setNameErr] = useState('');
  useFocusEffect(useCallback(() => {
    supabase.from('profiles').select('id,full_name,phone,is_provider,id_verified,payouts_enabled,is_admin,avatar_path,avatar_status,notify_categories').single().then(({ data }) => {
      setP(data); setName(data?.full_name ?? '');
      if (data) supabase.rpc('public_profile', { p_id: data.id }).then((r) => setPub(r.data));
      supabase.rpc('my_honey').then((r) => setHoney(r.data));
      supabase.from('categories').select('id,name_ro').eq('active', true).then((r) => setCats(r.data ?? []));
    });
  }, []));

  async function saveName() {
    if (!p || name.trim() === (p.full_name ?? '')) return;
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() || null }).eq('id', p.id);
    setNameErr(error ? 'Nu am putut salva numele.' : '');
    if (!error) setP({ ...p, full_name: name.trim() || null });
  }

  /** Which categories send "Task nou" pings; null in the DB means all of them. */
  async function toggleCat(id: string) {
    if (!p) return;
    const now = p.notify_categories ?? cats.map((c) => c.id);
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    const value = next.length === cats.length ? null : next;
    const { error } = await supabase.from('profiles').update({ notify_categories: value }).eq('id', p.id);
    if (error) return setNameErr('Nu am putut salva alegerea.');
    setP({ ...p, notify_categories: value });
  }

  async function changePhoto() {
    if (!p) return;
    setNameErr('');
    try {
      const path = await pickAndUploadAvatar(p.id);
      if (path) setP({ ...p, avatar_path: path, avatar_status: 'pending' });
    } catch (e) { setNameErr((e as Error).message); }
  }

  /** GDPR export: everything we keep about you, shared as JSON to wherever you want it. */
  async function myData() {
    const { data, error } = await supabase.rpc('my_data');
    if (error) return setNameErr('Nu am putut pregăti datele. Încearcă din nou.');
    await Share.share({ title: 'Datele mele Beezly', message: JSON.stringify(data, null, 2) });
  }

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ paddingBottom: 120 }}>
      <DarkHeader top={top + 24}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Schimbă poza de profil" onPress={changePhoto}>
            <Avatar name={p?.full_name || 'Eu'} path={p?.avatar_path} size={72} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: theme.honey,
              borderWidth: 2, borderColor: theme.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: theme.font.black, fontSize: 14, color: theme.ink, lineHeight: 16 }}>+</Text>
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: theme.font.black, fontSize: 24, color: theme.cream }}>{p?.full_name || 'Profil'}</Text>
            <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.mutedOnInk, marginTop: 2 }}>
              {p?.phone ?? ''}{p ? ' · ' : ''}{p?.id_verified && p.payouts_enabled ? 'Prestator verificat' : p?.is_provider ? 'Verificare în curs' : 'Client'}
            </Text>
            {pub && <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.honey, marginTop: 2 }}>
              {pub.rating != null ? `${String(pub.rating).replace('.', ',')} ★ · ${pub.reviews_count} recenzii` : 'Încă nicio recenzie'}
            </Text>}
          </View>
        </View>
      </DarkHeader>
      <View style={{ padding: 20 }}>
      {p && p.avatar_status !== 'approved' && (
        <Pressable accessibilityRole="button" onPress={changePhoto} style={{ backgroundColor: p.avatar_status === 'rejected' ? '#FBE3E1' : theme.honeyPale,
          borderRadius: 20, padding: 14, marginBottom: 16 }}>
          <Text style={{ fontFamily: theme.font.black, fontSize: 15, color: theme.ink }}>
            {p.avatar_status === 'pending' ? 'Poza e în verificare' : p.avatar_status === 'rejected' ? 'Poza nu a fost acceptată' : 'Adaugă o poză de profil'}
          </Text>
          <Text style={{ fontFamily: theme.font.medium, fontSize: 13, color: theme.inkSofter, marginTop: 2 }}>
            {p.avatar_status === 'pending' ? 'O verificăm de obicei în aceeași zi. Vecinii o văd după aprobare.'
              : p.avatar_status === 'rejected' ? 'Alege o poză clară cu fața ta, fără ochelari de soare.'
              : p.is_provider ? 'Ai nevoie de ea ca să accepți task-uri. Vecinii vor să știe cine vine.' : 'Vecinii au mai multă încredere când văd cu cine vorbesc.'}
          </Text>
        </Pressable>
      )}
      {pub && <View style={{ marginBottom: 16 }}><Badges list={pub.badges} /></View>}
      {honey && (
        <View style={{ backgroundColor: theme.honeyPale, borderRadius: 20, padding: 14, marginBottom: 16 }}>
          <Text style={{ fontFamily: theme.font.black, fontSize: 18, color: theme.ink }}>🍯 {honey.honey} Miere{honey.level ? ` · ${honey.level}` : ''}</Text>
          <Text style={{ fontFamily: theme.font.medium, fontSize: 13, color: theme.inkSofter, marginTop: 2 }}>
            {p?.is_provider && honey.next ? `Încă ${honey.next} task-uri până la nivelul următor. ` : ''}
            Primești Miere pentru fiecare task încheiat și pentru notele de 5 stele. În curând o poți folosi ca reducere la comision.
          </Text>
        </View>
      )}
      <Field label="Numele tău" value={name} onChangeText={setName} placeholder="Ex.: Ana Popescu" onBlur={saveName} />
      <Body muted style={{ fontSize: 13, marginTop: -8 }}>Vecinii văd doar prenumele și inițiala.</Body>
      <ErrorText>{nameErr}</ErrorText>
      {/* `as never`: the typed-routes list only learns about /wallet on the next `expo start`. */}
      {p?.is_provider && <Button title="💛 Portofel · retrage banii" variant="honey" onPress={() => router.push('/wallet' as never)} />}
      {p?.id_verified && p.payouts_enabled && cats.length > 0 && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ fontFamily: theme.font.black, fontSize: 15, color: theme.ink, marginBottom: 8 }}>Primesc notificări pentru</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cats.map((c) => {
              const on = !p.notify_categories || p.notify_categories.includes(c.id);
              return (
                <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleCat(c.id)}
                  style={{ borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: on ? theme.honey : theme.white }}>
                  <Text style={{ fontFamily: theme.font.bold, fontSize: 13, color: theme.ink }}>{c.name_ro}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {p && <Button title="Profilul meu public" variant="ghost" onPress={() => router.push(`/user/${p.id}`)} />}
      {!(p?.id_verified && p.payouts_enabled) && (
        <Button title={p?.is_provider ? 'Continuă verificarea' : 'Devino prestator'} variant="ink" onPress={() => router.push('/provider/onboard')} />
      )}
      {p?.is_admin && <Button title="Panou admin" variant="ink" onPress={() => router.push('/admin')} />}
      <Button title="Documente legale" variant="ghost" onPress={() => router.push('/legal')} />
      <Button title="Scrie-ne (ajutor, idei, probleme)" variant="ghost"
        onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Beezly: ajutor')}`)} />
      <Button title="Descarcă datele mele" variant="ghost" onPress={myData} />
      <Button title="Ieși din cont" variant="ghost" onPress={() => supabase.auth.signOut()} />
      <Button title="Șterge contul" variant="ghost" onPress={() => router.push('/delete-account')} />
      </View>
    </ScrollView>
  );
}
