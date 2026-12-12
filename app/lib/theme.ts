export const theme = {
  cream: '#FFF6E2',
  ink: '#221C14',
  honey: '#FFC933',
  honeyPale: '#FFE8A3',
  inkSoft: '#3A2F20',
  inkSofter: '#4A3C28',
  mutedOnInk: '#B8A88A',
  live: '#6FE08A',
  muted: '#6B5A3E',
  line: '#EADFC6',
  danger: '#B3261E',
  white: '#FFFFFF',
  radius: { card: 24, pill: 26 },
  font: {
    regular: 'PlusJakartaSans_400Regular',
    medium: 'PlusJakartaSans_500Medium',
    bold: 'PlusJakartaSans_700Bold',
    black: 'PlusJakartaSans_800ExtraBold',
  },
} as const;

export const lei = (bani: number) =>
  (bani / 100).toLocaleString('ro-RO', { minimumFractionDigits: bani % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' lei';
