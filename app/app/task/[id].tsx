import { handleNextAction } from '@stripe/stripe-react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, ScrollView, Share, Text, View } from 'react-native';
import { ReviewForm } from '@/components/ReviewForm';
import { STATUS_RO, type TaskRow, when } from '@/components/TaskCard';
import { Body, Button, Card, ErrorText, Field, H1 } from '@/components/ui';
import { validateReceipt } from '@/lib/money';
import { ensureStripe } from '@/lib/stripe';
import { callFn, supabase } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

const toBani = (s: string) => (/^\d+([.,]\d{1,2})?$/.test(s.trim()) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : NaN);

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<(TaskRow & { requires_receipt?: boolean }) | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ uri: string; amount: string } | null>(null);
  const [dispute, setDispute] = useState<string | null>(null);
  const [other, setOther] = useState<{ id: string; name: string } | null>(null);
  const [reviewed, setReviewed] = useState(true);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    const { data } = await supabase.from('tasks').select('*, categories(name_ro, requires_receipt)').eq('id', id).maybeSingle();
    setT(data ? { ...data, requires_receipt: data.categories?.requires_receipt } : null);
    const uid = u.user?.id;
    if (data?.provider_id && uid && (uid === data.client_id || uid === data.provider_id)) {
      const otherId = uid === data.client_id ? data.provider_id : data.client_id;
      const [{ data: name }, { count }] = await Promise.all([
        supabase.rpc('public_name', { p_id: otherId }),
        supabase.from('reviews').select('task_id', { count: 'exact', head: true }).eq('task_id', id).eq('author_id', uid),
      ]);
      setOther({ id: otherId, name: name ?? '' });
      setReviewed((count ?? 0) > 0);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  /** Runs an action, shows its Romanian error, reloads the task. */
  async function act(fn: () => Promise<unknown>, ok?: string) {
    setError(''); setInfo(''); setBusy(true);
    try { await fn(); if (ok) setInfo(ok); } catch (e) { setError((e as Error).message); } finally { setBusy(false); load(); }
  }

  const accept = () => act(async () => {
    const r = await callFn<{ status: string }>('accept-task', { taskId: id });
    if (r.status === 'needs_client_auth') setInfo('Banca clientului cere confirmare. Îți spunem când confirmă.');
  }, 'Task-ul e al tău. Banii clientului sunt blocați.');

  const confirmPayment = () => act(async () => {
    await ensureStripe();
    const r = await callFn<{ status: string; clientSecret?: string }>('confirm-hold', { taskId: id });
    if (r.status === 'accepted') return;
    const { error } = await handleNextAction(r.clientSecret!, 'beezly://stripe-redirect');
    if (error) throw new Error('Confirmarea a eșuat: ' + error.message);
    await callFn('confirm-hold', { taskId: id });
  }, 'Plata e confirmată.');

  async function pickReceipt() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    const res = perm.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ['images'] });
    if (!res.canceled) setReceipt({ uri: res.assets[0].uri, amount: receipt?.amount ?? '' });
  }

  const markDone = () => act(async () => {
    let body: Record<string, unknown> = { taskId: id };
    if (t!.requires_receipt) {
      if (!receipt?.uri) throw new Error('Fă o poză bonului.');
      const receiptBani = toBani(receipt.amount);
      const err = Number.isNaN(receiptBani) ? 'Scrie suma de pe bon, de exemplu 187,50.' : validateReceipt(receiptBani, t!.budget_bani);
      if (err) throw new Error(err);
      const path = `${id}/${Date.now()}.jpg`;
      const bytes = await (await fetch(receipt.uri)).arrayBuffer();
      const up = await supabase.storage.from('receipts').upload(path, bytes, { contentType: 'image/jpeg' });
      if (up.error) throw new Error('Nu am putut încărca poza bonului.');
      body = { ...body, receiptBani, receiptPath: path };
    }
    await callFn('mark-done', body);
  }, 'Gata! Clientul a fost anunțat.');

  const confirmDelivery = () => act(() => callFn('confirm-delivery', { taskId: id }), 'Mulțumim! Prestatorul își primește banii.');
  const openDispute = () => act(async () => {
    if (!dispute || dispute.trim().length < 10) throw new Error('Descrie problema în câteva cuvinte.');
    await callFn('open-dispute', { taskId: id, text: dispute.trim() });
    setDispute(null);
  }, 'Am oprit plata. Te contactăm în curând.');

  if (!t) return <View style={{ flex: 1, backgroundColor: theme.cream }} />;
  const isClient = t.client_id === me;
  const isProvider = t.provider_id === me;
  const capturedBani = t.labor_bani + t.fee_bani + (t.receipt_bani ?? 0);
  const canReview = (isClient || isProvider) && !reviewed && ['done', 'paid_out'].includes(t.status)
    && !!t.done_at && Date.now() - new Date(t.done_at).getTime() < 14 * 24 * 3600 * 1000;
  const shareTask = () => Share.share({ message:
    `Sunt la un task Beezly: ${t.description}\n📍 ${t.address}, Sector 3\n🕑 ${when(t.scheduled_at)}\n` +
    `${isClient ? 'Prestator' : 'Client'}: ${other?.name ?? ''}` });

  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: t.categories?.name_ro ?? 'Task' }} />
      <Text style={{ fontFamily: theme.font.bold, color: theme.muted }}>{STATUS_RO[t.status]}</Text>
      <H1>{t.description}</H1>
      <Card>
        <Body>🕑 {when(t.scheduled_at)}</Body>
        <Body>📍 {t.address}, Sector 3</Body>
        <Body>💛 Manoperă {lei(t.labor_bani)}{t.budget_bani ? ` · buget produse ${lei(t.budget_bani)}` : ''}</Body>
        {isClient && <Body muted>Comision Beezly {lei(t.fee_bani)}</Body>}
        {t.receipt_bani != null && <Body>🧾 Bon: {lei(t.receipt_bani)}</Body>}
        {isClient && ['done', 'paid_out', 'disputed'].includes(t.status) && <Body muted>Încasat de pe card: {lei(capturedBani)}</Body>}
      </Card>

      {other && (
        <Card>
          <Body muted>{isClient ? 'Prestator' : 'Client'}</Body>
          <Text accessibilityRole="link" onPress={() => router.push(`/user/${other.id}`)}
            style={{ fontFamily: theme.font.black, fontSize: 18, color: theme.ink }}>{other.name} ›</Text>
          {t.status !== 'cancelled' && t.status !== 'expired' && (
            <Button title="💬 Mesaje" variant="ghost" onPress={() => router.push(`/chat/${t.id}`)} />
          )}
        </Card>
      )}
      {other && t.status === 'accepted' && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Button title="Distribuie task-ul" variant="ghost" onPress={shareTask} /></View>
          <View style={{ flex: 1 }}><Button title="🆘 SOS 112" variant="ink" onPress={() => Linking.openURL('tel:112')} /></View>
        </View>
      )}
      {canReview && me && other && <ReviewForm taskId={t.id} me={me} otherName={other.name} onDone={() => setReviewed(true)} />}

      {!isClient && !isProvider && t.status === 'open' && <Button title="Accept" variant="ink" busy={busy} onPress={accept} />}

      {isClient && t.status === 'needs_client_auth' && (
        <>
          <Body>Banca ta cere să confirmi blocarea banilor. Ai 2 ore, altfel task-ul revine public.</Body>
          <Button title="Confirmă plata" busy={busy} onPress={confirmPayment} />
        </>
      )}
      {isProvider && t.status === 'needs_client_auth' && <Body muted>Așteptăm clientul să confirme plata la bancă.</Body>}

      {isProvider && t.status === 'accepted' && (
        <>
          {t.requires_receipt && (
            <Card>
              <Body>Plătește produsele din buzunar, fă poză bonului și scrie suma exactă. Primești banii de pe bon imediat ce clientul confirmă.</Body>
              <Button title={receipt?.uri ? '✓ Poză făcută (refă)' : 'Fă poză bonului'} variant="ghost" onPress={pickReceipt} />
              <Field label="Suma de pe bon (lei)" value={receipt?.amount ?? ''} keyboardType="decimal-pad"
                onChangeText={(v) => setReceipt({ uri: receipt?.uri ?? '', amount: v })} placeholder={`max. ${lei(t.budget_bani)}`} />
            </Card>
          )}
          <Button title="Gata" variant="ink" busy={busy} onPress={markDone} />
        </>
      )}

      {isClient && t.status === 'done' && (
        <>
          <Body>Prestatorul a marcat task-ul gata. Dacă e totul în regulă, confirmă. Altfel ai 48h să deschizi o reclamație.</Body>
          <Button title="Am primit" variant="ink" busy={busy} onPress={confirmDelivery} />
          {dispute === null ? <Button title="Reclamație" variant="ghost" onPress={() => setDispute('')} /> : (
            <>
              <Field label="Ce nu a fost în regulă?" value={dispute} onChangeText={setDispute} multiline />
              <Button title="Trimite reclamația" variant="ghost" busy={busy} onPress={openDispute} />
            </>
          )}
        </>
      )}
      {isProvider && t.status === 'done' && <Body muted>Primești manopera după confirmarea clientului sau în 48h.</Body>}
      {t.status === 'paid_out' && <Body>✓ Plătit. Mulțumim că faci parte din roi!</Body>}
      {t.status === 'disputed' && <Body>Reclamație deschisă. Plata e oprită până o rezolvăm.</Body>}

      <ErrorText>{error}</ErrorText>
      {info ? <Body style={{ marginTop: 8 }}>{info}</Body> : null}
    </ScrollView>
  );
}
