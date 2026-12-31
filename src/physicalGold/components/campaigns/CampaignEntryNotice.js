import React, { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getOrderDetails } from "../../api/physicalGoldApi";
import { claimEntryNotice, confirmedCampaign } from "./campaignEntry";
import { FadeInView, PressableScale } from "./motion";
import { UI } from "./campaignUi";

// After a successful payment, confirm whether this order created a lucky draw
// entry (website PaymentStatus flow). Shows the "entry confirmed" popup once per order.
export function useCampaignEntry(orderId, enabled = true) {
  return useCampaignEntryResult(orderId, enabled).entry;
}

// Same check, plus `checked` (true once the order has been read). With
// { alert: false } the screen shows its own confirmation instead of the Alert;
// the entry is still marked as announced for this order.
export function useCampaignEntryResult(orderId, enabled = true, { alert = true } = {}) {
  const [entry, setEntry] = useState(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!enabled || !orderId) return undefined;
    let cancelled = false;
    setEntry(null);
    setChecked(false);
    (async () => {
      const result = await confirmedCampaign(orderId, getOrderDetails, () => cancelled);
      if (cancelled) return;
      setChecked(true);
      if (!result || result.status === "ALREADY_ELIGIBLE") return;
      setEntry(result);
      if (await claimEntryNotice(orderId, result)) {
        if (cancelled || !alert) return;
        Alert.alert(
          "Lucky draw entry confirmed",
          `You have qualified for ${result.campaignName || "this campaign"}. Your entry is confirmed for this draw.`,
          [{ text: "Got it" }],
        );
      }
    })();
    return () => { cancelled = true; };
  }, [orderId, enabled, alert]);
  return { entry, checked };
}

const COPY = {
  ELIGIBLE: {
    icon: "sparkles",
    title: "Lucky draw entry confirmed",
    text: (name) => `You have qualified for ${name}. Your entry is confirmed for this draw.`,
    tone: "gold",
  },
  IN_PROGRESS: {
    icon: "trending-up",
    title: "Counting toward the lucky draw",
    text: (name) => `Your eligible items count toward ${name}. Reach the minimum weight before this draw closes to qualify.`,
    tone: "amber",
  },
  PENDING_PAYMENT: {
    icon: "time-outline",
    title: "Entry awaiting verification",
    text: () => "Campaign entry is awaiting payment verification.",
    tone: "amber",
  },
};

export default function CampaignEntryNotice({ entry, onPress, style }) {
  const copy = entry ? COPY[entry.status] : null;
  if (!copy) return null;
  const gold = copy.tone === "gold";
  return (
    <FadeInView style={style}>
      <PressableScale
        style={[styles.card, gold ? styles.cardGold : styles.cardAmber]}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : undefined}
      >
        <View style={[styles.icon, gold ? styles.iconGold : styles.iconAmber]}>
          <Ionicons name={copy.icon} size={18} color={gold ? "#FFFFFF" : UI.gold} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.text}>{copy.text(entry.campaignName || "this campaign")}</Text>
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={16} color={UI.brown} /> : null}
      </PressableScale>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  cardGold: { backgroundColor: UI.cream, borderColor: UI.creamLine },
  cardAmber: { backgroundColor: UI.cream, borderColor: UI.line },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  iconGold: { backgroundColor: UI.goldBright },
  iconAmber: { backgroundColor: UI.goldSoft },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: "600", color: UI.ink },
  text: { fontSize: 12, lineHeight: 17, color: UI.body },
});
