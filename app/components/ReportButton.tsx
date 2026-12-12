import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Body, Button, Card, Check, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export type ReportTarget = 'task' | 'user' | 'review' | 'message';

const REASONS: [string, string][] = [
  ['frauda', 'Plată în afara aplicației sau fraudă'],
  ['abuz', 'Comportament abuziv sau jignitor'],
  ['ilegal', 'Conținut ilegal'],
  ['spam', 'Spam'],
  ['altceva', 'Altceva'],
];

/** DSA art. 16 notice. The database keeps who reported; the reported person never sees it. */
export function ReportForm({ targetType, targetId, onClose }: { targetType: ReportTarget; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!reason) return setError('Alege motivul.');
    setError(''); setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('reports').insert({
      reporter_id: u.user?.id, target_type: targetType, target_id: targetId, reason, details: details.trim() || null,
    });
    setBusy(false);
    if (error) return setError('Nu am putut trimite. Încearcă din nou.');
    setSent(true);
  }

  if (sent) return <Card><Body>Mulțumim. Analizăm raportarea și îți spunem ce am decis.</Body></Card>;
  return (
    <Card>
      <Body>De ce raportezi?</Body>
      {REASONS.map(([k, label]) => <Check key={k} label={label} checked={reason === k} onToggle={() => setReason(k)} />)}
      <Field label="Detalii (opțional)" value={details} onChangeText={setDetails} maxLength={1000} multiline />
      <Body muted style={{ fontSize: 12 }}>Cel raportat nu află cine l-a raportat. Dacă e un pericol imediat, sună la 112.</Body>
      <ErrorText>{error}</ErrorText>
      <Button title="Trimite raportarea" variant="ink" busy={busy} onPress={send} />
      <Button title="Renunță" variant="ghost" onPress={onClose} />
    </Card>
  );
}

export function ReportButton({ targetType, targetId }: { targetType: ReportTarget; targetId: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <ReportForm targetType={targetType} targetId={targetId} onClose={() => setOpen(false)} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Raportează" onPress={() => setOpen(true)} hitSlop={8}
      style={{ alignSelf: 'flex-start', marginVertical: 6 }}>
      <Text style={{ fontFamily: theme.font.medium, fontSize: 13, color: theme.muted }}>⚑ Raportează</Text>
    </Pressable>
  );
}
