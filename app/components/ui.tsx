import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, type TextInputProps, View, type ViewProps } from 'react-native';
import { theme } from '@/lib/theme';

export function Screen({ style, ...p }: ViewProps) {
  return <View style={[{ flex: 1, backgroundColor: theme.cream, padding: 20 }, style]} {...p} />;
}

export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: React.ReactNode; muted?: boolean; style?: object }) {
  return <Text style={[s.body, muted && { color: theme.muted }, style]}>{children}</Text>;
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={theme.muted} style={s.input} {...p} />
    </View>
  );
}

export function Button({ title, onPress, busy, variant = 'honey', disabled }: {
  title: string; onPress: () => void; busy?: boolean; variant?: 'honey' | 'ink' | 'ghost'; disabled?: boolean;
}) {
  const bg = variant === 'honey' ? theme.honey : variant === 'ink' ? theme.ink : 'transparent';
  const fg = variant === 'ink' ? theme.honey : theme.ink;
  return (
    <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: pressed || disabled ? 0.6 : 1 },
        variant === 'ghost' && { borderWidth: 1.5, borderColor: theme.ink }]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return children ? <Text accessibilityRole="alert" style={s.error}>{children}</Text> : null;
}

export function Check({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onToggle}
      style={s.check}>
      <View style={[s.box, checked && { backgroundColor: theme.ink }]}>{checked && <Text style={s.tick}>✓</Text>}</View>
      <Text style={[s.body, { flex: 1, fontSize: 13, lineHeight: 19 }]}>{label}</Text>
    </Pressable>
  );
}

/** Dark rounded block at the top of a Fagure screen. `top` clears the status bar when there is no native header. */
export function DarkHeader({ children, top = 20 }: { children: React.ReactNode; top?: number }) {
  return <View style={[s.dark, { paddingTop: top }]}>{children}</View>;
}

/** "Maria Ionescu" -> "MI", "Ion I." -> "II". */
export const initials = (name: string | null | undefined) =>
  (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Honey circle with someone's initials. */
export function Avatar({ name, size = 44 }: { name: string | null | undefined; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.honey, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: theme.font.black, fontSize: size * 0.38, color: theme.ink }}>{initials(name)}</Text>
    </View>
  );
}

export function Card({ style, ...p }: ViewProps) {
  return <View style={[s.card, style]} {...p} />;
}

const s = StyleSheet.create({
  h1: { fontFamily: theme.font.black, fontSize: 28, color: theme.ink, marginBottom: 8 },
  body: { fontFamily: theme.font.regular, fontSize: 15, color: theme.ink, lineHeight: 22 },
  label: { fontFamily: theme.font.bold, fontSize: 13, color: theme.ink, marginBottom: 6 },
  input: { backgroundColor: theme.white, borderRadius: 16, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 16,
    paddingVertical: 14, fontSize: 16, fontFamily: theme.font.medium, color: theme.ink },
  btn: { borderRadius: theme.radius.pill, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  btnText: { fontFamily: theme.font.black, fontSize: 16 },
  error: { fontFamily: theme.font.medium, color: theme.danger, marginTop: 8 },
  check: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: theme.ink, alignItems: 'center', justifyContent: 'center' },
  tick: { color: theme.honey, fontFamily: theme.font.black, fontSize: 14 },
  dark: { backgroundColor: theme.ink, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20,
    paddingBottom: 28, overflow: 'hidden' },
  card: { backgroundColor: theme.white, borderRadius: theme.radius.card, padding: 16, marginBottom: 12 },
});
