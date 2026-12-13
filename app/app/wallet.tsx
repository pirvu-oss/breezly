import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Body, Button, ErrorText } from '@/components/ui';
import { callFn } from '@/lib/supabase';
import { lei, theme } from '@/lib/theme';

type Wallet = {
  available: number; pending: number; payoutsEnabled: boolean;
  payouts: { id: string; amount: number; status: string; arrivalDate: number }[];
  earnings: { id: string; amount: number; created: number; taskId: string | null; part: string | null }[];
};

const PAYOUT_RO: Record<string, string> = { paid: 'Ajunși în cont', pending: 'În drum', in_transit: 'În drum', failed: 'Eșuată', canceled: 'Anulată' };
const day = (unix: number) => new Date(unix * 1000).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });

/** The provider's money: what can be withdrawn now, what is still on its way, and the history. */
export default function WalletScreen() {
  const [w, setW] = useState<Wallet | null>(null);
  const [tab, setTab] = useState<'earnings' | 'payouts'>('earnings');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { setW(await callFn<Wallet>('wallet', { action: 'get' })); setError(''); } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function withdraw() {
    setBusy(true); setError(''); setInfo('');
    try {
      const r = await callFn<{ amount: number; arrivalDate: number }>('wallet', { action: 'payout' });
      setInfo(`Am trimis ${lei(r.amount)} spre IBAN-ul tău. Ajung până pe ${day(r.arrivalDate)}.`);
      setConfirming(false);
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const available = w?.available ?? 0;
  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={s.hero}>
        <Text style={s.kicker}>DISPONIBIL ACUM</Text>
        <Text style={s.big} accessibilityLabel={`Disponibil ${lei(available)}`}>{w ? lei(available) : '…'}</Text>
        <Text style={s.pending}>În așteptare: <Text style={{ color: theme.honey }}>{w ? lei(w.pending) : '…'}</Text></Text>
        {w && !w.payoutsEnabled ? (
          <>
            <Text style={s.note}>Ca să poți retrage, termină verificarea la Stripe (buletin și IBAN).</Text>
            <Button title="Termină verificarea" onPress={() => router.push('/provider/onboard')} />
          </>
        ) : confirming ? (
          <>
            <Text style={s.note}>Trimiți {lei(available)} pe IBAN-ul tău? Banii ajung în 1–2 zile lucrătoare.</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Nu acum" variant="ghost" onPress={() => setConfirming(false)} /></View>
              <View style={{ flex: 1 }}><Button title="Da, retrage" busy={busy} onPress={withdraw} /></View>
            </View>
          </>
        ) : (
          <Button title="Retrage pe IBAN" disabled={!w || available <= 0} onPress={() => { setInfo(''); setConfirming(true); }} />
        )}
      </View>
      <ErrorText>{error}</ErrorText>
      {info ? <View style={s.ok}><Text style={s.okText}>{info}</Text></View> : null}

      <View style={s.explain}>
        <Text style={s.explainTitle}>Cum vin banii</Text>
        <Body muted style={{ fontSize: 14 }}>
          Banii din task-uri stau protejați la Stripe, în contul tău, nu la Beezly. Bonul îl primești când clientul confirmă,
          manopera după confirmare sau în 48h. Apoi trec din „În așteptare” în „Disponibil” și îi retragi când vrei.
        </Body>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 12 }}>
        {([['earnings', 'Câștiguri'], ['payouts', 'Retrageri']] as const).map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
            style={[s.tab, tab === k && { backgroundColor: theme.ink }]}>
            <Text style={[s.tabText, tab === k && { color: theme.honey }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'earnings' && (w?.earnings.length ? w.earnings.map((e) => (
        <Pressable key={e.id} accessibilityRole={e.taskId ? 'button' : undefined} disabled={!e.taskId}
          onPress={() => e.taskId && router.push(`/task/${e.taskId}`)} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>{e.part === 'receipt' ? 'Bon rambursat' : 'Manoperă'}</Text>
            <Text style={s.rowMeta}>{day(e.created)}</Text>
          </View>
          <Text style={s.plus}>+{lei(e.amount)}</Text>
        </Pressable>
      )) : <Body muted>Încă nu ai câștiguri. Primul task plătit apare aici.</Body>)}
      {tab === 'payouts' && (w?.payouts.length ? w.payouts.map((p) => (
        <View key={p.id} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>Retragere pe IBAN</Text>
            <Text style={s.rowMeta}>{PAYOUT_RO[p.status] ?? p.status} · {day(p.arrivalDate)}</Text>
          </View>
          <Text style={s.minus}>−{lei(p.amount)}</Text>
        </View>
      )) : <Body muted>Nicio retragere încă.</Body>)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: theme.ink, borderRadius: 32, padding: 22 },
  kicker: { fontFamily: theme.font.black, fontSize: 12, letterSpacing: 1, color: theme.honey },
  big: { fontFamily: theme.font.black, fontSize: 44, letterSpacing: -1.5, color: theme.cream, marginTop: 4 },
  pending: { fontFamily: theme.font.bold, fontSize: 14, color: theme.mutedOnInk, marginTop: 2, marginBottom: 8 },
  note: { fontFamily: theme.font.medium, fontSize: 14, lineHeight: 20, color: theme.cream, marginTop: 6 },
  ok: { backgroundColor: '#DDF5E3', borderRadius: 18, padding: 14, marginTop: 12 },
  okText: { fontFamily: theme.font.bold, fontSize: 14, color: theme.ink },
  explain: { backgroundColor: theme.white, borderRadius: 24, padding: 16, marginTop: 16 },
  explainTitle: { fontFamily: theme.font.black, fontSize: 15, color: theme.ink, marginBottom: 4 },
  tab: { borderRadius: 20, borderWidth: 1.5, borderColor: theme.ink, paddingHorizontal: 16, paddingVertical: 9 },
  tabText: { fontFamily: theme.font.bold, color: theme.ink },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.white, borderRadius: 20, padding: 14, marginBottom: 8 },
  rowTitle: { fontFamily: theme.font.black, fontSize: 15, color: theme.ink },
  rowMeta: { fontFamily: theme.font.medium, fontSize: 12, color: theme.muted, marginTop: 2 },
  plus: { fontFamily: theme.font.black, fontSize: 15, color: '#2E9E4F' },
  minus: { fontFamily: theme.font.black, fontSize: 15, color: theme.ink },
});
