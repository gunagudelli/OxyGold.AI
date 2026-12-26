import React, { memo, useEffect, useRef } from "react";
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";
import { useReduceMotion } from "./luckyFx";
import useAppActive from "../../hooks/useAppActive";
import { formatDateTime } from "./campaignUi";

// "Results pending" state of the campaign draw view: deep emerald card with a
// golden hourglass and two slowly turning orbit rings carrying small gold
// particles. Native-driver rotation only; paused when the screen is not focused
// or the app is in the background, and still when Reduce motion is on.
// Display only: the official draw, wheel and winner reveal live elsewhere.

const GOLD = "#E9C46A";
const GOLD_SOFT = "rgba(233, 196, 106, 0.55)";
const CHAMPAGNE = "#F6E7C6";

function useSpin(duration, reverse, running) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!running) return undefined;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v, duration, running]);
  return v.interpolate({ inputRange: [0, 1], outputRange: reverse ? ["360deg", "0deg"] : ["0deg", "360deg"] });
}

// One tilted orbit ring with two particles; the whole ring turns slowly.
function Orbit({ size, tilt, spin, rx, ry }) {
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate: spin }] }]}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: `${tilt}deg` }] }}>
        <Ellipse cx={size / 2} cy={size / 2} rx={rx} ry={ry} stroke={GOLD_SOFT} strokeWidth={1.2} fill="none" />
        <Circle cx={size / 2 - rx} cy={size / 2} r={3} fill={GOLD} />
        <Circle cx={size / 2 + rx * 0.72} cy={size / 2 + ry * 0.69} r={2.2} fill={CHAMPAGNE} />
      </Svg>
    </Animated.View>
  );
}

function Hourglass({ w = 58, h = 84 }) {
  return (
    <Svg width={w} height={h} viewBox="0 0 58 84">
      <Defs>
        <SvgGradient id="hgGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE7A3" />
          <Stop offset="1" stopColor="#C9971F" />
        </SvgGradient>
      </Defs>
      <Rect x="4" y="2" width="50" height="6" rx="3" fill="url(#hgGold)" />
      <Rect x="4" y="76" width="50" height="6" rx="3" fill="url(#hgGold)" />
      {/* glass */}
      <Path d="M11 9 C11 28 26 34 26 42 C26 50 11 56 11 75 L47 75 C47 56 32 50 32 42 C32 34 47 28 47 9 Z" stroke="url(#hgGold)" strokeWidth={3} fill="none" strokeLinejoin="round" />
      {/* sand: a little left on top, a heap at the bottom */}
      <Path d="M20 22 L38 22 C36 28 31 31 29 34 C27 31 22 28 20 22 Z" fill={GOLD} opacity={0.9} />
      <Path d="M29 50 L29 60" stroke={GOLD} strokeWidth={1.5} opacity={0.8} />
      <Path d="M16 72 C20 64 25 60 29 60 C33 60 38 64 42 72 Z" fill={GOLD} />
    </Svg>
  );
}

function ResultsPendingCard({ entries, loading, drawAt, onRefresh }) {
  const focused = useIsFocused();
  const reduced = useReduceMotion();
  const appActive = useAppActive();
  const running = focused && appActive && !reduced;
  const spinA = useSpin(14000, false, running);
  const spinB = useSpin(20000, true, running);
  const G = 150;

  return (
    <View style={styles.card} accessibilityRole="summary" accessibilityLabel={`Results pending. ${entries ?? 0} verified participants.`}>
      <View style={styles.kickerRow}>
        <View style={styles.kickerDot} />
        <Text style={styles.kicker}>AWAITING RESULTS</Text>
      </View>

      <View style={[styles.graphic, { width: G, height: G * 0.8 }]}>
        <Orbit size={G} tilt={-18} spin={spinA} rx={G * 0.47} ry={G * 0.2} />
        <Orbit size={G} tilt={20} spin={spinB} rx={G * 0.42} ry={G * 0.17} />
        <Hourglass />
      </View>

      <Text style={styles.title}>Results pending</Text>
      <Text style={styles.sub}>Waiting for the official winner announcement.</Text>

      <View style={styles.countRow}>
        <Ionicons name="people-outline" size={16} color={GOLD} />
        <Text style={styles.count}>
          {loading && entries == null ? "…" : `${entries ?? 0} verified participant${Number(entries) === 1 ? "" : "s"}`}
        </Text>
      </View>

      <View style={styles.footRow}>
        <Text style={styles.foot}>Results refresh automatically</Text>
        <Text style={styles.foot}>·</Text>
        <TouchableOpacity onPress={onRefresh} disabled={loading} hitSlop={10} accessibilityRole="button" accessibilityLabel="Refresh results" style={styles.refresh}>
          {loading ? <ActivityIndicator size="small" color={GOLD} /> : null}
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>
      {drawAt ? <Text style={styles.drawTime}>Draw time · {formatDateTime(drawAt)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "center", gap: 8, paddingVertical: 20, paddingHorizontal: 18, borderRadius: 12, backgroundColor: "#103D30" },
  center: { alignItems: "center", justifyContent: "center" },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  kickerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: GOLD },
  kicker: { fontSize: 12, fontWeight: "600", letterSpacing: 1.2, color: GOLD },
  graphic: { alignItems: "center", justifyContent: "center", marginVertical: 2 },
  title: { fontSize: 24, fontWeight: "700", color: CHAMPAGNE, marginTop: 2 },
  sub: { fontSize: 14, lineHeight: 20, color: "rgba(255, 255, 255, 0.78)", textAlign: "center" },
  countRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  count: { fontSize: 15, fontWeight: "700", color: GOLD, fontVariant: ["tabular-nums"] },
  footRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  foot: { fontSize: 13, color: "rgba(255, 255, 255, 0.62)" },
  refresh: { flexDirection: "row", alignItems: "center", gap: 4 },
  refreshText: { fontSize: 13, fontWeight: "600", color: GOLD, textDecorationLine: "underline" },
  drawTime: { fontSize: 12, color: "rgba(255, 255, 255, 0.5)" },
});

export default memo(ResultsPendingCard);
