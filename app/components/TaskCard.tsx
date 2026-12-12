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
      <View style={s.icon}><Icon name={catIcon(t.category_id)} color={theme.ink} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.title} numberOfLines={2}>{t.description}</Text>
        <Text style={s.meta}>{when(t.scheduled_at)} · {STATUS_RO[t.status]}</Text>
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
  priceText: { fontFamily: theme.font.black, fontSize: 15, color: theme.honey },
});
