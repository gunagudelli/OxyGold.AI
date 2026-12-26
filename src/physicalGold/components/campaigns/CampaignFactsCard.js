import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TEXT, UI, eligibilityModeLabel, formatDateTime } from "./campaignUi";

const timeOnly = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};
const sameDay = (a, b) => {
  const x = new Date(a);
  const y = new Date(b);
  return !Number.isNaN(x.getTime()) && x.toDateString() === y.toDateString();
};

// Key campaign facts as compact label–value rows in one soft panel,
// plus the server's availability note and the sponsor.
function CampaignFactsCard({
  opensAt,
  closesAt,
  minGrams,
  eligibilityMode,
  winners,
  drawAt,
  availabilityMessage,
  sponsorName,
  sponsorDetails,
}) {
  const mode = eligibilityModeLabel(eligibilityMode);
  const period =
    opensAt && closesAt
      ? `${formatDateTime(opensAt)} – ${sameDay(opensAt, closesAt) ? timeOnly(closesAt) : formatDateTime(closesAt)}`
      : formatDateTime(opensAt || closesAt);
  const rows = [
    { label: "Purchase window", value: period },
    minGrams != null
      ? {
          label: "Minimum purchase",
          value: `${minGrams} ${Number(minGrams) === 1 ? "gram" : "grams"}${mode ? ` · ${mode}` : ""}`,
        }
      : null,
    winners != null ? { label: "Winners", value: String(winners) } : null,
    drawAt ? { label: "Draw", value: `${formatDateTime(drawAt)} IST` } : null,
  ].filter(Boolean);

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>At a glance</Text>

      <View style={styles.panel}>
        {rows.map((r, i) => (
          <View key={r.label} style={[styles.row, i > 0 && styles.rowBorder]}>
            <Text style={styles.label}>{r.label}</Text>
            <Text style={styles.value}>{r.value}</Text>
          </View>
        ))}
      </View>

      {availabilityMessage ? (
        <View style={styles.note}>
          <Ionicons
            name="information-circle-outline"
            size={15}
            color={UI.gold}
          />
          <Text style={styles.noteText}>{availabilityMessage}</Text>
        </View>
      ) : null}

      {sponsorName ? (
        <Text style={styles.sponsor} numberOfLines={2}>
          Sponsored by OXYGOLD.AI
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  heading: TEXT.title,
  panel: { borderRadius: 12, paddingHorizontal: 14, backgroundColor: UI.soft },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.line },
  label: { flexShrink: 0, fontSize: 13, color: UI.muted },
  value: {
    flex: 1,
    textAlign: "right",
    fontSize: 13,
    fontWeight: "600",
    color: UI.ink,
    lineHeight: 18,
  },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: UI.body },
  sponsor: { fontSize: 12, color: UI.muted },
  sponsorName: { fontWeight: "600", color: UI.body },
});

export default memo(CampaignFactsCard);
