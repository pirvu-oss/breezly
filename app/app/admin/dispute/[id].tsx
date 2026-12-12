import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { PrivatePhoto } from '@/components/PrivatePhoto';
import { type TaskRow, when } from '@/components/TaskCard';
import { Body, Button, Card, Check, ErrorText, Field, H1 } from '@/components/ui';
import { disputeSplit } from '@/lib/money';
import { callFn, supabase } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

type DisputeTask = TaskRow & {
  dispute_text: string | null; dispute_photos: string[]; receipt_path: string | null; receipt_released_at: string | null;
};
type Outcome = 'pay' | 'partial' | 'refund';

const toBani = (s: string) => (/^\d+([.,]\d{1,2})?$/.test(s.trim()) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : NaN);

export default function ResolveDispute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<DisputeTask | null>(null);
  const [names, setNames] = useState({ client: '', provider: '' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [refund, setRefund] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('tasks').select('*, categories(name_ro)').eq('id', id).maybeSingle().then(async ({ data }) => {
      setT(data);
      if (!data) return;
      const [c, p] = await Promise.all([data.client_id, data.provider_id].map((u) => supabase.rpc('public_name', { p_id: u })));
      setNames({ client: c.data ?? '', provider: p.data ?? '' });
    });
  }, [id]);

  if (!t) return <ScrollView style={{ backgroundColor: theme.cream }} />;
  const refundBani = outcome === 'pay' ? 0 : outcome === 'refund' ? t.labor_bani : toBani(refund);
  const split = outcome && !Number.isNaN(refundBani) ? disputeSplit({
    laborBani: t.labor_bani, feeBani: t.fee_bani, receiptBani: t.receipt_bani ?? 0, receiptPaid: !!t.receipt_released_at,
  }, refundBani) : null;

  async function apply() {
    if (!outcome) return setError('Alege decizia.');
    if (outcome === 'partial' && (Number.isNaN(refundBani) || refundBani < 1 || refundBani >= t!.labor_bani)) {
      return setError(`Suma returnată trebuie să fie între 0,01 lei și ${lei(t!.labor_bani - 1)}.`);
    }
    if (note.trim().length < 10) return setError('Scrie motivarea (minim 10 caractere). O primesc amândoi.');
    setError(''); setBusy(true);
    try {
      await callFn('resolve-dispute', { taskId: id, outcome, note: note.trim(), ...(outcome === 'partial' ? { refundBani } : {}) });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: 'Reclamație' }} />
      <H1>{t.description}</H1>
      <Card>
        <Body>Client: {names.client} · Prestator: {names.provider}</Body>
        <Body muted>{t.categories?.name_ro} · {when(t.scheduled_at)}{t.done_at ? ` · gata ${when(t.done_at)}` : ''}</Body>
        <Body>Manoperă {lei(t.labor_bani)} · comision {lei(t.fee_bani)}</Body>
        {t.receipt_bani != null && (
          <Body>Bon {lei(t.receipt_bani)} · {t.receipt_released_at ? 'deja rambursat prestatorului' : 'încă la Beezly'}</Body>
        )}
        {t.receipt_path && <PrivatePhoto bucket="receipts" path={t.receipt_path} label="Poza bonului" />}
      </Card>
      <Card>
        <Body muted>Ce spune clientul</Body>
        <Body>{t.dispute_text}</Body>
        {t.dispute_photos.map((p) => <PrivatePhoto key={p} bucket="disputes" path={p} label="Poză la reclamație" />)}
      </Card>
      <Button title="Vezi conversația" variant="ghost" onPress={() => router.push(`/chat/${t.id}`)} />

      {t.status !== 'disputed' ? <Body>Reclamația e rezolvată.</Body> : (
        <>
          <Check label="Plată integrală către prestator" checked={outcome === 'pay'} onToggle={() => setOutcome('pay')} />
          <Check label="Rambursare parțială" checked={outcome === 'partial'} onToggle={() => setOutcome('partial')} />
          {outcome === 'partial' && (
            <Field label="Cât returnezi clientului din manoperă (lei)" value={refund} onChangeText={setRefund} keyboardType="decimal-pad" />
          )}
          <Check label="Rambursare totală către client" checked={outcome === 'refund'} onToggle={() => setOutcome('refund')} />
          {split && (
            <Card>
              <Body>Clientul primește înapoi: {lei(split.refund)}</Body>
              <Body>Prestatorul primește: {lei(split.toProvider)}</Body>
            </Card>
          )}
          <Field label="Motivarea (o primesc clientul și prestatorul)" value={note} onChangeText={setNote} multiline maxLength={1000} />
          <ErrorText>{error}</ErrorText>
          <Button title="Aplică decizia" variant="ink" busy={busy} onPress={apply} />
        </>
      )}
    </ScrollView>
  );
}
