import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

type Sym = React.ComponentProps<typeof SymbolView>['name'];
const sym = (ios: string, md: string) => ({ ios, android: md, web: md }) as Sym;

export const ICONS = {
  shopping: sym('bag', 'shopping_bag'),
  assembly: sym('hammer', 'build'),
  cleaning: sym('sparkles', 'auto_awesome'),
  pets: sym('pawprint', 'pets'),
  pharmacy: sym('cross.case', 'local_pharmacy'),
  parcels: sym('shippingbox', 'local_shipping'),
  queue: sym('doc.text', 'description'),
  homecare: sym('leaf', 'eco'),
  lock: sym('lock', 'lock'),
  shield: sym('checkmark.shield', 'verified_user'),
  id: sym('person.text.rectangle', 'badge'),
  plus: sym('plus', 'add'),
} as const;

export function Icon({ name, color, size = 22 }: { name: keyof typeof ICONS; color: ColorValue; size?: number }) {
  return <SymbolView name={ICONS[name]} tintColor={color} size={size} />;
}

/** Category id from the DB -> its icon; unknown categories get the plus. */
export const catIcon = (id: string): keyof typeof ICONS => (id in ICONS ? (id as keyof typeof ICONS) : 'plus');
