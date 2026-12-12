import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Body, Button, Check, ErrorText, H1 } from '@/components/ui';
import { refreshAccountGate } from '@/lib/account';
import { TERMS_TEXT, TERMS_VERSION, UNUSUAL_CLAUSES_TEXT } from '@/lib/legal';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export default function Consent() {
  const [terms, setTerms] = useState(false);
  const [clauses, setClauses] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (!terms || !clauses) return setError('Bifează ambele căsuțe ca să continui.');
    setError(''); setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('consents').upsert([
      { user_id: u.user!.id, kind: 'terms', version: TERMS_VERSION },
      { user_id: u.user!.id, kind: 'unusual_clauses', version: TERMS_VERSION },
    ], { ignoreDuplicates: true });
    setBusy(false);
    if (error) return setError('Nu am putut salva acordul. Încearcă din nou.');
    refreshAccountGate();
  }

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingTop: 72, paddingBottom: 60 }}>
      <H1>Regulile roiului</H1>
      <Body muted style={{ marginBottom: 12 }}>Înainte să intri, citește și acceptă regulile Beezly.</Body>
      <Button title="Citește Termenii și Condițiile" variant="ghost" onPress={() => router.push('/legal/termeni')} />
      <Button title="Citește Politica de confidențialitate" variant="ghost" onPress={() => router.push('/legal/confidentialitate')} />
      <Check label={TERMS_TEXT} checked={terms} onToggle={() => setTerms(!terms)} />
      <Check label={UNUSUAL_CLAUSES_TEXT} checked={clauses} onToggle={() => setClauses(!clauses)} />
      <ErrorText>{error}</ErrorText>
      <Button title="Continuă" variant="ink" busy={busy} disabled={!terms || !clauses} onPress={accept} />
      <Button title="Ieși din cont" variant="ghost" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
