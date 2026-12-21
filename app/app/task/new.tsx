import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BeeMark } from '@/components/Hex';
import { Body, Button, Card, Check, DarkHeader, ErrorText, Field } from '@/components/ui';
import { WITHDRAWAL_TEXT, WITHDRAWAL_VERSION } from '@/lib/legal';
import { feeFor, holdAmount, MAX_LEAD_MS, validateTask } from '@/lib/money';
import { addressFromCoords, currentCoords } from '@/lib/location';
import { saveCard } from '@/lib/stripe';
import { supabase } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

type Category = { id: string; name_ro: string; requires_receipt: boolean };

/** "30" / "30,5" / "30.50" lei -> bani, or NaN. */
const toBani = (s: string) => (/^\d+([.,]\d{1,2})?$/.test(s.trim()) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : NaN);

// Built on each render so "Azi" stays right if the screen stays open past midnight.
const days = () => [0, 1, 2, 3, 4, 5].map((d) => {
  const x = new Date(); x.setDate(x.getDate() + d);
  return { d, label: d === 0 ? 'Azi' : d === 1 ? 'Mâine' : x.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric' }) };
});

const HINTS: Record<string, string> = {
  shopping: 'Ex: cumpărături de la Mega Image, lista în chat',
  assembly: 'Ex: montez o etajeră de 3 rafturi',
  cleaning: 'Ex: curățenie în bucătărie, 2 ore',
  pets: 'Ex: plimbare de 30 de minute cu Max, labrador',
  pharmacy: 'Ex: ridicat un sirop de tuse de la Catena',
  parcels: 'Ex: dus un retur eMAG la easybox-ul din colț',
  queue: 'Ex: stat la coadă la poștă pentru un aviz',
  homecare: 'Ex: udat florile marți și vineri cât sunt plecat',
};

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={[s.chip, on && { backgroundColor: theme.honey }]}>
      <Text style={s.chipText}>{label}</Text>
    </Pressable>
  );
}

export default function NewTask() {
  // "Cere ajutor" from a provider's profile: only they see the task for 2 hours.
  // ?category=… comes from the category grid on Home: skip straight to step 2.
  // ?description=…&address=… come from "Postează din nou" / "Repetă" on an old task.
  const { provider, category, description: d0, address: a0 } =
    useLocalSearchParams<{ provider?: string; category?: string; description?: string; address?: string }>();
  const [providerName, setProviderName] = useState('');
  const [cats, setCats] = useState<Category[]>([]);
  const [step, setStep] = useState(1);
  const [cat, setCat] = useState<Category | null>(null);
  const [description, setDescription] = useState(d0 ?? '');
  const [day, setDay] = useState(0);
  const [hour, setHour] = useState('');
  const [address, setAddress] = useState(a0 ?? '');
  const [labor, setLabor] = useState('');
  const [budget, setBudget] = useState('');
  const [withdrawal, setWithdrawal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<{ low: number; high: number } | null>(null);
  useEffect(() => {
    setHint(null);
    if (cat) supabase.rpc('price_hint', { p_category: cat.id }).then(({ data }) => setHint(data ?? null));
  }, [cat]);

  async function fillMyAddress() {
    setError(''); setLocating(true);
    const c = await currentCoords();
    const a = c && (await addressFromCoords(c));
    setLocating(false);
    if (!a) return setError('Nu am găsit adresa. Scrie-o de mână.');
    setAddress(a);
  }

  useEffect(() => {
    supabase.from('categories').select('*').eq('active', true).then(({ data }) => {
      setCats(data ?? []);
      const pre = data?.find((c) => c.id === category);
      if (pre) { setCat(pre); setStep(2); }
    });
  }, [category]);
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

  const total = !Number.isNaN(laborBani) && laborBani > 0 ? laborBani + feeFor(laborBani) : null;
  const title = step === 1 ? 'Cu ce te ajută roiul?' : step === 2 ? 'Ce task avem de rezolvat?' : 'Cât oferi pentru ajutor?';

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <DarkHeader top={8}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.step}>Pasul {step} din 3</Text>
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
          </View>
          <BeeMark size={64} />
        </View>
        <View style={s.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[1, 2, 3].map((n) => <View key={n} style={[s.bar, n <= step && { backgroundColor: theme.honey }]} />)}
        </View>
      </DarkHeader>
      <View style={{ padding: 20 }}>
      {provider && <Body muted>Ceri ajutor de la {providerName || 'un vecin anume'}. Timp de 2 ore doar acest vecin vede task-ul, apoi devine public.</Body>}
      {step === 1 && (
        <View style={s.wrap}>{cats.map((c) => <Chip key={c.id} label={c.name_ro} on={cat?.id === c.id} onPress={() => setCat(c)} />)}</View>
      )}
      {step === 2 && (
        <>
          {cat && <View style={s.wrap}><Chip label={cat.name_ro} on onPress={() => setStep(1)} /></View>}
          <Field label="Ce e de făcut" value={description} onChangeText={setDescription} multiline placeholder={HINTS[cat?.id ?? ''] ?? 'Ex: montez o etajeră de 3 rafturi'} />
          <Text style={s.label}>Ziua</Text>
          <View style={s.wrap}>{days().map((d) => <Chip key={d.d} label={d.label} on={day === d.d} onPress={() => setDay(d.d)} />)}</View>
          <Field label="Ora" value={hour} onChangeText={setHour} placeholder="14:30" keyboardType="numbers-and-punctuation" />
          <View style={s.wrap}>{['09:00', '12:00', '15:00', '18:00', '20:00'].map((h) => <Chip key={h} label={h} on={hour === h} onPress={() => setHour(h)} />)}</View>
          <Field label="Adresa (București, Sector 3)" value={address} onChangeText={setAddress} placeholder="Str. ..., nr., bloc, ap." />
          <Button title="Folosește locația mea" variant="ghost" busy={locating} onPress={fillMyAddress} />
        </>
      )}
      {step === 3 && (
        <>
          <Field label="Manoperă (lei)" value={labor} onChangeText={setLabor} keyboardType="decimal-pad" placeholder="minim 20" />
          {hint && <Body muted style={{ marginTop: -8, marginBottom: 12 }}>De obicei vecinii plătesc {lei(hint.low).replace(' lei', '')}–{lei(hint.high)} pentru asta.</Body>}
          {cat?.requires_receipt && (
            <Field label="Buget maxim produse (lei, max. 300)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="0" />
          )}
          {total != null && !Number.isNaN(budgetBani) && (
            <View style={s.pay}>
              <Text style={s.payLabel}>Ce plătești pentru ajutor</Text>
              <Text style={s.payBig}>{lei(total)}</Text>
              <Text style={s.payNote}>
                {cat?.requires_receipt ? '+ costul cumpărăturilor, la bon. ' : ''}Fără taxe ascunse.
              </Text>
              <View style={s.payRows}>
                <Row k="Manoperă" v={lei(laborBani)} />
                <Row k="Comision Beezly 8%" v={lei(feeFor(laborBani))} />
                {budgetBani > 0 && <Row k="Buget cumpărături (blocat)" v={lei(budgetBani)} />}
                <Row k="Se blochează pe card la acceptare" v={lei(holdAmount({ laborBani, budgetBani }))} bold />
              </View>
              <Text style={[s.payNote, { marginTop: 8 }]}>
                Banii doar se blochează. Prestatorul îi primește după ce confirmi că e gata treaba.
                {budgetBani > 0 ? ' Din buget plătești doar suma de pe bon.' : ''}
              </Text>
            </View>
          )}
          <Card style={{ opacity: 0.6 }}><Body>Protecție task ~2 lei · în curând</Body></Card>
          <Check label={WITHDRAWAL_TEXT} checked={withdrawal} onToggle={() => setWithdrawal(!withdrawal)} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {step < 3 ? <Button title="Continuă →" variant="ink" onPress={next} />
        : <Button title="Postează task-ul" variant="honey" busy={busy} disabled={!withdrawal} onPress={post} />}
      {step > 1 && <Button title="Înapoi" variant="ghost" onPress={() => { setError(''); setStep(step - 1); }} />}
      </View>
    </ScrollView>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const f = { fontFamily: bold ? theme.font.black : theme.font.medium, color: theme.ink, fontSize: 15 };
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 }}><Text style={f}>{k}</Text><Text style={f}>{v}</Text></View>;
}

const s = StyleSheet.create({
  step: { fontFamily: theme.font.bold, fontSize: 14, color: theme.honey, marginBottom: 10 },
  title: { fontFamily: theme.font.black, fontSize: 30, lineHeight: 34, letterSpacing: -0.5, color: theme.cream },
  bars: { flexDirection: 'row', gap: 6, marginTop: 20 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.inkSoft },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { borderRadius: 20, backgroundColor: theme.white, paddingHorizontal: 16, paddingVertical: 11 },
  pay: { backgroundColor: theme.honey, borderRadius: 28, padding: 20, marginBottom: 12 },
  payLabel: { fontFamily: theme.font.bold, fontSize: 13, color: theme.ink },
  payBig: { fontFamily: theme.font.black, fontSize: 48, lineHeight: 54, letterSpacing: -1, color: theme.ink },
  payNote: { fontFamily: theme.font.medium, fontSize: 13, color: theme.ink },
  payRows: { borderTopWidth: 1, borderTopColor: 'rgba(34,28,20,0.2)', marginTop: 12, paddingTop: 8 },
  chipText: { fontFamily: theme.font.bold, color: theme.ink },
  label: { fontFamily: theme.font.bold, fontSize: 13, color: theme.ink, marginBottom: 6 },
});
