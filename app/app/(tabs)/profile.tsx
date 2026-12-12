import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Share } from 'react-native';
import { Badges } from '@/components/Badges';
import { Body, Button, Card, ErrorText, Field, H1 } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Profile = { id: string; full_name: string | null; phone: string | null; is_provider: boolean; id_verified: boolean; payouts_enabled: boolean; is_admin: boolean };
type Pub = { rating: number | null; reviews_count: number; badges: string[] };

export default function ProfileTab() {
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
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingTop: 72, paddingBottom: 120 }}>
      <H1>Profil</H1>
      <Card>
        <Body>{p?.phone ?? ''}</Body>
        {pub && <Body>{pub.rating != null ? `★ ${String(pub.rating).replace('.', ',')} · ${pub.reviews_count} recenzii` : 'Încă nicio recenzie'}</Body>}
        <Body muted>
          {p?.id_verified && p.payouts_enabled ? '✓ Prestator verificat' : p?.is_provider ? 'Verificare în curs' : 'Client'}
        </Body>
      </Card>
      {pub && <Badges list={pub.badges} />}
      <Field label="Numele tău" value={name} onChangeText={setName} placeholder="Ex.: Ana Popescu" onBlur={saveName} />
      <Body muted style={{ fontSize: 13, marginTop: -8 }}>Vecinii văd doar prenumele și inițiala.</Body>
      <ErrorText>{nameErr}</ErrorText>
      {p && <Button title="Profilul meu public" variant="ghost" onPress={() => router.push(`/user/${p.id}`)} />}
      {!(p?.id_verified && p.payouts_enabled) && (
        <Button title={p?.is_provider ? 'Continuă verificarea' : 'Devino prestator'} variant="ink" onPress={() => router.push('/provider/onboard')} />
      )}
      {p?.is_admin && <Button title="Panou admin" variant="ink" onPress={() => router.push('/admin')} />}
      <Button title="Documente legale" variant="ghost" onPress={() => router.push('/legal')} />
      <Button title="Descarcă datele mele" variant="ghost" onPress={myData} />
      <Button title="Ieși din cont" variant="ghost" onPress={() => supabase.auth.signOut()} />
      <Button title="Șterge contul" variant="ghost" onPress={() => router.push('/delete-account')} />
    </ScrollView>
  );
}
