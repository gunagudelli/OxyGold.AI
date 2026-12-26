import React, { memo, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { UI } from "./campaignUi";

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
      <Ionicons name="time-outline" size={16} color={UI.gold} />
      {label ? <Text style={styles.label} numberOfLines={1}>{label}</Text> : null}
      <View style={styles.row}>
        {parts.map((p) => (
          <Text key={p.unit} style={styles.val}>
            {p.val}
            <Text style={styles.unit}>{p.unit}</Text>
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 12,
    backgroundColor: UI.soft,
  },
  label: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "600", color: UI.body },
  row: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  val: { fontSize: 18, fontWeight: "700", color: UI.brown, fontVariant: ["tabular-nums"] },
  unit: { fontSize: 12, fontWeight: "600", color: UI.muted },
});

export default memo(CampaignCountdown);
