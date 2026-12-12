import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { lei, theme } from '@/lib/theme';

export type TaskRow = {
  id: string; client_id: string; provider_id: string | null; category_id: string; description: string;
  address: string; scheduled_at: string; labor_bani: number; budget_bani: number; fee_bani: number;
  receipt_bani: number | null; status: string; done_at: string | null; categories?: { name_ro: string } | null;
  checked_in_at?: string | null; checkin_path?: string | null; requested_provider_id?: string | null;
  dispute_note?: string | null; dispute_resolution?: string | null;
};

export const STATUS_RO: Record<string, string> = {
  open: 'Deschis', needs_client_auth: 'Așteaptă confirmarea plății', accepted: 'Acceptat', done: 'Gata',
  paid_out: 'Plătit', disputed: 'Reclamație', cancelled: 'Anulat', expired: 'Expirat', refunded: 'Rambursat',
};

export const when = (iso: string) =>
  new Date(iso).toLocaleString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function TaskCard({ t }: { t: TaskRow }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/task/${t.id}`)} style={s.card}>
      <View style={{ flex: 1 }}>
        <Text style={s.cat}>{t.categories?.name_ro ?? t.category_id} · {STATUS_RO[t.status]}</Text>
        <Text style={s.title} numberOfLines={2}>{t.description}</Text>
        <Text style={s.meta}>{when(t.scheduled_at)} · Sector 3</Text>
      </View>
      <View style={s.price}><Text style={s.priceText}>{lei(t.labor_bani)}</Text></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.white, borderRadius: theme.radius.card, padding: 16, marginBottom: 12, gap: 12 },
  cat: { fontFamily: theme.font.bold, fontSize: 12, color: theme.muted },
  title: { fontFamily: theme.font.bold, fontSize: 16, color: theme.ink, marginVertical: 4 },
  meta: { fontFamily: theme.font.regular, fontSize: 13, color: theme.muted },
  price: { backgroundColor: theme.honey, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  priceText: { fontFamily: theme.font.black, color: theme.ink },
});
