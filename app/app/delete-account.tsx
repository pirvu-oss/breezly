import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Body, Button, Card, ErrorText, H1 } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { SUPPORT_EMAIL } from '@/lib/support';

export default function DeleteAccount() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setError(''); setBusy(true);
    const { error } = await supabase.rpc('request_account_deletion');
    if (error) { setBusy(false); return setError('Nu am putut trimite cererea. Încearcă din nou.'); }
    await supabase.auth.signOut();
  }

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <H1>Ștergi contul?</H1>
      <Card>
        <Body>• Contul se dezactivează imediat și ieși din aplicație.</Body>
        <Body>• Task-urile tale încă neacceptate se anulează.</Body>
        <Body>• Ai 14 zile să te răzgândești: scrie-ne la {SUPPORT_EMAIL}.</Body>
        <Body>• După 14 zile datele se șterg. Dacă ai un task în curs sau bani blocați, ștergerea așteaptă până se termină.</Body>
        <Body>• Păstrăm doar ce cere legea: facturile și tranzacțiile, datele fiscale DAC7 pentru prestatori.</Body>
      </Card>
      <ErrorText>{error}</ErrorText>
      <Button title="Da, șterge contul" variant="ink" busy={busy} onPress={confirm} />
    </ScrollView>
  );
}
