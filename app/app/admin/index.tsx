import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { TaskCard, type TaskRow } from '@/components/TaskCard';
import { Body, Button, Card, ErrorText, Field } from '@/components/ui';
import { dac7Csv, type Dac7Row } from '@/lib/admin';
import { avatarUrl } from '@/lib/avatar';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

// The database lets only an admin read these queues and run these actions; this screen is just the view.
type Tab = 'disputes' | 'reports' | 'providers' | 'photos' | 'dac7' | 'categories';
const TABS: [Tab, string][] = [['disputes', 'Reclamații'], ['reports', 'Raportări'], ['providers', 'Prestatori'], ['photos', 'Poze'], ['dac7', 'DAC7'], ['categories', 'Categorii']];
type PendingPhoto = { id: string; full_name: string | null; avatar_path: string };

type Report = { id: number; target_type: string; target_id: string; reason: string; details: string | null; created_at: string };
type Provider = {
  id: string; full_name: string | null; phone: string | null; id_verified: boolean; payouts_enabled: boolean;
  record_checked_at: string | null; banned_at: string | null; provider_tax_info: { legal_name: string } | null;
};

const REASON_RO: Record<string, string> = {
  frauda: 'Fraudă / plată în afara aplicației', abuz: 'Comportament abuziv', ilegal: 'Conținut ilegal', spam: 'Spam', altceva: 'Altceva',
};
const TARGET_RO: Record<string, string> = { task: 'Task', user: 'Utilizator', review: 'Recenzie', message: 'Mesaj din chat' };

export default function Admin() {
  const [tab, setTab] = useState<Tab>('disputes');
  const [disputes, setDisputes] = useState<TaskRow[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);

  const load = useCallback(() => {
    supabase.from('tasks').select('*, categories(name_ro)').eq('status', 'disputed').order('done_at')
      .then(({ data }) => setDisputes(data ?? []));
    supabase.from('reports').select('*').eq('status', 'open').order('created_at').then(({ data }) => setReports(data ?? []));
    supabase.from('profiles').select('id,full_name,phone,id_verified,payouts_enabled,record_checked_at,banned_at,provider_tax_info(legal_name)')
      .eq('is_provider', true).order('created_at').then(({ data }) => setProviders((data ?? []) as unknown as Provider[]));
    supabase.from('profiles').select('id,full_name,avatar_path').eq('avatar_status', 'pending').order('created_at')
      .then(({ data }) => setPhotos((data ?? []) as PendingPhoto[]));
  }, []);
  useFocusEffect(load);

  const count: Record<Tab, number | null> = { disputes: disputes.length, reports: reports.length,
    providers: providers.filter((p) => !p.id_verified).length, photos: photos.length, dac7: null, categories: null };
  return (
    <ScrollView style={{ backgroundColor: theme.cream }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {TABS.map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
            style={{ borderRadius: 20, borderWidth: 1.5, borderColor: theme.ink, paddingHorizontal: 14, paddingVertical: 8,
              backgroundColor: tab === k ? theme.ink : 'transparent' }}>
            <Text style={{ fontFamily: theme.font.bold, color: tab === k ? theme.honey : theme.ink }}>
              {label}{count[k] ? ` · ${count[k]}` : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'disputes' && (disputes.length
        ? disputes.map((t) => (
          <View key={t.id}>
            <TaskCard t={t} />
            <Button title="Rezolvă" variant="ink" onPress={() => router.push(`/admin/dispute/${t.id}`)} />
          </View>))
        : <Body muted>Nicio reclamație deschisă.</Body>)}
      {tab === 'reports' && (reports.length
        ? reports.map((r) => <ReportCard key={r.id} r={r} onDone={load} />)
        : <Body muted>Nicio raportare nouă.</Body>)}
      {tab === 'providers' && providers.map((p) => <ProviderCard key={p.id} p={p} onDone={load} />)}
      {tab === 'photos' && (photos.length
        ? photos.map((p) => <PhotoCard key={p.id} p={p} onDone={load} />)
        : <Body muted>Nicio poză de verificat.</Body>)}
      {tab === 'dac7' && <Dac7Export />}
      {tab === 'categories' && <Categories />}
    </ScrollView>
  );
}

function ReportCard({ r, onDone }: { r: Report; onDone: () => void }) {
  const [content, setContent] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (r.target_type === 'message') {
      supabase.from('messages').select('body').eq('id', r.target_id).maybeSingle()
        .then(({ data }) => setContent(data?.body ?? '(poză)'));
    } else if (r.target_type === 'review') {
      const [task, author] = r.target_id.split('/');
      supabase.from('reviews').select('stars,body').eq('task_id', task).eq('author_id', author).maybeSingle()
        .then(({ data }) => setContent(data ? `${data.stars}★ ${data.body ?? ''}` : ''));
    }
  }, [r]);

  async function act(action: 'dismiss' | 'resolve' | 'hide_review' | 'ban_user') {
    const { error } = await supabase.rpc('resolve_report', { p_id: r.id, p_action: action, p_note: note });
    if (error) return setError(error.message);
    onDone();
  }
  const open = r.target_type === 'task' ? `/task/${r.target_id}` : r.target_type === 'user' ? `/user/${r.target_id}` : null;
  return (
    <Card>
      <Body muted>{TARGET_RO[r.target_type]} · {new Date(r.created_at).toLocaleString('ro-RO')}</Body>
      <Body>{REASON_RO[r.reason]}{r.details ? `: ${r.details}` : ''}</Body>
      {content ? <Body muted>„{content}”</Body> : null}
      {open && <Button title="Deschide" variant="ghost" onPress={() => router.push(open as never)} />}
      <Field label="Motivarea (o primesc cel care a raportat și cel afectat)" value={note} onChangeText={setNote} multiline />
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Respinge" variant="ghost" onPress={() => act('dismiss')} /></View>
        <View style={{ flex: 1 }}><Button title="Rezolvat" variant="ghost" onPress={() => act('resolve')} /></View>
      </View>
      {r.target_type === 'review' && <Button title="Ascunde recenzia" variant="honey" onPress={() => act('hide_review')} />}
      <Button title="Suspendă autorul" variant="ink" onPress={() => act('ban_user')} />
    </Card>
  );
}

function ProviderCard({ p, onDone }: { p: Provider; onDone: () => void }) {
  const [error, setError] = useState('');
  async function set(idVerified: boolean, record: boolean) {
    const { error } = await supabase.rpc('admin_set_provider', { p_user: p.id, p_id_verified: idVerified, p_record_checked: record });
    if (error) return setError(error.message);
    onDone();
  }
  const record = !!p.record_checked_at;
  return (
    <Card>
      <Body>{p.provider_tax_info?.legal_name ?? p.full_name ?? 'Fără nume'} · {p.phone}</Body>
      <Body muted>
        {p.payouts_enabled ? 'IBAN confirmat la Stripe' : 'Onboarding Stripe neterminat'}
        {p.banned_at ? ' · SUSPENDAT' : ''}
      </Body>
      <ErrorText>{error}</ErrorText>
      <Button title={p.id_verified ? '✓ Identitate verificată (anulează)' : 'Bifează identitatea (după apelul video)'}
        variant={p.id_verified ? 'ghost' : 'ink'} onPress={() => set(!p.id_verified, record)} />
      <Button title={record ? '✓ Cazier curat (anulează)' : 'Bifează cazierul'} variant="ghost" onPress={() => set(p.id_verified, !record)} />
    </Card>
  );
}

/** A new profile photo: approve if it clearly shows one real face; reject anything else. */
function PhotoCard({ p, onDone }: { p: PendingPhoto; onDone: () => void }) {
  const [error, setError] = useState('');
  async function review(ok: boolean) {
    const { error } = await supabase.rpc('review_avatar', { p_user: p.id, p_ok: ok });
    if (error) return setError(error.message);
    onDone();
  }
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Image source={{ uri: avatarUrl(p.avatar_path) }} style={{ width: 110, height: 110, borderRadius: 20 }} accessibilityLabel="Poza de verificat" />
        <View style={{ flex: 1 }}>
          <Body>{p.full_name ?? 'Fără nume'}</Body>
          <Body muted style={{ fontSize: 13 }}>Aprobă doar o față clară, a unei singure persoane.</Body>
        </View>
      </View>
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Respinge" variant="ghost" onPress={() => review(false)} /></View>
        <View style={{ flex: 1 }}><Button title="Aprobă" variant="ink" onPress={() => review(true)} /></View>
      </View>
    </Card>
  );
}

function Dac7Export() {
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [quarter, setQuarter] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');

  async function exportCsv() {
    setError(''); setInfo('');
    const { data, error } = await supabase.rpc('dac7_report', { p_year: Number(year), p_quarter: quarter });
    if (error) return setError(error.message);
    const rows = (data ?? []) as Dac7Row[];
    if (!rows.length) return setInfo('Nicio plată către prestatori în trimestrul ăsta.');
    await Share.share({ title: `DAC7 ${year} T${quarter}`, message: dac7Csv(rows) });
    setInfo(`${rows.length} prestatori exportați.`);
  }

  return (
    <Card>
      <Body>Export pe trimestru: venitul fiecărui prestator (doar manopera plătită, fără bonuri) și comisionul Beezly.</Body>
      <Field label="Anul" value={year} onChangeText={setYear} keyboardType="number-pad" />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        {[1, 2, 3, 4].map((q) => (
          <View key={q} style={{ flex: 1 }}>
            <Button title={`T${q}`} variant={q === quarter ? 'ink' : 'ghost'} onPress={() => setQuarter(q)} />
          </View>
        ))}
      </View>
      <Body muted style={{ fontSize: 12 }}>IBAN-ul prestatorului e în Stripe Dashboard (Connect → contul lui), nu la noi.</Body>
      <ErrorText>{error}</ErrorText>
      <Button title="Exportă CSV" variant="honey" onPress={exportCsv} />
      {info ? <Body>{info}</Body> : null}
    </Card>
  );
}

/** Switch categories on/off: an inactive one disappears from Home and posting; existing tasks keep it. */
function Categories() {
  const [cats, setCats] = useState<{ id: string; name_ro: string; active: boolean }[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    supabase.rpc('admin_categories').then(({ data, error: e }) => { if (e) setError(e.message); else setCats(data ?? []); });
  }, []);
  useEffect(load, [load]);
  async function toggle(id: string, active: boolean) {
    const { error: e } = await supabase.rpc('admin_set_category', { p_id: id, p_active: active });
    if (e) return setError(e.message);
    load();
  }
  return (
    <>
      <ErrorText>{error}</ErrorText>
      {cats.map((c) => (
        <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Body muted={!c.active}>{c.name_ro}</Body>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: c.active }} accessibilityLabel={c.name_ro}
            onPress={() => toggle(c.id, !c.active)}
            style={{ borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.active ? theme.honey : theme.line }}>
            <Text style={{ fontFamily: theme.font.bold, color: theme.ink }}>{c.active ? 'Activă' : 'Oprită'}</Text>
          </Pressable>
        </Card>
      ))}
    </>
  );
}
