import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors } from "../theme";

// ── Home flowing-glow backdrop ─────────────────────────────────────────────
// A flowing field of warm cream, champagne gold, soft apricot and a faint
// rose-maroon glow behind the top of Home (Deliver to · Live prices · Lucky
// Draw): large soft glows that drift and blend, and a soft light sheen that
// sweeps across now and then (no wave shapes).
// Everything is drawn once (static SVG) and only moved with native-driver
// transforms, so animating costs no JS work per frame. One shared clock drives
// every piece, so the window behind the pinned top bar and the one behind the
// scrolling content line up as a single continuous surface.
//
// useFlowClock(active): the shared clock — runs only while `active` (Home is
// focused) and stays still when the system "reduce motion" setting is on.
// <HomeFlowBackground clock offsetY height fieldHeight fadeBottom />: one window
// onto the field, `offsetY` pixels down from its top.

// Colour options for the area behind Live prices · Unclaimed prize · Lucky Draw.
// Pick one with HOME_BG_PALETTE; each is a set of soft tints (base gradient,
// four drifting glows, the flowing stripe and the light sweep).
const PALETTES = {
  champagne: { base: ["#F8E9C9", "#F9EBCE", "#F8E9C9"], glow: ["#F1DCAF", "#ECD09A", "#F5E0BC", "#EBD1A2"], flow: "#F0D8A6", light: "#FFF8EB" },
  maroon: { base: ["#F6E4E1", "#F3DCD8", "#F1D6D1"], glow: ["#ECCBC6", "#E2B6AF", "#F3D9D2", "#DDAAA2"], flow: "#E9C2BC", light: "#FBF0EE" },
  ivory: { base: ["#FBF4E8", "#FAF0E1", "#F8ECDA"], glow: ["#F3E3C6", "#EEDAB6", "#F7EAD6", "#EBD7B5"], flow: "#F1E1C4", light: "#FFFBF4" },
  peach: { base: ["#F9E8DA", "#F6E0CF", "#F4DAC6"], glow: ["#F1D2B6", "#EBC7A6", "#F7E1CF", "#E7BE9C"], flow: "#EFCDB0", light: "#FFF6EE" },
  sage: { base: ["#EEF2E6", "#E7EDDD", "#E2E9D6"], glow: ["#D8E3C8", "#CBD9B8", "#E9EFDF", "#C3D3AE"], flow: "#D3DFC1", light: "#F8FBF3" },
};
export const HOME_BG_PALETTE = "champagne";
const P = PALETTES[HOME_BG_PALETTE] || PALETTES.champagne;
// Base colour of the field, so the Deliver to strip above it matches.
export const HOME_BG_BASE = P.base[0];

const BASE = P.base;
const PAGE = colors.page; // light cream page below: the field melts into it above Categories
const [CHAMPAGNE, DEEP_GOLD, APRICOT, AMBER] = P.glow;
const LIGHT = P.light;
// The flowing band: soft stripes, one period per screen width, slid sideways
// forever — the visible "colour flow".
const FLOW = [`${P.base[0]}00`, P.flow, `${P.base[0]}00`, P.flow, `${P.base[0]}00`, P.flow, `${P.base[0]}00`];
const FLOW_MS = 9000; // one screen width travelled

const DRIFT_MS = 9000; // glows: one full orbit
const PULSE_MS = 5200; // golden glow: one breath (brighten → soften)
const SHEEN_MS = 4500; // light sheen: one sweep + rest

export function useFlowClock(active) {
  const drift = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const flow = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (alive) setReduceMotion(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduceMotion(Boolean(v)));
    return () => { alive = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    if (!active || reduceMotion) return undefined;
    const loops = Animated.parallel([
      Animated.loop(Animated.timing(drift, { toValue: 1, duration: DRIFT_MS, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.timing(sheen, { toValue: 1, duration: SHEEN_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })),
      Animated.loop(Animated.timing(flow, { toValue: 1, duration: FLOW_MS, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])),
    ]);
    loops.start();
    return () => loops.stop();
  }, [active, reduceMotion, drift, sheen, pulse, flow]);

  return useMemo(() => ({ drift, sheen, pulse, flow }), [drift, sheen, pulse, flow]);
}

// Smooth closed loop over the clock (sine-like), with a phase shift.
const STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const orbit = (clock, a, phase = 0) =>
  clock.interpolate({ inputRange: STEPS, outputRange: STEPS.map((t) => a * Math.sin(2 * Math.PI * (t + phase))) });

// A soft round glow (radial fade to transparent).
function Glow({ id, size, color, opacity }) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.5" stopColor={color} stopOpacity={opacity * 0.5} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
}

function HomeFlowBackground({ clock, offsetY = 0, height, fieldHeight, fadeBottom = false, fadeHeight = 48, edgeLine = null, maroonGlow = false, style }) {
  const { width } = useWindowDimensions();
  const H = Math.max(fieldHeight || 0, height || 0, 1);
  const { drift, sheen, pulse, flow } = clock;

  // Opening: the warm field fades in from the cream page (once, on mount).
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    let anim;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((reduce) => {
        if (!alive) return;
        if (reduce) { appear.setValue(1); return; }
        anim = Animated.timing(appear, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true });
        anim.start();
      })
      .catch(() => appear.setValue(1));
    return () => { alive = false; anim?.stop(); };
  }, [appear]);

  // Glows, in field coordinates (0 = top of the Deliver to bar).
  const glows = useMemo(() => {
    const big = Math.round(width * 1.3);
    const mid = Math.round(width * 1.0);
    const small = Math.round(width * 0.75);
    return [
      { key: "champagne", size: big, color: CHAMPAGNE, opacity: 0.55, cx: width * 0.1, cy: H * 0.12, ax: width * 0.34, ay: H * 0.1, phase: 0 },
      { key: "apricot", size: mid, color: APRICOT, opacity: 0.5, cx: width * 0.92, cy: H * 0.32, ax: width * 0.32, ay: H * 0.1, phase: 0.3 },
      { key: "amber", size: mid, color: AMBER, opacity: 0.35, cx: width * 0.2, cy: H * 0.58, ax: width * 0.36, ay: H * 0.08, phase: 0.55 },
      { key: "gold", size: big, color: DEEP_GOLD, opacity: 0.35, cx: width * 0.85, cy: H * 0.8, ax: width * 0.3, ay: H * 0.07, phase: 0.8 },
      // Breathing golden glows: they brighten in turn while drifting across.
      { key: "aura1", size: big, color: LIGHT, opacity: 0.6, cx: width * 0.3, cy: H * 0.24, ax: width * 0.38, ay: H * 0.1, phase: 0.4, breathe: 1 },
      { key: "aura2", size: big, color: CHAMPAGNE, opacity: 0.5, cx: width * 0.72, cy: H * 0.62, ax: width * 0.36, ay: H * 0.1, phase: 0.9, breathe: -1 },
      // Optional: one faint rose-maroon glow drifting near the top-left (warmth, not colour).
      ...(maroonGlow ? [{ key: "maroon", size: mid, color: "#B5655F", opacity: 0.16, cx: width * 0.08, cy: H * 0.1, ax: width * 0.22, ay: H * 0.06, phase: 0.15 }] : []),
    ];
  }, [width, H, maroonGlow]);

  // Diagonal light sheen: sweeps across in the first half of its cycle, then rests off screen.
  const sheenW = Math.round(width * 0.55);
  const sheenX = sheen.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-sheenW * 1.6, width + sheenW, width + sheenW] });

  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.window, { height }, style, { opacity: appear }]}>
      <View style={[styles.field, { height: H, top: -offsetY }]}>
        <LinearGradient colors={BASE} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />

        {/* Flowing gold/cream band: three screens wide, one stripe period per
            screen width, slid left by one width and repeated (seamless). */}
        <Animated.View
          renderToHardwareTextureAndroid
          style={[styles.flow, {
            width: width * 3,
            height: H,
            opacity: 0.45,
            transform: [{ translateX: flow.interpolate({ inputRange: [0, 1], outputRange: [0, -width] }) }],
          }]}
        >
          <LinearGradient colors={FLOW} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} />
        </Animated.View>

        {glows.map((g) => (
          <Animated.View
            key={g.key}
            renderToHardwareTextureAndroid
            shouldRasterizeIOS
            style={[styles.abs, {
              left: g.cx - g.size / 2,
              top: g.cy - g.size / 2,
              ...(g.breathe && pulse
                ? { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: g.breathe > 0 ? [0.2, 1] : [1, 0.2] }) }
                : null),
              transform: [
                { translateX: orbit(drift, g.ax, g.phase) },
                { translateY: orbit(drift, g.ay, g.phase + 0.25) },
                { scale: drift.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 1.12, 1, 0.92, 1] }) },
              ],
            }]}
          >
            <Glow id={`hfb-${g.key}`} size={g.size} color={g.color} opacity={g.opacity} />
          </Animated.View>
        ))}

        <Animated.View
          renderToHardwareTextureAndroid
          style={[styles.sheen, { width: sheenW, height: H * 1.4, top: -H * 0.2, transform: [{ translateX: sheenX }, { rotate: "18deg" }] }]}
        >
          <LinearGradient
            colors={[`${LIGHT}00`, `${LIGHT}70`, `${LIGHT}00`]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>

      {edgeLine ? (
        // Clean finished edge: the field ends on a thin solid line (no fade).
        <View style={[styles.edgeLine, { backgroundColor: edgeLine }]} />
      ) : null}
      {fadeBottom ? (
        <LinearGradient colors={[`${PAGE}00`, PAGE]} style={[styles.fade, { height: fadeHeight }]} pointerEvents="none" />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden" },
  field: { position: "absolute", left: 0, right: 0 },
  abs: { position: "absolute" },
  sheen: { position: "absolute", left: 0 },
  flow: { position: "absolute", left: 0, top: 0 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 48 },
  edgeLine: { position: "absolute", left: 0, right: 0, bottom: 0, height: 1 },
});

export default memo(HomeFlowBackground);
