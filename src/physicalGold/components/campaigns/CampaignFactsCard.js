import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DRAW_TIME_LABEL, TEXT, UI, eligibilityModeLabel, formatDateTime, formatDrawTime } from "./campaignUi";
import MiniWheelIcon from "./MiniWheelIcon";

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
  drawType,
  availabilityMessage,
  sponsorName,
  sponsorDetails,
}) {
  const mode = eligibilityModeLabel(eligibilityMode);
  const period =
    opensAt && closesAt
      ? `${formatDateTime(opensAt)} – ${sameDay(opensAt, closesAt) ? timeOnly(closesAt) : formatDateTime(closesAt)}`
      : formatDateTime(opensAt || closesAt);
  // Draw time first and highlighted: it's what entrants look for.
  const drawTime = formatDrawTime(drawAt);
  const rows = [
    drawTime ? { label: DRAW_TIME_LABEL, value: drawTime, sub: drawType, strong: true, icon: "time-outline" } : null,
    { label: "Purchase window", value: period },
    minGrams != null
      ? {
          label: "Minimum purchase",
          value: `${minGrams} ${Number(minGrams) === 1 ? "gram" : "grams"}${mode ? ` · ${mode}` : ""}`,
        }
      : null,
    winners != null ? { label: "Winners", value: String(winners) } : null,
  ].filter(Boolean);

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <MiniWheelIcon size={26} />
        <Text style={styles.heading}>At a glance</Text>
      </View>

      <View style={styles.panel}>
        {rows.map((r, i) => (
          <View key={r.label} style={[styles.row, i > 0 && styles.rowBorder]}>
            <View style={styles.labelWrap}>
              {r.icon ? <Ionicons name={r.icon} size={14} color={UI.gold} /> : null}
              <Text style={[styles.label, r.strong && styles.labelStrong]}>{r.label}</Text>
            </View>
            <View style={styles.valueWrap}>
              <Text style={[styles.value, r.strong && styles.valueStrong]}>{r.value}</Text>
              {r.sub ? <Text style={styles.valueSub}>{r.sub}</Text> : null}
            </View>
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
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  heading: TEXT.title,
  valueWrap: { flex: 1, minWidth: 0 },
  valueSub: { marginTop: 2, fontSize: 12, color: UI.muted, textAlign: "right" },
  panel: { borderRadius: 12, paddingHorizontal: 14, backgroundColor: UI.soft },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.line },
  labelWrap: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0 },
  label: { flexShrink: 0, fontSize: 13, color: UI.muted },
  labelStrong: { color: UI.ink, fontWeight: "600" },
  valueStrong: { color: UI.green, fontWeight: "700" },
  value: {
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
