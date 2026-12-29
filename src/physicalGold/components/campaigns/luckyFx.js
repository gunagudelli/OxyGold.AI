import React, { memo, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import useAppActive from "../../hooks/useAppActive";
import { playLuckySound } from "./luckySound";

// Shared Lucky Draw effects: the Reduce motion hook and the one-off confetti
// (native driver; nothing is drawn when the phone's Reduce motion is on).

export function useReduceMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(Boolean(v))).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduced(Boolean(v)));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

// Confetti burst: small gold / green / white pieces falling and turning, a few
// waves then it stops. Native driver; nothing is drawn when Reduce motion is on.
const CONFETTI_COLORS = ["#FFE19A", "#E9B949", "#FFFFFF", "#7CF0A8", "#B8860B", "#2FA56A"];
const ConfettiPiece = memo(function ConfettiPiece({ x, delay, color, height, w, h, spinTo, drift, duration }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(t, { toValue: 1, duration, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [t, delay, duration]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-30, height + 30] });
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, drift, -drift / 2] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${spinTo}deg`] });
  const opacity = t.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] });
  return (
    <Animated.View
      style={{ position: "absolute", left: x, top: 0, width: w, height: h, borderRadius: 1.5, backgroundColor: color, opacity, transform: [{ translateY }, { translateX }, { rotate }] }}
    />
  );
});

export const Confetti = memo(function Confetti({ count = 36, waves = 2, colors = CONFETTI_COLORS, scale = 1, delay = 0 }) {
  const reduced = useReduceMotion();
  const active = useAppActive();
  const [box, setBox] = useState(null);
  const pieces = React.useMemo(() => {
    if (!box) return [];
    const list = [];
    for (let i = 0; i < count * waves; i += 1) {
      const wave = Math.floor(i / count);
      list.push({
        key: i,
        x: Math.random() * box.width,
        delay: delay + wave * 1400 + Math.random() * 900,
        color: colors[i % colors.length],
        w: (6 + Math.random() * 5) * scale,
        h: (9 + Math.random() * 7) * scale,
        spinTo: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
        drift: (Math.random() - 0.5) * 70,
        duration: 2400 + Math.random() * 1400,
        height: box.height,
      });
    }
    return list;
  }, [box, count, waves, colors, scale, delay]);
  if (reduced || !active) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {pieces.map(({ key, ...pc }) => (
        <ConfettiPiece key={key} {...pc} />
      ))}
    </View>
  );
});

// Rocket fireworks: rockets launch from both bottom corners, climb with a
// glowing trail and burst (flash + two rings of sparks) in gold, silver,
// emerald, blue or mixed colours, with the burst sound in step (no launch sound).
// Plays once (about 3.5s), native driver only; nothing is drawn with Reduce
// motion on, and it stops when the app goes to the background.
const FW_PALETTES = [
  ["#FFE9A8", "#E2B84F", "#FFF6D8"], // gold
  ["#FFFFFF", "#E6E9ED", "#C9CFD6"], // silver
  ["#7CF0A8", "#2FA56A", "#D7FFE6"], // emerald
  ["#8EC5FF", "#3D8BFF", "#E3F0FF"], // blue
  ["#FFE9A8", "#FF7A9A", "#8EC5FF", "#7CF0A8", "#FFFFFF"], // mixed
];
const RING_OUTER = 16;
const RING_INNER = 9;
const RISE_MS = 900;
const BURST_MS = 1300;
const TRAIL = 4;

const Firework = memo(function Firework({ x0, y0, x, peakY, delay, palette, radius, sound, big = 1 }) {
  const rise = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(rise, { toValue: 1, duration: RISE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: BURST_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    const timers = sound
      ? [setTimeout(() => playLuckySound("boom"), delay + RISE_MS)] // no rocket-launch whistle (felt childish); burst only
      : [];
    return () => {
      a.stop();
      timers.forEach(clearTimeout);
    };
  }, [rise, burst, delay, sound]);
  const sparks = React.useMemo(() => {
    const ring = (n, r, size, offset) =>
      Array.from({ length: n }, (_, i) => {
        const ang = (i / n) * Math.PI * 2 + offset;
        return { dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, color: palette[(i + n) % palette.length], size };
      });
    const s = big > 1 ? big * 0.85 : 1;
    const out = [...ring(RING_OUTER, radius, 4.5 * s, 0), ...ring(RING_INNER, radius * 0.55, 3.5 * s, 0.3)];
    // Big shows: a third, wider ring for a fuller burst.
    return big > 1 ? [...out, ...ring(RING_OUTER + 6, radius * 1.25, 3 * s, 0.15)] : out;
  }, [palette, radius, big]);
  const flash = (big > 1 ? radius / big : radius) * 0.9; // short glow at the burst (not a big disc)
  // Rocket head and its fading trail follow the same climb (trail lags behind).
  const along = (lag) => ({
    translateX: rise.interpolate({ inputRange: [lag, 1], outputRange: [x0, x - (x - x0) * lag], extrapolate: "clamp" }),
    translateY: rise.interpolate({ inputRange: [lag, 1], outputRange: [y0, peakY + (y0 - peakY) * lag * 0.6], extrapolate: "clamp" }),
  });
  return (
    <>
      {Array.from({ length: TRAIL + 1 }, (_, i) => {
        const lag = i * 0.06;
        const pos = along(lag);
        const size = i === 0 ? 6 : 5 - i;
        return (
          <Animated.View
            key={`t${i}`}
            style={{
              position: "absolute",
              left: -size / 2,
              top: -size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: i === 0 ? "#FFFFFF" : palette[0],
              shadowColor: palette[0],
              shadowOpacity: 0.9,
              shadowRadius: 6,
              elevation: i === 0 ? 4 : 0,
              opacity: rise.interpolate({ inputRange: [0, 0.05, 0.92, 1], outputRange: [0, 1 - i * 0.18, 1 - i * 0.18, 0] }),
              transform: [{ translateX: pos.translateX }, { translateY: pos.translateY }],
            }}
          />
        );
      })}
      {/* burst flash */}
      <Animated.View
        style={{
          position: "absolute",
          left: x - flash / 2,
          top: peakY - flash / 2,
          width: flash,
          height: flash,
          borderRadius: flash / 2,
          backgroundColor: palette[0],
          opacity: burst.interpolate({ inputRange: [0, 0.06, 0.3, 1], outputRange: [0, big > 1 ? 0.28 : 0.45, 0, 0] }),
          transform: [{ scale: burst.interpolate({ inputRange: [0, 0.3], outputRange: [0.3, 1.4], extrapolate: "clamp" }) }],
        }}
      />
      {sparks.map((sp, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: x - sp.size / 2,
            top: peakY - sp.size / 2,
            width: sp.size,
            height: sp.size,
            borderRadius: sp.size / 2,
            backgroundColor: sp.color,
            opacity: burst.interpolate({ inputRange: [0, 0.06, 0.65, 1], outputRange: [0, 1, 0.85, 0] }),
            transform: [
              { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, sp.dx] }) },
              // spread out, then fall a little
              { translateY: burst.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, sp.dy * 0.88, sp.dy + 26] }) },
              { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1.1, 0.3] }) },
            ],
          }}
        />
      ))}
    </>
  );
});

// `big` > 1: larger, fuller bursts across the whole screen (winner announcement).
export const Fireworks = memo(function Fireworks({ bursts = 6, sound = false, big = 1 }) {
  const reduced = useReduceMotion();
  const active = useAppActive();
  const [box, setBox] = useState(null);
  const shots = React.useMemo(() => {
    if (!box) return [];
    const { width, height } = box;
    return Array.from({ length: bursts }, (_, i) => {
      const left = i % 2 === 0; // alternate bottom-left / bottom-right corners
      return {
        key: i,
        x0: left ? width * 0.06 : width * 0.94,
        y0: height + 10,
        x: width * (left ? 0.22 + Math.random() * 0.3 : 0.48 + Math.random() * 0.3),
        peakY: height * (0.12 + Math.random() * 0.22),
        delay: i * 420,
        palette: FW_PALETTES[i % FW_PALETTES.length],
        radius: Math.min(width * 0.2 * big, 86 * big) * (0.85 + Math.random() * 0.3),
        sound,
        big,
      };
    });
  }, [box, bursts, sound, big]);
  if (reduced || !active) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {shots.map(({ key, ...shot }) => (
        <Firework key={key} {...shot} />
      ))}
    </View>
  );
});

// Total length of a Fireworks show, for starting the confetti after it.
export const fireworksDuration = (bursts = 6) => (bursts - 1) * 420 + RISE_MS + BURST_MS;
