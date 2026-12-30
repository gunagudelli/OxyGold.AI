import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import useAppActive from "../../hooks/useAppActive";
import { useReduceMotion } from "./luckyFx";

// Natural fireworks, same look and rhythm as the website (NaturalFireworks.tsx):
// rockets rise from the bottom and burst into coloured sparks that slow down,
// fall with gravity, flicker and fade; new rockets keep launching while it is
// shown. Native-driver transforms/opacity only (no canvas, no JS per frame).
// variant "screen": over the dimmed screen behind the card (bigger bursts).
// variant "card":   inside the card (smaller, brighter bursts).
// Nothing is drawn with Reduce motion on, and it pauses in the background.

const PALETTES_SCREEN = [
  ["#FFF7D6", "#F5D36C", "#F59E0B", "#D97706"], // champagne gold
  ["#FEF08A", "#FB7185", "#F43F5E", "#F5D36C"], // ruby & gold
  ["#D1FAE5", "#34D399", "#FDE68A", "#10B981"], // emerald sparkler
  ["#FFEDD5", "#FB923C", "#FBBF24", "#EA580C"], // warm amber
  ["#E0F2FE", "#38BDF8", "#C4B5FD", "#FEF08A"], // sapphire & ivory
];
const PALETTES_CARD = PALETTES_SCREEN;

// Soft round glow for the burst flash (fades to clear at the edge, like the web's radial gradient).
let glowSeq = 0;
const Glow = memo(function Glow({ size, color }) {
  const id = useMemo(() => `nfGlow${(glowSeq += 1)}`, []);
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity="0.9" />
          <Stop offset="0.4" stopColor={color} stopOpacity="0.35" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
});

const FPS = 60;
const SAMPLES = 10; // points used to trace each spark's curve

const rand = (a, b) => a + Math.random() * (b - a);
let seq = 0;

// Position after n frames with drag d and gravity g (same physics as the web).
function trace(v0x, v0y, drag, gravity, frames) {
  const xs = [0];
  const ys = [0];
  let x = 0;
  let y = 0;
  let vx = v0x;
  let vy = v0y;
  const every = frames / SAMPLES;
  let next = every;
  for (let f = 1; f <= frames; f += 1) {
    vx *= drag;
    vy *= drag;
    vy += gravity;
    x += vx;
    y += vy;
    if (f >= next - 0.001) {
      xs.push(x);
      ys.push(y);
      next += every;
    }
  }
  while (xs.length < SAMPLES + 1) {
    xs.push(x);
    ys.push(y);
  }
  return { xs: xs.slice(0, SAMPLES + 1), ys: ys.slice(0, SAMPLES + 1) };
}

const INPUT = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);

// One spark of a burst, driven by the burst's shared progress value.
const Spark = memo(function Spark({ t, spark }) {
  const tx = t.interpolate({ inputRange: INPUT, outputRange: spark.xs });
  const ty = t.interpolate({ inputRange: INPUT, outputRange: spark.ys });
  const opacity = t.interpolate({ inputRange: spark.fadeIn, outputRange: spark.fadeOut });
  const scale = t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 0.95, 0.45] });
  return (
    <Animated.View
      style={[
        styles.spark,
        {
          width: spark.size,
          height: spark.size,
          borderRadius: spark.size / 2,
          marginLeft: -spark.size / 2,
          marginTop: -spark.size / 2,
          backgroundColor: spark.color,
          opacity,
          transform: [{ translateX: tx }, { translateY: ty }, { scale }],
        },
      ]}
    />
  );
});

// A rocket that rises to its height, then bursts.
const Firework = memo(function Firework({ fw, isScreen, onDone }) {
  const rise = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const [exploded, setExploded] = useState(!fw.rocket);

  const sparks = useMemo(() => {
    const count = isScreen ? Math.floor(rand(30, 42)) : Math.floor(rand(22, 30));
    const drag = isScreen ? 0.962 : 0.958;
    const gravity = isScreen ? 0.062 : 0.042;
    const frames = Math.round((fw.lifeMs / 1000) * FPS);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const base = isScreen ? rand(2.4, 6.2) : rand(1.1, 3.2);
      const speed = base * (Math.random() < 0.22 ? 0.55 : 1);
      const { xs, ys } = trace(Math.cos(angle) * speed, Math.sin(angle) * speed - (isScreen ? 0.5 : 0.25), drag, gravity, frames);
      const flicker = Math.random() < 0.45;
      const fadeIn = flicker ? [0, 0.08, 0.55, 0.62, 0.68, 0.74, 0.8, 0.88, 1] : [0, 0.08, 0.6, 1];
      const fadeOut = flicker ? [0, 1, 0.9, 0.3, 0.85, 0.25, 0.7, 0.2, 0] : [0, 1, 0.85, 0];
      return {
        key: `${fw.id}-${i}`,
        xs,
        ys,
        fadeIn,
        fadeOut,
        size: isScreen ? rand(2.6, 4.2) : rand(2, 3.2),
        color: fw.palette[Math.floor(Math.random() * fw.palette.length)],
      };
    });
  }, [fw, isScreen]);

  useEffect(() => {
    let anim;
    let done = false;
    const runBurst = () => {
      setExploded(true);
      anim = Animated.timing(burst, { toValue: 1, duration: fw.lifeMs, easing: Easing.linear, useNativeDriver: true });
      anim.start(({ finished }) => {
        if (finished && !done) onDone(fw.id);
      });
    };
    if (fw.rocket) {
      anim = Animated.timing(rise, { toValue: 1, duration: fw.riseMs, easing: Easing.out(Easing.quad), useNativeDriver: true });
      anim.start(({ finished }) => {
        if (finished && !done) runBurst();
      });
    } else {
      runBurst();
    }
    return () => {
      done = true;
      anim?.stop();
    };
  }, [fw, rise, burst, onDone]);

  const flashOpacity = burst.interpolate({ inputRange: [0, 0.04, 0.3], outputRange: [0, isScreen ? 0.38 : 0.6, 0], extrapolate: "clamp" });
  const flashScale = burst.interpolate({ inputRange: [0, 0.3], outputRange: [0.3, 1.6], extrapolate: "clamp" });
  const flash = fw.flash;

  return (
    <>
      {fw.rocket && !exploded ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.rocket,
            {
              left: fw.x,
              top: fw.startY,
              transform: [
                { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, fw.driftX] }) },
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, fw.y - fw.startY] }) },
              ],
            },
          ]}
        >
          <View style={[styles.rocketTail, { backgroundColor: fw.palette[0] }]} />
          <View style={[styles.rocketHead, { backgroundColor: isScreen ? fw.palette[0] : "#FFF7D6" }]} />
        </Animated.View>
      ) : null}
      {exploded ? (
        <View pointerEvents="none" style={[styles.origin, { left: fw.x + (fw.rocket ? fw.driftX : 0), top: fw.y }]}>
          <Animated.View
            style={{
              position: "absolute",
              width: flash * 2,
              height: flash * 2,
              left: -flash,
              top: -flash,
              opacity: flashOpacity,
              transform: [{ scale: flashScale }],
            }}
          >
            <Glow size={flash * 2} color={fw.palette[0]} />
          </Animated.View>
          {sparks.map((sp) => (
            <Spark key={sp.key} t={burst} spark={sp} />
          ))}
        </View>
      ) : null}
    </>
  );
});

function makeFirework(isScreen, w, h, opts = {}) {
  const palettes = isScreen ? PALETTES_SCREEN : PALETTES_CARD;
  const palette = opts.palette || palettes[Math.floor(Math.random() * palettes.length)];
  let x;
  let y;
  if (isScreen) {
    const roll = Math.random();
    x = opts.x ?? (roll < 0.45 ? w * rand(0.06, 0.29) : roll < 0.9 ? w * rand(0.71, 0.94) : w * rand(0.34, 0.66));
    y = opts.y ?? (x > w * 0.31 && x < w * 0.69 ? h * rand(0.1, 0.2) : h * rand(0.18, 0.6));
  } else {
    x = opts.x ?? (Math.random() < 0.65 ? w * rand(0.76, 0.94) : w * rand(0.06, 0.22));
    y = opts.y ?? h * rand(0.22, 0.58);
  }
  seq += 1;
  return {
    id: seq,
    rocket: opts.rocket !== false,
    x,
    y,
    startY: h + 4,
    driftX: rand(-1, 1) * (isScreen ? 30 : 14),
    riseMs: isScreen ? rand(650, 900) : rand(900, 1300),
    lifeMs: isScreen ? rand(1000, 1600) : rand(800, 1300),
    flash: isScreen ? rand(46, 72) : rand(26, 44),
    palette,
  };
}

function NaturalFireworks({ variant = "screen", active = true, style }) {
  const isScreen = variant === "screen";
  const reduced = useReduceMotion();
  const appActive = useAppActive();
  const [box, setBox] = useState(null);
  const [list, setList] = useState([]);
  const running = active && appActive && !reduced && box;

  // Opening volley (as on the web), then a new rocket every ~0.5–1.2 s.
  useEffect(() => {
    if (!running) return undefined;
    const { width: w, height: h } = box;
    const p = isScreen ? PALETTES_SCREEN : PALETTES_CARD;
    const first = isScreen
      ? [
          makeFirework(true, w, h, { rocket: false, x: w * 0.17, y: h * 0.34, palette: p[0] }),
          makeFirework(true, w, h, { rocket: false, x: w * 0.83, y: h * 0.3, palette: p[1] }),
          makeFirework(true, w, h, { rocket: false, x: w * 0.22, y: h * 0.66, palette: p[2] }),
          makeFirework(true, w, h, { rocket: false, x: w * 0.79, y: h * 0.64, palette: p[4] }),
          makeFirework(true, w, h, { x: w * 0.13, y: h * 0.26 }),
          makeFirework(true, w, h, { x: w * 0.87, y: h * 0.28 }),
        ]
      : [
          makeFirework(false, w, h, { rocket: false, x: w * 0.88, y: h * 0.38, palette: p[0] }),
          makeFirework(false, w, h, { rocket: false, x: w * 0.11, y: h * 0.32, palette: p[2] }),
          makeFirework(false, w, h, { x: w * 0.8 }),
        ];
    setList(first);
    const maxAlive = isScreen ? 4 : 3;
    const minMs = isScreen ? 520 : 720;
    const jitter = isScreen ? 480 : 520;
    let timer;
    const tick = () => {
      setList((cur) => (cur.length >= maxAlive + 2 ? cur : [...cur, makeFirework(isScreen, w, h)]));
      timer = setTimeout(tick, minMs + Math.random() * jitter);
    };
    timer = setTimeout(tick, minMs);
    return () => {
      clearTimeout(timer);
      setList([]);
    };
  }, [running, box, isScreen]);

  const onDone = useRef((id) => setList((cur) => cur.filter((f) => f.id !== id))).current;

  if (reduced) return null;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!box || Math.abs(box.width - width) > 1 || Math.abs(box.height - height) > 1) setBox({ width, height });
      }}
    >
      {running ? list.map((fw) => <Firework key={fw.id} fw={fw} isScreen={isScreen} onDone={onDone} />) : null}
    </View>
  );
}

export default memo(NaturalFireworks);

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  origin: { position: "absolute", width: 0, height: 0 },
  spark: { position: "absolute", left: 0, top: 0 },
  rocket: { position: "absolute", width: 4, height: 22, marginLeft: -2, alignItems: "center" },
  rocketTail: { width: 2, height: 16, borderRadius: 1, opacity: 0.6 },
  rocketHead: { width: 4, height: 4, borderRadius: 2, marginTop: -2 },
});
