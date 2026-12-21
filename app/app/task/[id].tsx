import { handleNextAction } from '@stripe/stripe-react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { PrivatePhoto } from '@/components/PrivatePhoto';
import { ReportButton } from '@/components/ReportButton';
import { ReviewForm } from '@/components/ReviewForm';
import { StatusSteps, type TaskRow, when } from '@/components/TaskCard';
import { Avatar, Body, Button, Card, ErrorText, Field, H1 } from '@/components/ui';
import { WalkCard } from '@/components/WalkCard';
import { addressLink, type Coords, currentCoords, mapsLink } from '@/lib/location';
import { validateReceipt } from '@/lib/money';
import { ensureStripe } from '@/lib/stripe';
import { callFn, supabase } from '@/lib/supabase';
import { endWalk } from '@/lib/walk';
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
  const [other, setOther] = useState<{ id: string; name: string; avatar: string | null } | null>(null);
  const [myPhoto, setMyPhoto] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(true);
  const [disputePhotos, setDisputePhotos] = useState<string[]>([]);
  const [sos, setSos] = useState<Coords | 'none' | null>(null);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    const { data } = await supabase.from('tasks').select('*, categories(name_ro, requires_receipt)').eq('id', id).maybeSingle();
    setT(data ? { ...data, requires_receipt: data.categories?.requires_receipt } : null);
    const uid = u.user?.id;
    if (uid) supabase.from('profiles').select('avatar_status').eq('id', uid).maybeSingle()
      .then(({ data: me }) => setMyPhoto(me?.avatar_status ?? null));
    if (data?.provider_id && uid && (uid === data.client_id || uid === data.provider_id)) {
      const otherId = uid === data.client_id ? data.provider_id : data.client_id;
      const [{ data: name }, { count }, { data: avatar }] = await Promise.all([
        supabase.rpc('public_name', { p_id: otherId }),
        supabase.from('reviews').select('task_id', { count: 'exact', head: true }).eq('task_id', id).eq('author_id', uid),
        supabase.rpc('public_avatar', { p_id: otherId }),
      ]);
      setOther({ id: otherId, name: name ?? '', avatar: typeof avatar === 'string' ? avatar : null });
      setReviewed((count ?? 0) > 0);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  // Status changes from the other side (accepted, gata, ...) show up without leaving the screen.
  useEffect(() => {
    const ch = supabase.channel(`task:${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tasks', filter: `id=eq.${id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load]);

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

  /** Camera, or the gallery when the camera is refused (not for check-in: that photo must be taken there). */
  async function takePhoto(cameraOnly = false): Promise<string | null> {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted && cameraOnly) { setError('Dă voie la cameră ca să faci poza de la sosire.'); return null; }
    const res = perm.granted
      ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ['images'] });
    return res.canceled ? null : res.assets[0].uri;
  }

  async function upload(bucket: string, uri: string): Promise<string> {
    const path = `${id}/${Date.now()}.jpg`;
    const bytes = await (await fetch(uri)).arrayBuffer();
    const up = await supabase.storage.from(bucket).upload(path, bytes, { contentType: 'image/jpeg' });
    if (up.error) throw new Error('Nu am putut încărca poza.');
    return path;
  }

  async function pickReceipt() {
    const uri = await takePhoto();
    if (uri) setReceipt({ uri, amount: receipt?.amount ?? '' });
  }

  async function checkIn() {
    const uri = await takePhoto(true);
    if (!uri) return;
    act(async () => {
      const { error } = await supabase.rpc('check_in', { p_task: id, p_path: await upload('checkins', uri) });
      if (error) throw new Error(error.message);
    }, 'Check-in făcut. Clientul știe că ai ajuns.');
  }

  /** 112 first; the GPS fix shows on screen as a backup (phones also send it to 112 by themselves). */
  async function callSos() {
    Linking.openURL('tel:112');
    setSos((await currentCoords()) ?? 'none');
  }

  const markDone = () => act(async () => {
    // Dog walks: the owner must be able to see the route, so the walk is started before and ended with "Gata".
    if (t!.category_id === 'pets' && !t!.walk_started_at) throw new Error('Pornește întâi plimbarea live, ca stăpânul să vadă traseul.');
    if (t!.walk_started_at && !t!.walk_ended_at) await endWalk(id);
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

  const cancel = () => Alert.alert('Anulezi task-ul?', 'Nimeni nu l-a acceptat încă, deci nu se blochează niciun ban.', [
    { text: 'Nu', style: 'cancel' },
    { text: 'Anulează task-ul', style: 'destructive', onPress: () => act(async () => {
      const { error } = await supabase.rpc('cancel_task', { p_task: id });
      if (error) throw new Error(error.message);
    }, 'Am anulat task-ul.') },
  ]);

  // After acceptance: the provider backs out (task goes public again) or the client cancels ≥12h before.
  const cancelAccepted = () => Alert.alert(isProvider ? 'Renunți la task?' : 'Anulezi task-ul?',
    isProvider ? 'Task-ul redevine public și banii clientului se deblochează.' : 'Banii blocați pe card se deblochează.', [
      { text: 'Nu', style: 'cancel' },
      { text: isProvider ? 'Renunț' : 'Anulează', style: 'destructive',
        onPress: () => act(() => callFn('cancel-accepted', { taskId: id }), isProvider ? 'Ai renunțat la task.' : 'Am anulat task-ul.') },
    ]);

  const confirmDelivery = () => act(() => callFn('confirm-delivery', { taskId: id }), 'Mulțumim! Prestatorul își primește banii.');
  const openDispute = () => act(async () => {
    if (!dispute || dispute.trim().length < 10) throw new Error('Descrie problema în câteva cuvinte.');
    const photoPaths = [];
    for (const uri of disputePhotos) photoPaths.push(await upload('disputes', uri));
    await callFn('open-dispute', { taskId: id, text: dispute.trim(), photoPaths });
    setDispute(null); setDisputePhotos([]);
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
      <StatusSteps status={t.status} />
      <H1>{t.description}</H1>
      <Card>
        <Body>🕑 {when(t.scheduled_at)}</Body>
        <Pressable accessibilityRole="link" accessibilityLabel={`Deschide în hartă: ${t.address}`} onPress={() => Linking.openURL(addressLink(t.address))}>
          <Body>📍 {t.address}, Sector 3 <Text style={{ color: theme.muted, textDecorationLine: 'underline' }}>hartă</Text></Body>
        </Pressable>
        <Body>💛 Manoperă {lei(t.labor_bani)}{t.budget_bani ? ` · buget produse ${lei(t.budget_bani)}` : ''}</Body>
        {isClient && <Body muted>Comision Beezly {lei(t.fee_bani)}</Body>}
        {t.receipt_bani != null && <Body>🧾 Bon: {lei(t.receipt_bani)}</Body>}
        {isClient && ['done', 'paid_out', 'disputed'].includes(t.status) && <Body muted>Încasat de pe card: {lei(capturedBani)}</Body>}
      </Card>

      {other && (
        <Card>
          <Pressable accessibilityRole="link" onPress={() => router.push(`/user/${other.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={other.name} path={other.avatar} size={48} />
            <View style={{ flex: 1 }}>
              <Body muted style={{ fontSize: 13 }}>{isClient ? 'Prestator' : 'Client'}</Body>
              <Text style={{ fontFamily: theme.font.black, fontSize: 18, color: theme.ink }}>{other.name} ›</Text>
            </View>
          </Pressable>
          {t.status !== 'cancelled' && t.status !== 'expired' && (
            <Button title="💬 Mesaje" variant="ghost" onPress={() => router.push(`/chat/${t.id}`)} />
          )}
        </Card>
      )}
      {(isClient || isProvider) && <WalkCard t={t} isClient={isClient} isProvider={isProvider} onChange={load} />}
      {other && t.status === 'accepted' && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Button title="Distribuie task-ul" variant="ghost" onPress={shareTask} /></View>
          <View style={{ flex: 1 }}><Button title="🆘 SOS 112" variant="ink" onPress={callSos} /></View>
        </View>
      )}
      {sos && (
        <Card>
          <Body>Spune la 112: {t.address}, Sector 3, București</Body>
          <Body muted>{sos === 'none' ? 'Nu am putut afla locația GPS.' : `GPS: ${sos.lat.toFixed(5)}, ${sos.lng.toFixed(5)}`}</Body>
          {sos !== 'none' && (
            <Button title="Trimite locația unui apropiat" variant="ghost" onPress={() => Share.share({
              message: `Am nevoie de ajutor. Sunt la un task Beezly: ${t.address}, Sector 3. Locația mea: ${mapsLink(sos)}` })} />
          )}
        </Card>
      )}
      {t.checked_in_at && (
        <Card>
          <Body>📸 {isProvider ? 'Ai făcut' : 'Prestatorul a făcut'} check-in la {new Date(t.checked_in_at).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}</Body>
          {isClient && t.checkin_path && <PrivatePhoto bucket="checkins" path={t.checkin_path} label="Poza de la sosire" />}
        </Card>
      )}
      {t.status === 'open' && t.requested_provider_id && (isClient
        ? <Body muted>Ai cerut ajutorul unui vecin anume. Dacă nu acceptă în 2 ore, task-ul devine public.</Body>
        : t.requested_provider_id === me && <Body>Clientul ți-a cerut ție ajutorul. Ai 2 ore să accepți.</Body>)}
      {canReview && me && other && <ReviewForm taskId={t.id} me={me} otherName={other.name} onDone={() => setReviewed(true)} />}

      {!isClient && !isProvider && t.status === 'open' && (myPhoto === 'approved'
        ? <Button title="Accept" variant="ink" busy={busy} onPress={accept} />
        : (
          <Card style={{ backgroundColor: theme.honeyPale }}>
            <Body>{myPhoto === 'pending' ? 'Poza ta de profil e în verificare. După aprobare poți accepta task-uri.'
              : 'Adaugă o poză de profil ca să poți accepta task-uri. Vecinii vor să știe cine vine.'}</Body>
            {myPhoto !== 'pending' && <Button title="Adaugă poza" variant="ink" onPress={() => router.push('/profile')} />}
          </Card>
        ))}

      {isClient && t.status === 'open' && <Button title="Anulează task-ul" variant="ghost" busy={busy} onPress={cancel} />}
      {t.status === 'cancelled' && <Body muted>Task anulat.</Body>}
      {t.status === 'expired' && <Body muted>Task expirat: niciun vecin nu a fost liber la ora aleasă.</Body>}
      {isClient && ['cancelled', 'expired', 'paid_out'].includes(t.status) && (
        <Button title={t.status === 'paid_out' && other ? `Repetă cu ${other.name}` : 'Postează din nou'} variant="ink"
          onPress={() => router.push({ pathname: '/task/new', params: {
            category: t.category_id, description: t.description, address: t.address,
            ...(t.status === 'paid_out' && t.provider_id ? { provider: t.provider_id } : {}) } })} />
      )}

      {(isClient || isProvider) && ['accepted', 'needs_client_auth'].includes(t.status) && !t.checked_in_at && (
        // Same 12h rule as cancel-accepted, so the client isn't offered a button that can only fail.
        isProvider || new Date(t.scheduled_at).getTime() - Date.now() >= 12 * 3600_000
          ? <Button title={isProvider ? 'Renunț la task' : 'Anulează task-ul'} variant="ghost" busy={busy} onPress={cancelAccepted} />
          : <Body muted>Mai sunt sub 12 ore: dacă nu mai ai nevoie, vorbește cu prestatorul în chat.</Body>
      )}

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
          {!t.checked_in_at && <Button title="Am ajuns · check-in cu poză" variant="ghost" busy={busy} onPress={checkIn} />}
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
              {disputePhotos.length < 3 && (
                <Button title={`Adaugă o poză (${disputePhotos.length}/3)`} variant="ghost"
                  onPress={async () => { const uri = await takePhoto(); if (uri) setDisputePhotos([...disputePhotos, uri]); }} />
              )}
              <Button title="Trimite reclamația" variant="ghost" busy={busy} onPress={openDispute} />
            </>
          )}
        </>
      )}
      {isProvider && t.status === 'done' && <Body muted>Primești manopera după confirmarea clientului sau în 48h.</Body>}
      {t.status === 'paid_out' && <Body>✓ Plătit. Mulțumim că faci parte din roi!</Body>}
      {t.status === 'disputed' && <Body>Reclamație deschisă. Plata e oprită până o rezolvăm.</Body>}
      {t.status === 'refunded' && <Body>Banii au fost returnați pe cardul clientului.</Body>}
      {t.dispute_note && ['paid_out', 'refunded'].includes(t.status) && (
        <Card><Body muted>Decizia Beezly la reclamație</Body><Body>{t.dispute_note}</Body></Card>
      )}
      {!isClient && <ReportButton targetType="task" targetId={t.id} />}

      <ErrorText>{error}</ErrorText>
      {info ? <Body style={{ marginTop: 8 }}>{info}</Body> : null}
    </ScrollView>
  );
}
