import * as pgTheme from "../theme";
import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

// Plain white so it reads apart from the champagne Lucky Draw banner below it.
const CARD_CREAM = "#FCF7EE"; // very light cream inside the card
const GOLD_GRADIENT = [CARD_CREAM, CARD_CREAM];
const MUTED_ON_GOLD = "#5E5142";

// Metal names in the "Our Price Today" rates — gold for gold, silver for silver.
const GOLD_LABEL = pgTheme.colors.goldDeep;
const SILVER_LABEL = pgTheme.colors.silverInk;

const Placeholder = ({ width, height, borderRadius = 8, style }) => (
  <View style={[{ width, height, borderRadius, backgroundColor: pgTheme.colors.bgSubtle }, style]} />
);

// ─── Rate column — one karat/metal cell inside the live-rates card ────────────
// Centred: metal name, price, and the day's change as plain coloured text.
const RateColumn = memo(({ label, rate, decimals, labelColor, dotColor }) => {
  const up = rate.direction === "up";
  const changeColor = up ? pgTheme.colors.successDark : pgTheme.colors.danger;
  return (
    <View style={styles.rateBlock}>
      <Text style={[styles.rateLabel, labelColor && { color: labelColor }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.rateValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        ₹
        {Number(rate.price || 0).toLocaleString("en-IN", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}
        <Text style={styles.rateUnit}>/g</Text>
      </Text>
      {rate.direction ? (
        <Text style={[styles.rateChangeText, { color: changeColor }]} numberOfLines={1}>
          {up ? "▲ " : "▼ "}
          {Math.abs(rate.changePct).toFixed(2)}%
        </Text>
      ) : null}
    </View>
  );
});

const LivePricesCard = memo(({
  goldRate, gold22kRate, silverRate, ratesUpdatedAt, ratesUnavailable, onPress,
}) => (
  <View style={styles.dashWrap}>
    <TouchableOpacity accessibilityRole="button"
      style={styles.dashTouch}
      activeOpacity={0.9}
      onPress={onPress}
      accessibilityLabel="Live gold and silver prices — open all rates"
    >
     <LinearGradient colors={GOLD_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dashCard}>
      <View style={styles.dashHead}>
        <View style={styles.dashTitleRow}>
          <View style={styles.liveDot} />
          <Text accessibilityRole="header" style={styles.dashTitle}>Live prices</Text>
        </View>
        <View style={styles.dashTitleRow}>
          <Text style={styles.dashUpdated}>
            {ratesUpdatedAt
              ? `${new Date(ratesUpdatedAt).toLocaleTimeString("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                })}`
              : ratesUnavailable ? "Unavailable" : "Updating…"}
          </Text>
          <Ionicons name="chevron-forward" size={13} color={pgTheme.colors.textMuted} />
        </View>
      </View>
      {ratesUnavailable && !goldRate.price && !gold22kRate.price && !silverRate.price ? (
        <View style={styles.unavailableRow}>
          <Ionicons name="cloud-offline-outline" size={15} color={MUTED_ON_GOLD} />
          <Text style={styles.unavailableText}>Live rates are unavailable right now. Tap to view all rates.</Text>
        </View>
      ) : (
      <View style={styles.ratesRow}>
        {[
          { label: "Gold 24K", rate: goldRate, decimals: 0, color: GOLD_LABEL, dot: pgTheme.colors.metallicGold },
          { label: "Gold 22K", rate: gold22kRate, decimals: 0, color: GOLD_LABEL, dot: pgTheme.colors.metallicGold },
          { label: "Silver", rate: silverRate, decimals: 2, color: SILVER_LABEL, dot: pgTheme.colors.silver },
        ].map((t, i) => (
          <React.Fragment key={t.label}>
            {i > 0 ? <View style={styles.rateSeparator} /> : null}
            {t.rate.price ? (
              <RateColumn
                label={t.label}
                rate={t.rate}
                decimals={t.decimals}
                labelColor={t.color}
                dotColor={t.dot}
              />
            ) : ratesUnavailable || ratesUpdatedAt ? (
              <View style={styles.rateBlock}>
                <Text style={styles.rateLabel}>{t.label}</Text>
                <Text style={styles.rateValue}>—</Text>
              </View>
            ) : (
              <View style={{ flex: 1, gap: 6, alignItems: "center", paddingVertical: 6 }}>
                <Placeholder width="60%" height={10} borderRadius={4} />
                <Placeholder width="80%" height={16} borderRadius={4} />
              </View>
            )}
          </React.Fragment>
        ))}
      </View>
      )}
     </LinearGradient>
    </TouchableOpacity>
  </View>
));

const styles = StyleSheet.create({
  rateBlock: {
    flex: 1,
    alignItems: "center",
    minWidth: 0,
    paddingVertical: 2,
  },
  // Faint hairline between the three prices, inset from top and bottom.
  rateSeparator: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
    marginVertical: 6,
    backgroundColor: pgTheme.colors.border,
  },
  rateLabel: { fontSize: 12, fontWeight: "500", color: pgTheme.colors.textMuted },
  rateValue: {
    fontSize: 16,
    fontWeight: "600",
    color: pgTheme.colors.text,
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  rateUnit: { fontSize: 11, fontWeight: "400", color: pgTheme.colors.textMuted },
  rateChangeText: { fontSize: 11, fontWeight: "500", marginTop: 2, fontVariant: ["tabular-nums"] },
  dashWrap: { paddingHorizontal: pgTheme.layout.gutter, paddingTop: pgTheme.space.xs },
  // Borderless light-cream card with the soft shadow the other cards use (no box lines).
  dashTouch: {
    borderRadius: pgTheme.radius.lg,
    backgroundColor: CARD_CREAM,
    ...pgTheme.shadow.card,
  },
  dashCard: {
    paddingHorizontal: pgTheme.space.md,
    paddingTop: pgTheme.space.sm,
    paddingBottom: pgTheme.space.sm + 2,
    gap: pgTheme.space.sm,
    borderRadius: pgTheme.radius.lg,
  },
  dashHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: pgTheme.space.xs },
  dashTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: pgTheme.colors.success },
  dashTitle: { fontSize: 13, fontWeight: "600", color: pgTheme.colors.text },
  dashUpdated: { fontSize: 11, color: pgTheme.colors.textMuted, fontVariant: ["tabular-nums"] },
  // The three prices side by side, separated by space only (no grid lines).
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
