import { View, type ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, Circle, Polygon, Rect } from 'react-native-svg';
import { theme } from '@/lib/theme';

// Pointy-top hexagon in a 100×100 box.
const HEX = '50,2 93,26 93,74 50,98 7,74 7,26';

/** A honeycomb cell; children sit centred on it. */
export function Hex({ size, fill, children, style }: { size: number; fill: string; children?: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Polygon points={HEX} fill={fill} />
      </Svg>
      {children}
    </View>
  );
}

/** The Beezly mark: the bee on a honey hexagon, as in the logo. */
export function BeeMark({ size = 40, hex = theme.honey }: { size?: number; hex?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Beezly" accessibilityRole="image">
      <Polygon points={HEX} fill={hex} />
      <Ellipse cx={44} cy={34} rx={8} ry={12} fill={theme.cream} />
      <Ellipse cx={58} cy={32} rx={8} ry={12} fill={theme.cream} />
      <Defs><ClipPath id="body"><Ellipse cx={52} cy={58} rx={23} ry={15} /></ClipPath></Defs>
      <Ellipse cx={52} cy={58} rx={23} ry={15} fill={theme.ink} />
      <Rect x={43} y={40} width={5} height={36} fill={hex} clipPath="url(#body)" />
      <Rect x={54} y={40} width={5} height={36} fill={hex} clipPath="url(#body)" />
      <Circle cx={67} cy={54} r={3} fill={hex} />
      <Polygon points="30,58 22,53 22,63" fill={theme.ink} />
    </Svg>
  );
}
