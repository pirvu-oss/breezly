import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, Polygon, Rect } from 'react-native-svg';
import { theme } from '@/lib/theme';

const native = Platform.OS !== 'web';
// Darker honey than theme.honey so the "y" reads on cream (matches the logo design).
const HONEY = '#E89B00';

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

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: fade }]} accessibilityLabel="Beezly se deschide">
      <Pressable style={s.stage} onPress={finish} accessibilityRole="button" accessibilityHint="Sari peste animație">
        <Animated.View style={{ alignItems: 'center', opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: word.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
          <View>
            <Text aria-hidden style={[s.word, s.shadow]}>beezly</Text>
            <Text style={s.word}>beezl<Text style={{ color: HONEY }}>y</Text></Text>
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
  word: { fontFamily: 'Pacifico_400Regular', fontSize: 96, color: theme.ink },
  shadow: { position: 'absolute', left: -7, top: -9, opacity: 0.07 },
  tag: { fontFamily: theme.font.bold, fontSize: 16, letterSpacing: 0.6, color: theme.ink, opacity: 0.65, marginTop: 24 },
  bee: { position: 'absolute', width: 66, height: 66 },
});
