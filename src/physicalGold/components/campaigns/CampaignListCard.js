import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import { PressableScale } from "./motion";
import {
  STAGE_PRESENTATION,
  UI,
  campaignCustomerStage,
  campaignTypeLabel,
  cleanDescription,
  formatDateTime,
  toneColors,
} from "./campaignUi";

// What the customer can do next, per stage.
const ACTION = {
  ACTIVE: "Shop & Enter",
  UPCOMING: "View details",
  AWAITING_RESULTS: "View draw",
  COMPLETED: "View winners",
};

const STAGE_ICON = {
  ACTIVE: "time-outline",
  UPCOMING: "calendar-outline",
  AWAITING_RESULTS: "hourglass-outline",
  COMPLETED: "checkmark-done-outline",
};

function timeLeft(ms) {
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

// One calm line per stage: the single date that matters right now.
function stageLine(stage, c, now) {
  if (stage === "ACTIVE") {
    const end = Date.parse(c.purchaseEndsAt || "");
    if (Number.isFinite(end) && end > now) return `Closes in ${timeLeft(end - now)}`;
    return "Purchase window closing";
  }
  if (stage === "UPCOMING") return `Opens ${formatDateTime(c.purchaseStartsAt)}`;
  if (stage === "AWAITING_RESULTS") return "Purchase closed · Results coming soon";
  return c.purchaseEndsAt ? `Ended ${formatDateTime(c.purchaseEndsAt)}` : "Campaign ended";
}

// Compact, tappable summary of one campaign in the list (GET /campaigns).
function CampaignListCard({ campaign: c, now, onOpen }) {
  const stage = campaignCustomerStage(c);
  const pres = STAGE_PRESENTATION[stage] || STAGE_PRESENTATION.COMPLETED;
  const tc = toneColors(pres.tone);
  const type = campaignTypeLabel(c.campaignType);
  const name = c.name || c.campaignName || "Campaign";
  const desc = cleanDescription(c.description).split("\n")[0];
  const banner = c.primaryBanner?.url ? resolveImageUrl(c.primaryBanner.url) : null;
  const active = stage === "ACTIVE";

  return (
    <PressableScale
      style={styles.card}
      scaleTo={0.985}
      onPress={() => onOpen(c)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${pres.label}. ${ACTION[stage]}`}
    >
      {/* Banner full width on top (whole artwork, never cropped), text below. */}
      <View style={styles.banner}>
        {banner
          ? <ProductImage uri={banner} style={styles.bannerImg} />
          : <Ionicons name="gift-outline" size={30} color={UI.gold} />}
      </View>
      <View style={styles.body}>
        <View style={styles.info}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: tc.fg }]} />
            <Text style={[styles.status, { color: tc.fg }]} numberOfLines={1}>{pres.label}</Text>
            {type ? <Text style={styles.type} numberOfLines={1}>· {type}</Text> : null}
          </View>
          <Text style={styles.name} numberOfLines={2}>{name}</Text>
          {desc ? <Text style={styles.desc} numberOfLines={1}>{desc}</Text> : null}
        </View>

        <View style={styles.foot}>
          <Ionicons name={STAGE_ICON[stage]} size={13} color={active ? UI.live : UI.muted} />
          <Text style={[styles.when, active && styles.whenActive]} numberOfLines={1}>{stageLine(stage, c, now)}</Text>
          <View style={[styles.action, active && styles.actionPrimary]}>
            <Text style={[styles.actionText, active && styles.actionTextPrimary]}>{ACTION[stage]}</Text>
            <Ionicons name="chevron-forward" size={13} color={active ? "#FFFFFF" : UI.brown} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  // Campaign banners are 2:1 (e.g. 1600×800); "contain" keeps any other shape whole.
  banner: {
    width: "100%",
    aspectRatio: 2,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerImg: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  body: { padding: 12, gap: 10 },
  info: { minWidth: 0, gap: 2 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  status: { fontSize: 11, fontWeight: "600", flexShrink: 0 },
  type: { fontSize: 11, color: UI.muted, flexShrink: 1 },
  name: { fontSize: 16, fontWeight: "600", lineHeight: 20, color: UI.ink },
  desc: { fontSize: 12, color: UI.muted },
  foot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: UI.line,
  },
  when: { flex: 1, minWidth: 0, fontSize: 12, color: UI.body },
  whenActive: { color: UI.live, fontWeight: "600" },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 10,
    paddingRight: 6,
    height: 28,
    borderRadius: 8,
    backgroundColor: UI.goldSoft,
  },
  actionPrimary: { backgroundColor: UI.green },
  actionText: { fontSize: 12, fontWeight: "600", color: UI.brown },
  actionTextPrimary: { color: "#FFFFFF" },
});

export default memo(CampaignListCard);
