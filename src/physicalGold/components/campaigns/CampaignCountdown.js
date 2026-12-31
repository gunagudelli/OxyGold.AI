import React, { memo, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

function remaining(targetIso, now) {
  if (!targetIso) return null;
  const diff = Date.parse(targetIso) - now;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const total = Math.floor(diff / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const days = Math.floor(total / 86400);
  return [
    days > 0 ? { val: String(days), unit: "d" } : null,
    { val: pad(Math.floor((total % 86400) / 3600)), unit: "h" },
    { val: pad(Math.floor((total % 3600) / 60)), unit: "m" },
    { val: pad(total % 60), unit: "s" },
  ].filter(Boolean);
}

// Owns its own 1-second tick so only this small component re-renders,
// not the whole campaigns screen. Stops ticking once the target passes.
// offset = server time − phone time, so the countdown follows the server clock.
function CampaignCountdown({ target, label, fallback = null, offset = 0 }) {
  const [tick, setTick] = useState(() => Date.now());
  const now = tick + offset;
  const parts = remaining(target, now);
  const running = Boolean(parts);

  useEffect(() => {
    setTick(Date.now());
  }, [target, offset]);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running, target]);

  if (!parts) return fallback;

  // One horizontal line: "⏱ Closes in   02h 46m 12s".
  return (
    <View style={styles.wrap} accessibilityRole="timer" accessibilityLabel={`${label || ""} ${parts.map((p) => p.val + p.unit).join(" ")}`}>
      <Ionicons name="time-outline" size={16} color={GOLD_INK} />
      {label ? <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text> : null}
      <View style={styles.row}>
        {parts.map((p) => (
          <LinearGradient key={p.unit} colors={TILE_MAROON} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.tile}>
            <Text style={styles.val} maxFontSizeMultiplier={1.25}>
              {p.val}
              <Text style={styles.unit}>{p.unit}</Text>
            </Text>
          </LinearGradient>
        ))}
      </View>
    </View>
  );
}

// Bright gold countdown so it stands out: light gold strip, gold label, and
// each time part in a small maroon tile with white digits.
const GOLD_TINT = "#FFF6DF";
const GOLD_LINE = "#EBCB7E";
const GOLD_INK = "#8A5A00";
const TILE_MAROON = ["#9E3A35", "#7A2622"];

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 48,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: GOLD_TINT,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: GOLD_LINE,
  },
  label: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "700", color: GOLD_INK },
  row: { flexDirection: "row", alignItems: "center", gap: 5 },
  tile: {
    minWidth: 40,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#6E211E",
  },
  val: { fontSize: 16, fontWeight: "800", color: "#FFFFFF", fontVariant: ["tabular-nums"] },
  unit: { fontSize: 11, fontWeight: "700", color: "#F3D9B0" },
});

export default memo(CampaignCountdown);
