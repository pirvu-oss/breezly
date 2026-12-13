import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Body, Button, ErrorText } from '@/components/ui';
import { WalkMap } from '@/components/WalkMap';
import { theme } from '@/lib/theme';
import { distanceText, endWalk, startWalk } from '@/lib/walk';

export type WalkTask = {
  id: string; status: string; category_id: string;
  walk_started_at?: string | null; walk_ended_at?: string | null; walk_distance_m?: number | null;
};

const clock = (iso: string) => new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const minutesText = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

/**
 * The live walk on a task: start button for the walker, the map with the bee for both while it runs,
 * and the walk report (duration, distance, route) once it ends.
 */
export function WalkCard({ t, isProvider, isClient, onChange }: { t: WalkTask; isProvider: boolean; isClient: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [liveMetres, setLiveMetres] = useState(0);
  const [now, setNow] = useState(Date.now());
  const running = !!t.walk_started_at && !t.walk_ended_at;

  useEffect(() => {
    if (!running) return;
    const i = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(i);
  }, [running]);

  async function run(fn: () => Promise<unknown>) {
    setError(''); setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); onChange(); }
  }

  if (!t.walk_started_at) {
    if (isProvider && t.status === 'accepted') return (
      <View style={s.dark}>
        <Text style={s.kicker}>🐾 PLIMBARE LIVE</Text>
        <Text style={s.title}>Pornește plimbarea când pleci cu el.</Text>
        <Text style={s.sub}>Stăpânul vede pe hartă traseul, live. Merge și cu telefonul blocat în buzunar.</Text>
        <Button title="Începe plimbarea" busy={busy} onPress={() => run(async () => setNote((await startWalk(t.id)) ?? ''))} />
        <ErrorText>{error}</ErrorText>
      </View>
    );
    if (isClient && t.category_id === 'pets' && ['accepted', 'needs_client_auth'].includes(t.status)) return (
      <View style={s.light}>
        <Text style={s.lightTitle}>🐾 Plimbarea live apare aici</Text>
        <Body muted style={{ fontSize: 14 }}>Când pornește, vezi pe hartă albina cu traseul și primești notificare.</Body>
      </View>
    );
    return null;
  }

  if (running) return (
    <View style={{ marginBottom: 12 }}>
      <View style={s.liveRow}>
        <View style={s.liveDot} />
        <Text style={s.liveText}>LIVE</Text>
        <Text style={s.liveStat}>{minutesText(now - new Date(t.walk_started_at).getTime())} · {distanceText(liveMetres)}</Text>
      </View>
      <WalkMap taskId={t.id} live onMetres={setLiveMetres} />
      {note ? <Body muted style={{ fontSize: 13, marginBottom: 8 }}>{note}</Body> : null}
      {isProvider && <Button title="Am terminat plimbarea" variant="ink" busy={busy} onPress={() => run(() => endWalk(t.id))} />}
      <ErrorText>{error}</ErrorText>
    </View>
  );

  const ms = new Date(t.walk_ended_at!).getTime() - new Date(t.walk_started_at).getTime();
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.h2}>Raportul plimbării</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
        <Stat big={minutesText(ms)} small="Durată" />
        <Stat big={distanceText(t.walk_distance_m ?? 0)} small="Distanță" />
        <Stat big={`${clock(t.walk_started_at)}–${clock(t.walk_ended_at!)}`} small="Interval" />
      </View>
      <WalkMap taskId={t.id} live={false} />
    </View>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statBig} numberOfLines={1} adjustsFontSizeToFit>{big}</Text>
      <Text style={s.statSmall}>{small}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  dark: { backgroundColor: theme.ink, borderRadius: 28, padding: 20, marginBottom: 12 },
  kicker: { fontFamily: theme.font.black, fontSize: 12, letterSpacing: 1, color: theme.honey },
  title: { fontFamily: theme.font.black, fontSize: 20, lineHeight: 25, color: theme.cream, marginTop: 6 },
  sub: { fontFamily: theme.font.medium, fontSize: 14, lineHeight: 20, color: theme.mutedOnInk, marginTop: 6, marginBottom: 6 },
  light: { backgroundColor: theme.honeyPale, borderRadius: 24, padding: 16, marginBottom: 12 },
  lightTitle: { fontFamily: theme.font.black, fontSize: 16, color: theme.ink, marginBottom: 2 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.live },
  liveText: { fontFamily: theme.font.black, fontSize: 13, letterSpacing: 1, color: theme.ink },
  liveStat: { fontFamily: theme.font.bold, fontSize: 14, color: theme.muted, marginLeft: 'auto' },
  h2: { fontFamily: theme.font.black, fontSize: 18, color: theme.ink, marginBottom: 10 },
  stat: { flex: 1, backgroundColor: theme.white, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center' },
  statBig: { fontFamily: theme.font.black, fontSize: 17, color: theme.ink },
  statSmall: { fontFamily: theme.font.bold, fontSize: 11, color: theme.muted, marginTop: 2 },
});
