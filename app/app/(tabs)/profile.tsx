import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Body, Button, Card, H1, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';

type Profile = { phone: string | null; is_provider: boolean; id_verified: boolean; payouts_enabled: boolean };

export default function ProfileTab() {
  const [p, setP] = useState<Profile | null>(null);
  useFocusEffect(useCallback(() => {
    supabase.from('profiles').select('phone,is_provider,id_verified,payouts_enabled').single().then(({ data }) => setP(data));
  }, []));

  return (
    <Screen style={{ paddingTop: 72 }}>
      <H1>Profil</H1>
      <Card>
        <Body>{p?.phone ?? ''}</Body>
        <Body muted>
          {p?.id_verified && p.payouts_enabled ? '✓ Prestator verificat' : p?.is_provider ? 'Verificare în curs' : 'Client'}
        </Body>
      </Card>
      {!(p?.id_verified && p.payouts_enabled) && (
        <Button title={p?.is_provider ? 'Continuă verificarea' : 'Devino prestator'} variant="ink" onPress={() => router.push('/provider/onboard')} />
      )}
      <Button title="Documente legale" variant="ghost" onPress={() => router.push('/legal')} />
      <Button title="Ieși din cont" variant="ghost" onPress={() => supabase.auth.signOut()} />
      <Button title="Șterge contul" variant="ghost" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}
