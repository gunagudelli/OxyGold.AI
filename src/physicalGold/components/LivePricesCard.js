import * as pgTheme from "../theme";
import React, { memo, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

// Plain white so it reads apart from the champagne Lucky Draw banner below it.
const GOLD_GRADIENT = [pgTheme.colors.bg, pgTheme.colors.bg];
const MUTED_ON_GOLD = "#5E5142";

// Metal names in the "Our Price Today" rates — gold for gold, silver for silver.
const GOLD_LABEL = pgTheme.colors.goldDeep;
const SILVER_LABEL = pgTheme.colors.silverInk;

const Placeholder = ({ width, height, borderRadius = 8, style }) => (
  <View style={[{ width, height, borderRadius, backgroundColor: pgTheme.colors.bgSubtle }, style]} />
);

const formatTimeAgo = (ts) => {
  if (!ts) return "";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin > 1 ? "s" : ""} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr > 1 ? "s" : ""} ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay > 1 ? "s" : ""} ago`;
};

// ─── Rate column — one karat/metal cell inside the live-rates card ────────────
const RateColumn = memo(({ label, rate, decimals, labelColor, dotColor }) => {
  // Re-render every 30s purely so "X mins ago" keeps advancing even when no
  // new price has come in — otherwise it'd freeze at whatever it read on
  // the render that set it.
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (rate.changedAt == null) return;
    const t = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [rate.changedAt]);

  return (
    <View style={styles.rateBlock}>
      <View style={styles.rateLabelRow}>
        <View style={[styles.rateDot, { backgroundColor: dotColor }]} />
        <Text style={[styles.rateLabel, labelColor && { color: labelColor }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.rateValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        ₹
        {Number(rate.price || 0).toLocaleString("en-IN", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}
        <Text style={styles.rateUnit}>/gm</Text>
      </Text>
      {rate.direction ? (
        <View
          style={[
            styles.rateChangeRow,
            { backgroundColor: rate.direction === "up" ? pgTheme.colors.successTint : pgTheme.colors.dangerTint },
          ]}
        >
          <Ionicons
            name={rate.direction === "up" ? "trending-up" : "trending-down"}
            size={11}
            color={rate.direction === "up" ? pgTheme.colors.successDark : pgTheme.colors.danger}
          />
          <Text style={[styles.rateChangeText, { color: rate.direction === "up" ? pgTheme.colors.successDark : pgTheme.colors.danger }]}>
            {rate.direction === "up" ? "+" : ""}
            {rate.changePct.toFixed(2)}%
          </Text>
        </View>
      ) : null}
      {rate.changeAmount != null && rate.changedAt != null && (
        <Text style={styles.rateChangeMeta} numberOfLines={1}>
          {rate.direction === "up" ? "+" : "-"}₹{rate.changeAmount.toLocaleString("en-IN")} ·{" "}
          {formatTimeAgo(rate.changedAt)}
        </Text>
      )}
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
          <Ionicons name="sparkles" size={13} color={pgTheme.colors.success} />
          <Text accessibilityRole="header" style={styles.dashTitle}>Live Prices</Text>
        </View>
        <View style={styles.dashTitleRow}>
          <Text style={styles.dashUpdated}>
            {ratesUpdatedAt
              ? `Updated ${new Date(ratesUpdatedAt).toLocaleTimeString("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                })}`
              : ratesUnavailable ? "Unavailable" : "Updating…"}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={MUTED_ON_GOLD} />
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
            {i > 0 && <View style={styles.rateDivider} />}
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
    paddingVertical: pgTheme.space.xs,
    paddingHorizontal: pgTheme.space.xs,
  },
  rateLabelRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  rateDot: { width: 7, height: 7, borderRadius: 4 },
  rateLabel: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700", color: MUTED_ON_GOLD, letterSpacing: 0.2 },
  rateValue: { fontSize: pgTheme.type.title.fontSize, fontWeight: "700", color: pgTheme.colors.text, fontVariant: ["tabular-nums"], marginTop: pgTheme.space.xs },
  rateUnit: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500", color: MUTED_ON_GOLD },
  rateChangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: pgTheme.radius.sm,
  },
  rateChangeText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700" },
  rateChangeMeta: { fontSize: pgTheme.type.caption.fontSize, color: MUTED_ON_GOLD, marginTop: 2 },
  dashWrap: { paddingHorizontal: pgTheme.layout.gutter, paddingTop: pgTheme.space.xs },
  dashTouch: {
    borderRadius: pgTheme.radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: pgTheme.colors.cardBorder,
  },
  dashCard: {
    padding: pgTheme.space.md,
    gap: pgTheme.space.sm,
  },
  dashHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: pgTheme.space.xs },
  dashTitleRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  dashTitle: { fontSize: pgTheme.type.label.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  dashUpdated: { fontSize: pgTheme.type.caption.fontSize, color: MUTED_ON_GOLD },
  ratesRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingTop: pgTheme.space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.primaryBorder,
  },
  unavailableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    paddingTop: pgTheme.space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.divider,
  },
  unavailableText: { flex: 1, fontSize: pgTheme.type.small.fontSize, color: MUTED_ON_GOLD },
  rateDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
    backgroundColor: pgTheme.colors.primaryBorder,
    marginVertical: pgTheme.space.xs,
  },
});

export default LivePricesCard;
