import * as pgTheme from "../theme";
import React, { memo, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Polyline } from "react-native-svg";

// Premium light card: warm cream gradient, thin gold border.
// Soft see-through card: the champagne background shows through (no box look).
const CARD_GRADIENT = ["rgba(255,253,247,0.78)", "rgba(255,249,238,0.52)"];
const CARD_EDGE = "rgba(255,255,255,0.75)"; // faint light edge instead of a gold border
const MUTED_ON_GOLD = "#5E5142";
// Large system font sizes grow the text up to 1.3×; the prices also shrink to fit.
const MAX_FONT = 1.3;

// Metal names in the rates — gold for gold, silver for silver.
const GOLD_LABEL = pgTheme.colors.goldDeep;
const SILVER_LABEL = pgTheme.colors.silverInk;

const Placeholder = ({ width, height, borderRadius = 8, style }) => (
  <View style={[{ width, height, borderRadius, backgroundColor: pgTheme.colors.bgSubtle }, style]} />
);

// Opening: one soft gold shine sweeps across the card (once, after it appears).
const SHINE_DELAY_MS = 650;
const SHINE_MS = 1100;
const Shine = memo(({ width }) => {
  const x = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!width) return undefined;
    let alive = true;
    let anim;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((reduce) => {
        if (!alive) return;
        if (reduce) { setDone(true); return; }
        anim = Animated.timing(x, { toValue: 1, duration: SHINE_MS, delay: SHINE_DELAY_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
        anim.start(({ finished }) => { if (finished && alive) setDone(true); });
      })
      .catch(() => setDone(true));
    return () => { alive = false; anim?.stop(); };
  }, [width, x]);
  if (!width || done) return null;
  const band = Math.round(width * 0.35);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-band * 1.5, width + band * 0.5] });
  return (
    <Animated.View pointerEvents="none" style={[styles.shine, { width: band, transform: [{ translateX }, { skewX: "-20deg" }] }]}>
      <LinearGradient
        colors={["rgba(255,236,180,0)", "rgba(255,240,200,0.75)", "rgba(255,236,180,0)"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
});

// Faint rising line in the corner (decoration only).
const TrendDecor = memo(() => (
  <View pointerEvents="none" style={styles.trend}>
    <Svg width={44} height={21} viewBox="0 0 64 30" accessible={false}>
      <Polyline points="2,26 16,20 26,23 40,12 50,15 62,3" fill="none" stroke="#D9A93F" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.3} />
      <Path d="M56 3 H62 V9" fill="none" stroke="#D9A93F" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.3} />
    </Svg>
  </View>
));

// ─── Rate column — one karat/metal cell inside the live-rates card ────────────
// Centred: metal name, price, and the day's change in a small pill.
const RateColumn = memo(({ label, rate, decimals, labelColor }) => {
  const up = rate.direction === "up";
  return (
    <View style={styles.rateBlock}>
      <View style={styles.rateText}>
        <Text maxFontSizeMultiplier={MAX_FONT} style={[styles.rateLabel, labelColor && { color: labelColor }]} numberOfLines={1}>
          {label}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT} style={styles.rateValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          ₹
          {Number(rate.price || 0).toLocaleString("en-IN", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })}
          <Text maxFontSizeMultiplier={MAX_FONT} style={styles.rateUnit}>/g</Text>
        </Text>
        {rate.direction ? (
          <View style={[styles.changePill, up ? styles.changeUp : styles.changeDown]}>
            <Text maxFontSizeMultiplier={MAX_FONT} style={[styles.rateChangeText, { color: up ? pgTheme.colors.successDark : pgTheme.colors.danger }]} numberOfLines={1}>
              {up ? "▲ " : "▼ "}
              {Math.abs(rate.changePct).toFixed(2)}%
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
});

const RATES = [
  { label: "Gold 24K", key: "gold", decimals: 0, color: GOLD_LABEL },
  { label: "Gold 22K", key: "gold22k", decimals: 0, color: GOLD_LABEL },
  { label: "Silver", key: "silver", decimals: 2, color: SILVER_LABEL },
];

const LivePricesCard = memo(({
  goldRate, gold22kRate, silverRate, ratesUpdatedAt, ratesUnavailable, onPress, shineOnOpen = false,
}) => {
  const [cardW, setCardW] = useState(0);
  const rates = { gold: goldRate, gold22k: gold22kRate, silver: silverRate };
  // Without onPress the card is display-only: no tap, no arrow.
  const Wrap = onPress ? TouchableOpacity : View;
  const wrapProps = onPress
    ? { accessibilityRole: "button", activeOpacity: 0.9, onPress, accessibilityLabel: "Live gold and silver prices — open all rates" }
    : { accessible: true, accessibilityLabel: "Live gold and silver prices" };
  return (
    <View style={styles.dashWrap}>
      <Wrap style={styles.dashTouch} {...wrapProps}>
        <LinearGradient
          colors={CARD_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.dashCard}
          onLayout={shineOnOpen ? (e) => { const w = Math.round(e.nativeEvent.layout.width); if (!cardW && w) setCardW(w); } : undefined}
        >
          <TrendDecor />
          {shineOnOpen ? <Shine width={cardW} /> : null}
          <View style={styles.dashHead}>
            <View style={styles.dashTitleRow}>
              <View style={styles.liveDot} />
              <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT} style={styles.dashTitle}>Live prices</Text>
            </View>
            <View style={styles.dashTitleRow}>
              <Text maxFontSizeMultiplier={MAX_FONT} style={styles.dashUpdated}>
                {ratesUpdatedAt
                  ? `${new Date(ratesUpdatedAt).toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}`
                  : ratesUnavailable ? "Unavailable" : "Updating…"}
              </Text>
              {onPress ? <Ionicons name="chevron-forward" size={13} color={pgTheme.colors.textMuted} /> : null}
            </View>
          </View>
          {ratesUnavailable && !goldRate.price && !gold22kRate.price && !silverRate.price ? (
            <View style={styles.unavailableRow}>
              <Ionicons name="cloud-offline-outline" size={15} color={MUTED_ON_GOLD} />
              <Text maxFontSizeMultiplier={MAX_FONT} style={styles.unavailableText}>Live rates are unavailable right now. Tap to view all rates.</Text>
            </View>
          ) : (
            <View style={styles.ratesRow}>
              {RATES.map((t, i) => {
                const rate = rates[t.key];
                return (
                  <React.Fragment key={t.label}>
                    {i > 0 ? <View style={styles.rateSeparator} /> : null}
                    {rate.price ? (
                      <RateColumn
                        label={t.label}
                        rate={rate}
                        decimals={t.decimals}
                        labelColor={t.color}
                      />
                    ) : ratesUnavailable || ratesUpdatedAt ? (
                      <View style={styles.rateBlock}>
                        <Text maxFontSizeMultiplier={MAX_FONT} style={styles.rateLabel}>{t.label}</Text>
                        <Text maxFontSizeMultiplier={MAX_FONT} style={styles.rateValue}>—</Text>
                      </View>
                    ) : (
                      <View style={{ flex: 1, gap: 6, alignItems: "center", paddingVertical: 6 }}>
                        <Placeholder width="60%" height={10} borderRadius={4} />
                        <Placeholder width="80%" height={16} borderRadius={4} />
                      </View>
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          )}
        </LinearGradient>
      </Wrap>
    </View>
  );
});

const styles = StyleSheet.create({
  rateBlock: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  rateText: { maxWidth: "100%", alignItems: "center" },
  // Faint gold hairline between the three prices, inset from top and bottom.
  rateSeparator: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
    marginVertical: 4,
    backgroundColor: "#E4D2A8",
  },
  rateLabel: { fontSize: 12, fontWeight: "500", color: pgTheme.colors.textMuted },
  rateValue: {
    fontSize: 16,
    fontWeight: "700",
    color: pgTheme.colors.text,
    fontVariant: ["tabular-nums"],
    marginTop: 0,
  },
  rateUnit: { fontSize: 11, fontWeight: "400", color: pgTheme.colors.textMuted },
  changePill: { marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8 },
  changeUp: { backgroundColor: pgTheme.colors.successTint },
  changeDown: { backgroundColor: pgTheme.colors.dangerTint },
  rateChangeText: { fontSize: 10.5, fontWeight: "600", fontVariant: ["tabular-nums"] },
  dashWrap: { paddingHorizontal: pgTheme.layout.gutter },
  // Thin gold border + a soft warm shadow.
  // No shadow (it would show through the see-through fill on Android).
  dashTouch: {
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: CARD_EDGE,
  },
  dashCard: {
    paddingHorizontal: pgTheme.space.sm + 2,
    paddingTop: pgTheme.space.sm - 1,
    paddingBottom: pgTheme.space.sm,
    gap: pgTheme.space.xs + 2,
    borderRadius: pgTheme.radius.lg - 1,
    overflow: "hidden",
  },
  trend: { position: "absolute", right: 6, bottom: 4 },
  shine: { position: "absolute", top: -10, bottom: -10, left: 0 },
  dashHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: pgTheme.space.xs, paddingHorizontal: 2 },
  dashTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: pgTheme.colors.success },
  dashTitle: { fontSize: 14, fontWeight: "700", color: pgTheme.colors.text },
  dashUpdated: { fontSize: 11, color: pgTheme.colors.textMuted, fontVariant: ["tabular-nums"] },
  ratesRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  unavailableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
  },
  unavailableText: { flex: 1, fontSize: pgTheme.type.small.fontSize, color: MUTED_ON_GOLD },
});

export default LivePricesCard;
