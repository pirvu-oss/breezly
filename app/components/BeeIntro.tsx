import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';
import { theme } from '@/lib/theme';

const native = Platform.OS !== 'web';
// Darker honey than theme.honey so the "y" reads on cream (matches the logo design).
const HONEY = '#E89B00';
const FS = 96; // logo font size
const FALL = 300;
// The honey drop hangs under the "y": Y_AT along the y's width, TAIL_Y below the baseline.
const Y_AT = 0.4, TAIL_Y = 0.41 * FS;

// Bee path, relative to the word's centre: in from the left, one loop above the "b", out top-right.
const R = 24, CX = -110, CY = -80;
const LOOP = Array.from({ length: 9 }, (_, i) => {
  const a = Math.PI / 2 - (i * Math.PI) / 4; // start at the loop's bottom, go round once
  return { x: CX + Math.cos(a) * R, y: CY + Math.sin(a) * R, deg: -45 * i };
});
const STEPS = [0, ...LOOP.map((_, i) => 0.25 + (i * 0.45) / 8), 1];

function Bee({ flap }: { flap: Animated.Value }) {
  const wing = { transform: [{ scaleY: flap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) }] };
  return (
    <View style={{ width: 66, height: 66 }}>
      <Animated.View style={[StyleSheet.absoluteFill, wing]}>
        <Svg width={66} height={66} viewBox="0 0 100 100">
          <Ellipse cx={42} cy={30} rx={11} ry={17} fill={theme.white} opacity={0.95} stroke={theme.ink} strokeWidth={2} />
          <Ellipse cx={60} cy={28} rx={11} ry={17} fill={theme.white} opacity={0.95} stroke={theme.ink} strokeWidth={2} />
        </Svg>
      </Animated.View>
      <Svg width={66} height={66} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs><ClipPath id="introBody"><Ellipse cx={52} cy={58} rx={25} ry={17} /></ClipPath></Defs>
        <Ellipse cx={52} cy={58} rx={25} ry={17} fill={theme.honey} />
        <Rect x={36} y={38} width={7} height={40} fill={theme.ink} clipPath="url(#introBody)" />
        <Rect x={50} y={38} width={7} height={40} fill={theme.ink} clipPath="url(#introBody)" />
        <Ellipse cx={52} cy={58} rx={25} ry={17} fill="none" stroke={theme.ink} strokeWidth={3} />
        <Circle cx={68} cy={54} r={3} fill={theme.ink} />
        <Polygon points="27,58 18,53 18,63" fill={theme.ink} />
      </Svg>
    </View>
  );
}

/**
 * Opening animation with the Beezly logo: "beezly" fades in, a bee loops past it and flies off.
 * Tap to skip; static and short with Reduce Motion.
 */
export function BeeIntro({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const fly = useRef(new Animated.Value(0)).current;
  const flap = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const drip = useRef(new Animated.Value(0)).current;
  const [line, setLine] = useState<{ x: number; y: number; width: number; ascender: number }>();
  const [beezlW, setBeezlW] = useState<number>();
  const tail = line && beezlW !== undefined
    ? { x: line.x + beezlW + Y_AT * (line.width - beezlW), y: line.y + line.ascender + TAIL_Y } : undefined;
  const fade = useRef(new Animated.Value(1)).current;
  const [reduced, setReduced] = useState<boolean>();
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    Animated.timing(fade, { toValue: 0, duration: 260, useNativeDriver: native }).start(() => onDone());
  };

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => alive && setReduced(r), () => alive && setReduced(false));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (reduced === undefined) return;
    if (reduced) {
      word.setValue(1);
      const t = setTimeout(finish, 700);
      return () => clearTimeout(t);
    }
    const flapping = Animated.loop(Animated.sequence([
      Animated.timing(flap, { toValue: 1, duration: 70, useNativeDriver: native }),
      Animated.timing(flap, { toValue: 0, duration: 70, useNativeDriver: native }),
    ]));
    flapping.start();
    const show = Animated.sequence([
      Animated.parallel([
        Animated.timing(word, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        Animated.timing(fly, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.sequence([Animated.delay(500), Animated.timing(drip, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: native })]),
      ]),
      Animated.delay(300),
    ]);
    show.start(({ finished: ok }) => { flapping.stop(); if (ok) finish(); });
    return () => { show.stop(); flapping.stop(); };
  }, [reduced]);

  const half = width / 2 + 60;
  const beeStyle = {
    transform: [
      { translateX: fly.interpolate({ inputRange: STEPS, outputRange: [-half, ...LOOP.map((p) => p.x), half] }) },
      { translateY: fly.interpolate({ inputRange: STEPS, outputRange: [40, ...LOOP.map((p) => p.y), -260] }) },
      { rotate: fly.interpolate({ inputRange: STEPS, outputRange: ['-20deg', ...LOOP.map((p) => `${p.deg}deg`), '-385deg'] }) },
    ],
  };

  // Drop swells on the tail, stretches on a thin neck, lets go, falls and splats.
  const d = (input: number[], output: number[]) => drip.interpolate({ inputRange: input, outputRange: output, extrapolate: 'clamp' });
  const dropStyle = {
    opacity: d([0, 0.1, 0.95, 0.97], [0, 1, 1, 0]),
    transform: [
      { translateY: d([0, 0.45, 0.6, 0.7, 0.85, 0.93, 0.97], [0, 3, 8, 30, FALL * 0.4, FALL, FALL + 6]) },
      { scaleX: d([0, 0.1, 0.45, 0.6, 0.7, 0.93, 0.97], [0, 0.35, 0.8, 0.82, 0.9, 0.8, 1.7]) },
      { scaleY: d([0, 0.1, 0.45, 0.6, 0.7, 0.93, 0.97], [0, 0.35, 1.2, 1.5, 1.1, 1.35, 0.15]) },
    ],
  };
  const neckStyle = { transform: [{ scaleY: d([0, 0.4, 0.6, 0.7], [0, 0, 1, 0]) }] };
  const splatStyle = { opacity: d([0, 0.93, 0.95, 1], [0, 0, 1, 0]), transform: [{ scale: d([0, 0.93, 0.95, 1], [0, 0, 0.6, 1.4]) }] };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: fade }]} accessibilityLabel="Beezly se deschide">
      <Pressable style={s.stage} onPress={finish} accessibilityRole="button" accessibilityHint="Sari peste animație">
        <Animated.View style={{ alignItems: 'center', opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: word.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
          <View>
            {/* Invisible "beezl" to measure where the "y" starts. */}
            <Text aria-hidden style={[s.word, s.measure]} onTextLayout={(e) => setBeezlW(e.nativeEvent.lines[0]?.width)}>beezl</Text>
            <Text style={s.word} onTextLayout={(e) => setLine(e.nativeEvent.lines[0])}>beezl<Text style={{ color: HONEY }}>y</Text></Text>
            {tail && (
              <View aria-hidden pointerEvents="none" style={{ position: 'absolute', left: tail.x - 11, top: tail.y }}>
                <Animated.View style={[s.neck, neckStyle]} />
                <Animated.View style={[s.drop, dropStyle]}>
                  <Svg width={22} height={30} viewBox="0 0 22 30">
                    <Defs><LinearGradient id="introHoney" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFC93D" /><Stop offset="1" stopColor="#E88A00" /></LinearGradient></Defs>
                    <Path d="M11 0C11 0 22 13 22 19A11 11 0 0 1 0 19C0 13 11 0 11 0Z" fill="url(#introHoney)" />
                    <Ellipse cx={7} cy={18} rx={2.2} ry={3.5} fill="#FFF4DC" opacity={0.55} />
                  </Svg>
                </Animated.View>
                <Animated.View style={[s.splat, splatStyle]} />
              </View>
            )}
          </View>
          <Text style={s.tag}>Need Help? Bee Happy</Text>
        </Animated.View>
        <Animated.View style={[s.bee, beeStyle]} pointerEvents="none"><Bee flap={flap} /></Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: theme.cream, zIndex: 10 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: 'Pacifico_400Regular', fontSize: FS, color: theme.ink },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0 },
  tag: { fontFamily: theme.font.bold, fontSize: 16, letterSpacing: 0.6, color: theme.ink, opacity: 0.65, marginTop: 24 },
  bee: { position: 'absolute', width: 66, height: 66 },
  neck: { position: 'absolute', left: 9.5, top: 1, width: 3, height: 22, borderRadius: 2, backgroundColor: HONEY, transformOrigin: 'top' },
  drop: { width: 22, height: 30, transformOrigin: 'top' },
  splat: { position: 'absolute', left: -11, top: FALL + 14, width: 44, height: 10, borderRadius: 22, backgroundColor: HONEY },
});
