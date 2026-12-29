import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import useAppActive from "../../hooks/useAppActive";
import { playLuckySound } from "./luckySound";
import { useReduceMotion } from "./luckyFx";

// ── Winner reveal effects (golden, premium) ─────────────────────────────────
// Used only by WinnerCelebrationModal. All movement is native-driver
// transforms/opacity; nothing is drawn with the phone's Reduce motion on, and
// shows stop while the app is in the background.
//
// GoldBursts   — golden firework bursts that open in place (no rockets, no
//                launch sound): a flash, long glittering streaks, an inner ring
//                and fine glitter that falls and twinkles. Optional burst sound.
// GoldDust     — fine gold sparkles drifting up and twinkling (loops).
// LightRays    — soft champagne light rays turning slowly behind the card (loops).
// StageGlow    — the dark stage with a warm golden light pool (static).
// Shockwave    — two golden rings expanding from the card as the name appears.

export const GOLD_PALETTES = [
  ["#FFF1C1", "#F2CF6B", "#D9A637"], // bright gold
  ["#FFFFFF", "#FBE7A6", "#E8C15A"], // white gold
  ["#FFE29A", "#E0A93A", "#B9822A"], // deep gold
  ["#FFF6DA", "#F7D98B", "#FFFFFF"], // champagne
];

export const BURST_MS = 1700; // one burst from flash to last glitter

// Radial golden glow used for the burst flash.
let flashId = 0;
const FlashGlow = memo(function FlashGlow({ size, color }) {
  const id = useMemo(() => `wfxFlash${(flashId += 1)}`, []);
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF6DA" stopOpacity="0.85" />
          <Stop offset="0.25" stopColor={color} stopOpacity="0.45" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
});

// One golden burst at (x, y).
const Burst = memo(function Burst({ x, y, delay, radius, palette, sound }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(t, { toValue: 1, duration: BURST_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    const timer = sound ? setTimeout(() => playLuckySound("boom"), delay) : null;
    return () => {
      a.stop();
      if (timer) clearTimeout(timer);
    };
  }, [t, delay, sound]);

  const parts = useMemo(() => {
    const out = [];
    const streaks = 22;
    for (let i = 0; i < streaks; i += 1) {
      const ang = (i / streaks) * Math.PI * 2 + Math.random() * 0.12;
      const r = radius * (0.9 + Math.random() * 0.2);
      out.push({ kind: "streak", ang, dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, len: 12 + Math.random() * 8, color: palette[i % palette.length] });
    }
    const inner = 10;
    for (let i = 0; i < inner; i += 1) {
      const ang = (i / inner) * Math.PI * 2 + 0.3;
      const r = radius * 0.5;
      out.push({ kind: "dot", dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, size: 4, color: palette[0] });
    }
    const glitter = 16;
    for (let i = 0; i < glitter; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = radius * (0.35 + Math.random() * 0.75);
      out.push({ kind: "glitter", dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, size: 2 + Math.random() * 2, fall: 30 + Math.random() * 40, color: i % 3 === 0 ? "#FFFFFF" : palette[1], flick: Math.random() });
    }
    return out;
  }, [radius, palette]);

  const flash = Math.round(radius * 1.1);
  return (
    <>
      {/* soft golden glow at the burst (radial fade, no hard edge) */}
      <Animated.View
        style={[styles.abs, {
          left: x - flash / 2,
          top: y - flash / 2,
          opacity: t.interpolate({ inputRange: [0, 0.04, 0.3, 1], outputRange: [0, 0.9, 0, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.3], outputRange: [0.3, 1.3], extrapolate: "clamp" }) }],
        }]}
      >
        <FlashGlow size={flash} color={palette[1]} />
      </Animated.View>
      {parts.map((p, i) => {
        if (p.kind === "streak") {
          return (
            <Animated.View
              key={i}
              style={[styles.abs, {
                left: x - p.len / 2,
                top: y - 1.5,
                width: p.len,
                height: 3,
                borderRadius: 1.5,
                backgroundColor: p.color,
                opacity: t.interpolate({ inputRange: [0, 0.03, 0.55, 1], outputRange: [0, 1, 0.9, 0] }),
                transform: [
                  { translateX: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, p.dx, p.dx * 1.05] }) },
                  { translateY: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, p.dy, p.dy * 1.05 + 22] }) },
                  { rotate: `${p.ang}rad` },
                  { scaleX: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.4, 0.3] }) },
                ],
              }]}
            />
          );
        }
        if (p.kind === "dot") {
          return (
            <Animated.View
              key={i}
              style={[styles.abs, {
                left: x - p.size / 2,
                top: y - p.size / 2,
                width: p.size,
                height: p.size,
                borderRadius: p.size / 2,
                backgroundColor: p.color,
                opacity: t.interpolate({ inputRange: [0, 0.04, 0.5, 0.8], outputRange: [0, 1, 0.7, 0], extrapolate: "clamp" }),
                transform: [
                  { translateX: t.interpolate({ inputRange: [0, 0.5], outputRange: [0, p.dx], extrapolate: "clamp" }) },
                  { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.dy, p.dy + 14] }) },
                ],
              }]}
            />
          );
        }
        // glitter: spreads, then drifts down while twinkling
        const f = p.flick;
        return (
          <Animated.View
            key={i}
            style={[styles.abs, {
              left: x - p.size / 2,
              top: y - p.size / 2,
              width: p.size,
              height: p.size,
              borderRadius: p.size / 2,
              backgroundColor: p.color,
              opacity: t.interpolate({
                inputRange: [0, 0.08, 0.35, 0.45 + f * 0.05, 0.55, 0.65 + f * 0.05, 0.75, 0.88, 1],
                outputRange: [0, 1, 0.9, 0.2, 1, 0.25, 0.9, 0.5, 0],
              }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, p.dx, p.dx * 1.1] }) },
                { translateY: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, p.dy, p.dy + p.fall] }) },
              ],
            }]}
          />
        );
      })}
    </>
  );
});

// zone: "full" — anywhere on screen; "frame" — around the card (top band,
// bottom band and sides), so the card itself stays clear.
export const GoldBursts = memo(function GoldBursts({ bursts = 6, spacing = 380, startDelay = 0, sound = false, zone = "full", scale = 1 }) {
  const reduced = useReduceMotion();
  const active = useAppActive();
  const [box, setBox] = useState(null);
  const shots = useMemo(() => {
    if (!box) return [];
    const { width: W, height: H } = box;
    return Array.from({ length: bursts }, (_, i) => {
      let x;
      let y;
      if (zone === "frame") {
        const spot = i % 4;
        if (spot === 0) { x = W * (0.18 + Math.random() * 0.25); y = H * (0.07 + Math.random() * 0.1); }
        else if (spot === 1) { x = W * (0.57 + Math.random() * 0.25); y = H * (0.07 + Math.random() * 0.1); }
        else if (spot === 2) { x = W * (0.12 + Math.random() * 0.2); y = H * (0.82 + Math.random() * 0.1); }
        else { x = W * (0.68 + Math.random() * 0.2); y = H * (0.82 + Math.random() * 0.1); }
      } else {
        x = W * (0.15 + ((i * 0.37) % 0.7) + Math.random() * 0.06);
        y = H * (0.12 + ((i * 0.29) % 0.55) + Math.random() * 0.06);
      }
      return {
        key: i,
        x,
        y,
        delay: startDelay + i * spacing + Math.random() * 120,
        radius: Math.min(W * 0.26, 120) * scale * (0.85 + Math.random() * 0.3),
        palette: GOLD_PALETTES[i % GOLD_PALETTES.length],
        sound: sound && i % 2 === 0, // every other burst sounds: rich, not noisy
      };
    });
  }, [box, bursts, spacing, startDelay, sound, zone, scale]);
  if (reduced || !active) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {shots.map(({ key, ...s }) => <Burst key={key} {...s} />)}
    </View>
  );
});

export const goldBurstsDuration = (bursts, spacing = 380) => (bursts - 1) * spacing + BURST_MS;

// Fine gold sparkles drifting upward and twinkling, on a loop.
const Mote = memo(function Mote({ x, y, size, delay, duration, rise, drift, star }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(t, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [t, delay, duration]);
  const style = {
    left: x,
    top: y,
    opacity: t.interpolate({ inputRange: [0, 0.2, 0.4, 0.55, 0.7, 1], outputRange: [0, 1, 0.35, 1, 0.5, 0] }),
    transform: [
      { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] }) },
      { translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, drift, 0] }) },
      { scale: t.interpolate({ inputRange: [0, 0.2, 0.55, 1], outputRange: [0.4, 1, 1.2, 0.5] }) },
    ],
  };
  return star ? (
    <Animated.Text style={[styles.abs, styles.star, { fontSize: size * 3.2 }, style]}>✦</Animated.Text>
  ) : (
    <Animated.View style={[styles.abs, styles.mote, { width: size, height: size, borderRadius: size / 2 }, style]} />
  );
});

export const GoldDust = memo(function GoldDust({ count = 30 }) {
  const reduced = useReduceMotion();
  const active = useAppActive();
  const [box, setBox] = useState(null);
  const motes = useMemo(() => {
    if (!box) return [];
    return Array.from({ length: count }, (_, i) => ({
      key: i,
      x: Math.random() * box.width,
      y: box.height * (0.25 + Math.random() * 0.75),
      size: 2 + Math.random() * 2.5,
      delay: Math.random() * 2600,
      duration: 3600 + Math.random() * 2600,
      rise: 80 + Math.random() * 160,
      drift: (Math.random() - 0.5) * 40,
      star: i % 4 === 0,
    }));
  }, [box, count]);
  if (reduced || !active) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {motes.map(({ key, ...m }) => <Mote key={key} {...m} />)}
    </View>
  );
});

// Soft champagne light rays, turning slowly (one turn per minute).
const RaysArt = memo(function RaysArt({ size }) {
  const n = 24;
  const r = size / 2;
  const p = (ang) => `${r + Math.cos(ang) * r} ${r + Math.sin(ang) * r}`;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="wfxRay" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#F6DC92" stopOpacity="0.2" />
          <Stop offset="0.3" stopColor="#F6DC92" stopOpacity="0.09" />
          <Stop offset="0.65" stopColor="#F6DC92" stopOpacity="0.03" />
          <Stop offset="1" stopColor="#F6DC92" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <G>
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          const w = Math.PI / n / (i % 2 ? 5 : 3.2); // slim, feathered beams
          return <Path key={i} d={`M${r} ${r} L${p(a - w)} L${p(a + w)} Z`} fill="url(#wfxRay)" />;
        })}
      </G>
    </Svg>
  );
});

export const LightRays = memo(function LightRays({ size, centerY }) {
  const reduced = useReduceMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return undefined;
    Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: true }).start();
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 60000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [reduced, spin, fade]);
  if (reduced) return null;
  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      style={[styles.abs, {
        width: size,
        height: size,
        left: "50%",
        marginLeft: -size / 2,
        top: centerY - size / 2,
        opacity: fade,
        transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }],
      }]}
    >
      <RaysArt size={size} />
    </Animated.View>
  );
});

// Dark stage with a warm golden pool of light where the card sits.
export const StageGlow = memo(function StageGlow({ width, height, centerY, strength = 1 }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="wfxStage" cx="50%" cy={`${Math.round((centerY / height) * 100)}%`} r="70%" fx="50%" fy={`${Math.round((centerY / height) * 100)}%`}>
            <Stop offset="0" stopColor="#5A4214" stopOpacity={0.95 * strength} />
            <Stop offset="0.35" stopColor="#2A2410" stopOpacity={0.9} />
            <Stop offset="0.7" stopColor="#0B140D" stopOpacity={0.94} />
            <Stop offset="1" stopColor="#030806" stopOpacity={0.97} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#wfxStage)" />
      </Svg>
    </View>
  );
});

// Two golden rings expanding from the card centre (the "reveal" moment).
export const Shockwave = memo(function Shockwave({ centerY, size = 220, start }) {
  const reduced = useReduceMotion();
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !start) return undefined;
    const anim = Animated.parallel([
      Animated.timing(a, { toValue: 1, duration: 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(220),
        Animated.timing(b, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reduced, start, a, b]);
  if (reduced) return null;
  const ring = (v, w) => ({
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: w,
    left: "50%",
    marginLeft: -size / 2,
    top: centerY - size / 2,
    opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.85, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 3.2] }) }],
  });
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.abs, styles.ring, ring(a, 3)]} />
      <Animated.View pointerEvents="none" style={[styles.abs, styles.ring, ring(b, 1.5)]} />
    </>
  );
});

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  mote: { backgroundColor: "#FBE3A0", shadowColor: "#FFD978", shadowOpacity: 0.9, shadowRadius: 4 },
  star: { color: "#FFE6A3" },
  ring: { borderColor: "#F3D27A" },
});
