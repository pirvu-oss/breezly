import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, Path, Polygon, Rect } from 'react-native-svg';
import { theme } from '@/lib/theme';

const HEX = '50,2 93,26 93,74 50,98 7,74 7,26';
const native = Platform.OS !== 'web';
const CELL = 88;
// Honeycomb ring around the centre cell (pointy-top hexes: neighbours at 60° steps).
const RING = [0, 60, 120, 180, 240, 300].map((deg) => {
  const r = (deg * Math.PI) / 180, d = CELL * 0.9;
  return { x: Math.cos(r) * d, y: Math.sin(r) * d };
});

function Bee({ flap }: { flap: Animated.Value }) {
  const wing = { transform: [{ scaleY: flap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) }] };
  return (
    <View style={{ width: 66, height: 66 }}>
      <Animated.View style={[StyleSheet.absoluteFill, wing]}>
        <Svg width={66} height={66} viewBox="0 0 100 100">
          <Ellipse cx={42} cy={30} rx={11} ry={17} fill={theme.white} opacity={0.95} stroke={theme.line} strokeWidth={2} />
          <Ellipse cx={60} cy={28} rx={11} ry={17} fill={theme.white} opacity={0.95} stroke={theme.line} strokeWidth={2} />
        </Svg>
      </Animated.View>
      <Svg width={66} height={66} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs><ClipPath id="introBody"><Ellipse cx={52} cy={58} rx={25} ry={17} /></ClipPath></Defs>
        <Ellipse cx={52} cy={58} rx={25} ry={17} fill={theme.honey} />
        <Rect x={36} y={38} width={7} height={40} fill={theme.ink} clipPath="url(#introBody)" />
        <Rect x={50} y={38} width={7} height={40} fill={theme.ink} clipPath="url(#introBody)" />
        <Rect x={64} y={38} width={14} height={40} fill={theme.ink} clipPath="url(#introBody)" />
        <Circle cx={70} cy={54} r={3} fill={theme.honey} />
        <Polygon points="27,58 18,53 18,63" fill={theme.ink} />
      </Svg>
    </View>
  );
}

/**
 * Opening animation: honeycomb cells bloom, a bee loops through the middle, lands on the
 * honey cell, "beezly" appears, then it all fades. Tap to skip; static and short with Reduce Motion.
 */
export function BeeIntro({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const cells = useRef(RING.map(() => new Animated.Value(0))).current;
  const centre = useRef(new Animated.Value(0)).current;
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
      [centre, word, fly, ...cells].forEach((v) => v.setValue(1));
      const t = setTimeout(finish, 700);
      return () => clearTimeout(t);
    }
    const flapping = Animated.loop(Animated.sequence([
      Animated.timing(flap, { toValue: 1, duration: 70, useNativeDriver: native }),
      Animated.timing(flap, { toValue: 0, duration: 70, useNativeDriver: native }),
    ]));
    flapping.start();
    const t = (v: Animated.Value, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: native });
    const show = Animated.sequence([
      Animated.parallel([
        Animated.stagger(90, cells.map((c) => t(c, 420, Easing.out(Easing.back(1.6))))),
        t(fly, 1500, Easing.inOut(Easing.quad)),
      ]),
      Animated.parallel([t(centre, 380, Easing.out(Easing.back(2))), t(word, 420)]),
      Animated.delay(450),
    ]);
    show.start(({ finished: ok }) => { flapping.stop(); if (ok) finish(); });
    return () => { show.stop(); flapping.stop(); };
  }, [reduced]);

  // The bee enters from the left, loops once through the middle and settles on the centre cell.
  const half = width / 2 + 60;
  const beeStyle = {
    transform: [
      { translateX: fly.interpolate({ inputRange: [0, 0.35, 0.55, 0.75, 1], outputRange: [-half, 40, 70, 10, 0] }) },
      { translateY: fly.interpolate({ inputRange: [0, 0.35, 0.55, 0.75, 1], outputRange: [60, -70, -10, 50, -6] }) },
      { rotate: fly.interpolate({ inputRange: [0, 0.35, 0.55, 0.75, 1], outputRange: ['-18deg', '20deg', '70deg', '-30deg', '0deg'] }) },
    ],
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: fade }]} accessibilityLabel="Beezly se deschide">
      <Pressable style={s.stage} onPress={finish} accessibilityRole="button" accessibilityHint="Sari peste animație">
        <View style={s.comb}>
          {RING.map((p, i) => (
            <Animated.View key={i} style={[s.cell, {
              opacity: cells[i]!.interpolate({ inputRange: [0, 1], outputRange: [0, i % 2 ? 0.9 : 0.55] }),
              transform: [{ translateX: p.x }, { translateY: p.y }, { scale: cells[i]! }],
            }]}>
              <Svg width={CELL} height={CELL} viewBox="0 0 100 100">
                <Polygon points={HEX} fill={i % 3 ? theme.honeyPale : theme.cream} stroke={theme.honey} strokeWidth={3} />
              </Svg>
            </Animated.View>
          ))}
          <Animated.View style={[s.cell, { transform: [{ scale: centre.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            <Svg width={CELL} height={CELL} viewBox="0 0 100 100">
              <Polygon points={HEX} fill={theme.honey} stroke={theme.ink} strokeWidth={2} />
              <Path d="M30 70 Q50 82 70 70" stroke={theme.ink} strokeWidth={2} fill="none" opacity={0.25} />
            </Svg>
          </Animated.View>
          <Animated.View style={[s.cell, beeStyle]}><Bee flap={flap} /></Animated.View>
        </View>
        <Animated.View style={{ opacity: word, alignItems: 'center', marginTop: 112,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          <Text style={s.word}>beezly</Text>
          <Text style={s.tag}>roi de vecini harnici</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: theme.cream, zIndex: 10 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  comb: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  cell: { position: 'absolute', width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: theme.font.black, fontSize: 40, letterSpacing: -1.5, color: theme.ink },
  tag: { fontFamily: theme.font.bold, fontSize: 13, color: theme.muted, marginTop: 2 },
});
