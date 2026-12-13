import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badges } from '@/components/Badges';
import { Avatar, Body, Button, ErrorText, DarkHeader, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Profile = { id: string; full_name: string | null; phone: string | null; is_provider: boolean; id_verified: boolean; payouts_enabled: boolean; is_admin: boolean };
type Pub = { rating: number | null; reviews_count: number; badges: string[] };

export default function ProfileTab() {
  const top = useSafeAreaInsets().top;
  const [p, setP] = useState<Profile | null>(null);
  const [pub, setPub] = useState<Pub | null>(null);
  const [name, setName] = useState('');
  const [nameErr, setNameErr] = useState('');
  useFocusEffect(useCallback(() => {
    supabase.from('profiles').select('id,full_name,phone,is_provider,id_verified,payouts_enabled,is_admin').single().then(({ data }) => {
      setP(data); setName(data?.full_name ?? '');
      if (data) supabase.rpc('public_profile', { p_id: data.id }).then((r) => setPub(r.data));
    });
  }, []));

  async function saveName() {
    if (!p || name.trim() === (p.full_name ?? '')) return;
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() || null }).eq('id', p.id);
    setNameErr(error ? 'Nu am putut salva numele.' : '');
    if (!error) setP({ ...p, full_name: name.trim() || null });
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
          <Avatar name={p?.full_name || 'Eu'} size={64} />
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
      {pub && <View style={{ marginBottom: 16 }}><Badges list={pub.badges} /></View>}
      <Field label="Numele tău" value={name} onChangeText={setName} placeholder="Ex.: Ana Popescu" onBlur={saveName} />
      <Body muted style={{ fontSize: 13, marginTop: -8 }}>Vecinii văd doar prenumele și inițiala.</Body>
      <ErrorText>{nameErr}</ErrorText>
      {p?.is_provider && <Button title="💛 Portofel · retrage banii" variant="honey" onPress={() => router.push('/wallet')} />}
      {p && <Button title="Profilul meu public" variant="ghost" onPress={() => router.push(`/user/${p.id}`)} />}
      {!(p?.id_verified && p.payouts_enabled) && (
        <Button title={p?.is_provider ? 'Continuă verificarea' : 'Devino prestator'} variant="ink" onPress={() => router.push('/provider/onboard')} />
      )}
      {p?.is_admin && <Button title="Panou admin" variant="ink" onPress={() => router.push('/admin')} />}
      <Button title="Documente legale" variant="ghost" onPress={() => router.push('/legal')} />
      <Button title="Descarcă datele mele" variant="ghost" onPress={myData} />
      <Button title="Ieși din cont" variant="ghost" onPress={() => supabase.auth.signOut()} />
      <Button title="Șterge contul" variant="ghost" onPress={() => router.push('/delete-account')} />
      </View>
    </ScrollView>
  );
}
