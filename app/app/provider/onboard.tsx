import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { Body, Button, Card, ErrorText, Field, H1 } from '@/components/ui';
import { cnpBirth, validCnp } from '@/lib/cnp';
import { callFn, supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

type Status = { is_provider: boolean; id_verified: boolean; payouts_enabled: boolean };

/** DD.MM.YYYY -> YYYY-MM-DD, or null. */
function isoDate(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

export default function Onboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [f, setF] = useState({ legal_name: '', cnp: '', address: '', birth: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const [{ data: p }, { data: t }] = await Promise.all([
      supabase.from('profiles').select('is_provider,id_verified,payouts_enabled').single(),
      supabase.from('provider_tax_info').select('*').eq('user_id', u.user!.id).maybeSingle(),
    ]);
    setStatus(p);
    if (t) setF({ legal_name: t.legal_name, cnp: t.cnp, address: t.address, birth: t.birth_date.split('-').reverse().join('.') });
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function submit() {
    const birth = isoDate(f.birth);
    if (f.legal_name.trim().split(/\s+/).length < 2) return setError('Scrie numele complet, ca în buletin.');
    if (!/^[1-9]\d{12}$/.test(f.cnp)) return setError('CNP-ul are 13 cifre.');
    if (!validCnp(f.cnp)) return setError('CNP-ul nu e valid. Verifică cifrele din buletin.');
    if (f.address.trim().length < 5) return setError('Scrie adresa de domiciliu.');
    if (!birth) return setError('Data nașterii în formatul ZZ.LL.AAAA.');
    if (cnpBirth(f.cnp) && cnpBirth(f.cnp) !== birth) return setError('Data nașterii nu se potrivește cu CNP-ul.');
    setError(''); setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('provider_tax_info').upsert({
        user_id: u.user!.id, legal_name: f.legal_name.trim(), cnp: f.cnp, address: f.address.trim(), birth_date: birth,
      });
      if (error) throw new Error('Nu am putut salva datele fiscale.');
      const { url } = await callFn<{ url: string }>('stripe-onboard');
      await WebBrowser.openAuthSessionAsync(url, 'beezly://provider/onboard');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const verified = status?.id_verified && status.payouts_enabled;
  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <H1>Câștigă ajutându-ți vecinii</H1>
      <Body muted style={{ marginBottom: 16 }}>
        Nu plătești nimic. Ai nevoie de buletin și IBAN. Datele fiscale sunt cerute de lege (DAC7) și le vede doar Beezly.
      </Body>
      {status?.is_provider && (
        <Card><Body>{verified ? '✓ Verificat. Poți accepta task-uri.' : '⏳ Verificare în curs'}</Body></Card>
      )}
      <Field label="Nume legal" value={f.legal_name} onChangeText={(v) => setF({ ...f, legal_name: v })} autoComplete="name" />
      <Field label="CNP" value={f.cnp} onChangeText={(v) => setF({ ...f, cnp: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={13} />
      <Field label="Adresă de domiciliu" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} />
      <Field label="Data nașterii" value={f.birth} onChangeText={(v) => setF({ ...f, birth: v })} placeholder="ZZ.LL.AAAA" />
      <Button title={status?.is_provider ? 'Continuă la verificare' : 'Mai departe: buletin și IBAN'} variant="ink" busy={busy} onPress={submit} />
      <ErrorText>{error}</ErrorText>
    </ScrollView>
  );
}
