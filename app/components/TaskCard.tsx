import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { catIcon, Icon } from '@/components/CategoryIcon';
import { lei, theme } from '@/lib/theme';

export type TaskRow = {
  id: string; client_id: string; provider_id: string | null; category_id: string; description: string;
  address: string; scheduled_at: string; labor_bani: number; budget_bani: number; fee_bani: number;
  receipt_bani: number | null; status: string; done_at: string | null; categories?: { name_ro: string } | null;
  checked_in_at?: string | null; checkin_path?: string | null; requested_provider_id?: string | null;
  dispute_note?: string | null; dispute_resolution?: string | null;
  walk_started_at?: string | null; walk_ended_at?: string | null; walk_distance_m?: number | null;
};

export const STATUS_RO: Record<string, string> = {
  open: 'Deschis', needs_client_auth: 'Așteaptă confirmarea plății', accepted: 'Acceptat', done: 'Gata',
  paid_out: 'Plătit', disputed: 'Reclamație', cancelled: 'Anulat', expired: 'Expirat', refunded: 'Rambursat',
};

// Colour of each status pill: honey while something is happening, ink when settled, red when it needs attention.
const PILL: Record<string, [string, string]> = {
  open: [theme.honeyPale, theme.ink], needs_client_auth: ['#FBE3E1', theme.danger], accepted: [theme.honey, theme.ink],
  done: [theme.honey, theme.ink], paid_out: [theme.ink, theme.honey], disputed: ['#FBE3E1', theme.danger],
  cancelled: [theme.line, theme.muted], expired: [theme.line, theme.muted], refunded: [theme.line, theme.muted],
};

export function StatusPill({ status }: { status: string }) {
  const [bg, fg] = PILL[status] ?? [theme.line, theme.ink];
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ fontFamily: theme.font.bold, fontSize: 12, color: fg }}>{STATUS_RO[status] ?? status}</Text>
    </View>
  );
}

// Where a task is on its way: Postat -> Acceptat -> Gata -> Plătit.
const STEPS = ['Postat', 'Acceptat', 'Gata', 'Plătit'];
const STEP_OF: Record<string, number> = { open: 0, needs_client_auth: 1, accepted: 1, done: 2, disputed: 2, paid_out: 3, refunded: 3 };

/** The status pill plus a four-step progress line (only the pill for cancelled or expired tasks). */
export function StatusSteps({ status }: { status: string }) {
  const at = STEP_OF[status];
  return (
    <View style={{ marginBottom: 12 }}>
      <StatusPill status={status} />
      {at !== undefined && (
        <View accessible accessibilityLabel={`Pasul ${at + 1} din 4: ${STEPS[at]}`} style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
          {STEPS.map((label, i) => (
            <View key={label} style={{ flex: 1 }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: i <= at ? (status === 'disputed' && i === at ? theme.danger : theme.honey) : theme.line }} />
              <Text style={{ fontFamily: theme.font.bold, fontSize: 11, marginTop: 4, color: i <= at ? theme.ink : theme.muted }}>{label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function TaskCard({ t }: { t: TaskRow }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/task/${t.id}`)} style={s.card}
      accessibilityLabel={`${t.description}, ${when(t.scheduled_at)}, ${STATUS_RO[t.status] ?? t.status}, ${lei(t.labor_bani)}`}>
      <View style={s.icon}><Icon name={catIcon(t.category_id)} color={theme.ink} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.title} numberOfLines={2}>{t.description}</Text>
        <Text style={s.meta}>{when(t.scheduled_at)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <StatusPill status={t.status} />
          {!!t.walk_started_at && !t.walk_ended_at && <Text style={s.live}>● LIVE</Text>}
        </View>
      </View>
      <View style={s.price}><Text style={s.priceText}>{lei(t.labor_bani)}</Text></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.white, borderRadius: 22, padding: 14, marginBottom: 10, gap: 12 },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: theme.honeyPale, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: theme.font.black, fontSize: 15, color: theme.ink },
  meta: { fontFamily: theme.font.medium, fontSize: 12, color: theme.muted, marginTop: 2 },
  price: { backgroundColor: theme.ink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  live: { fontFamily: theme.font.black, fontSize: 11, letterSpacing: 0.6, color: '#2E9E4F' },
  priceText: { fontFamily: theme.font.black, fontSize: 15, color: theme.honey },
});
