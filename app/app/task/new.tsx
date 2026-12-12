import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, Check, ErrorText, Field, H1 } from '@/components/ui';
import { WITHDRAWAL_TEXT, WITHDRAWAL_VERSION } from '@/lib/legal';
import { feeFor, holdAmount, MAX_LEAD_MS, validateTask } from '@/lib/money';
import { saveCard } from '@/lib/stripe';
import { supabase } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

type Category = { id: string; name_ro: string; requires_receipt: boolean };

/** "30" / "30,5" / "30.50" lei -> bani, or NaN. */
const toBani = (s: string) => (/^\d+([.,]\d{1,2})?$/.test(s.trim()) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : NaN);

const DAYS = [0, 1, 2, 3, 4, 5].map((d) => {
  const x = new Date(); x.setDate(x.getDate() + d);
  return { d, label: d === 0 ? 'Azi' : d === 1 ? 'Mâine' : x.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric' }) };
});

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={[s.chip, on && { backgroundColor: theme.ink }]}>
      <Text style={[s.chipText, on && { color: theme.honey }]}>{label}</Text>
    </Pressable>
  );
}

export default function NewTask() {
  // "Cere ajutor" from a provider's profile: only they see the task for 2 hours.
  const { provider } = useLocalSearchParams<{ provider?: string }>();
  const [providerName, setProviderName] = useState('');
  const [cats, setCats] = useState<Category[]>([]);
  const [step, setStep] = useState(1);
  const [cat, setCat] = useState<Category | null>(null);
  const [description, setDescription] = useState('');
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState('');
  const [address, setAddress] = useState('');
  const [labor, setLabor] = useState('');
  const [budget, setBudget] = useState('');
  const [withdrawal, setWithdrawal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { supabase.from('categories').select('*').eq('active', true).then(({ data }) => setCats(data ?? [])); }, []);
  useEffect(() => { if (provider) supabase.rpc('public_name', { p_id: provider }).then(({ data }) => setProviderName(data ?? '')); }, [provider]);

  const scheduledAt = (() => {
    const m = hour.trim().match(/^(\d{1,2})[:.](\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    const x = new Date(); x.setDate(x.getDate() + day); x.setHours(+m[1], +m[2], 0, 0);
    return x;
  })();
  const laborBani = toBani(labor);
  const budgetBani = cat?.requires_receipt ? (budget.trim() ? toBani(budget) : 0) : 0;

  function next() {
    setError('');
    if (step === 1 && !cat) return setError('Alege o categorie.');
    if (step === 2) {
      if (description.trim().length < 3) return setError('Descrie pe scurt ce e de făcut.');
      if (!scheduledAt) return setError('Scrie ora în formatul 14:30.');
      if (address.trim().length < 5) return setError('Scrie adresa (Sector 3).');
      if (scheduledAt.getTime() < Date.now() || scheduledAt.getTime() - Date.now() > MAX_LEAD_MS)
        return setError('Alege o oră între acum și 5 zile.');
    }
    setStep(step + 1);
  }

  async function post() {
    const err = Number.isNaN(laborBani) || Number.isNaN(budgetBani) ? 'Scrie suma în lei, de exemplu 50 sau 49,50.'
      : validateTask({ laborBani, budgetBani, categoryRequiresReceipt: !!cat?.requires_receipt, scheduledAt: scheduledAt!, now: new Date() });
    if (err) return setError(err);
    if (!withdrawal) return setError('Bifează acordul privind dreptul de retragere.');
    setError(''); setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data: p } = await supabase.from('profiles').select('default_payment_method').single();
      if (!p?.default_payment_method && !(await saveCard())) return setBusy(false);
      const { data, error } = await supabase.from('tasks').insert({
        client_id: u.user!.id, category_id: cat!.id, description: description.trim(), address: address.trim(),
        scheduled_at: scheduledAt!.toISOString(), labor_bani: laborBani, budget_bani: budgetBani, fee_bani: feeFor(laborBani),
        withdrawal_consent_version: WITHDRAWAL_VERSION, requested_provider_id: provider ?? null,
      }).select('id').single();
      if (error) throw new Error(error.message);
      router.replace(`/task/${data.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={s.step}>Pasul {step} din 3</Text>
      {provider && <Body muted>Ceri ajutor de la {providerName || 'un vecin anume'}. Timp de 2 ore doar acest vecin vede task-ul, apoi devine public.</Body>}
      {step === 1 && (
        <>
          <H1>Cu ce te ajută roiul?</H1>
          <View style={s.wrap}>{cats.map((c) => <Chip key={c.id} label={c.name_ro} on={cat?.id === c.id} onPress={() => setCat(c)} />)}</View>
        </>
      )}
      {step === 2 && (
        <>
          <H1>Ce, când și unde</H1>
          <Field label="Ce e de făcut" value={description} onChangeText={setDescription} multiline placeholder="Ex: montez o etajeră de 3 rafturi" />
          <Text style={s.label}>Ziua</Text>
          <View style={s.wrap}>{DAYS.map((d) => <Chip key={d.d} label={d.label} on={day === d.d} onPress={() => setDay(d.d)} />)}</View>
          <Field label="Ora" value={hour} onChangeText={setHour} placeholder="14:30" keyboardType="numbers-and-punctuation" />
          <Field label="Adresa (București, Sector 3)" value={address} onChangeText={setAddress} placeholder="Str. ..., nr., bloc, ap." />
        </>
      )}
      {step === 3 && (
        <>
          <H1>Cât oferi</H1>
          <Field label="Manoperă (lei)" value={labor} onChangeText={setLabor} keyboardType="decimal-pad" placeholder="minim 20" />
          {cat?.requires_receipt && (
            <Field label="Buget maxim produse (lei, max. 300)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="0" />
          )}
          {!Number.isNaN(laborBani) && laborBani > 0 && !Number.isNaN(budgetBani) && (
            <Card>
              <Row k="Manoperă" v={lei(laborBani)} />
              <Row k="Comision Beezly 8%" v={lei(feeFor(laborBani))} />
              {budgetBani > 0 && <Row k="Buget cumpărături (blocat)" v={lei(budgetBani)} />}
              <Row k="Se blochează pe card la acceptare" v={lei(holdAmount({ laborBani, budgetBani }))} bold />
              <Body muted style={{ fontSize: 12, marginTop: 6 }}>
                Banii doar se blochează. Prestatorul îi primește după ce confirmi că e gata treaba.
                {budgetBani > 0 ? ' Din buget plătești doar suma de pe bon.' : ''}
              </Body>
            </Card>
          )}
          <Card style={{ opacity: 0.6 }}><Body>☐ Protecție task ~2 lei · în curând</Body></Card>
          <Check label={WITHDRAWAL_TEXT} checked={withdrawal} onToggle={() => setWithdrawal(!withdrawal)} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {step < 3 ? <Button title="Mai departe" variant="ink" onPress={next} />
        : <Button title="Postează task-ul" variant="honey" busy={busy} disabled={!withdrawal} onPress={post} />}
      {step > 1 && <Button title="Înapoi" variant="ghost" onPress={() => { setError(''); setStep(step - 1); }} />}
    </ScrollView>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const f = { fontFamily: bold ? theme.font.black : theme.font.medium, color: theme.ink, fontSize: 15 };
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 }}><Text style={f}>{k}</Text><Text style={f}>{v}</Text></View>;
}

const s = StyleSheet.create({
  step: { fontFamily: theme.font.bold, color: theme.muted, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { borderRadius: 20, borderWidth: 1.5, borderColor: theme.ink, paddingHorizontal: 14, paddingVertical: 10 },
  chipText: { fontFamily: theme.font.bold, color: theme.ink },
  label: { fontFamily: theme.font.bold, fontSize: 13, color: theme.ink, marginBottom: 6 },
});
