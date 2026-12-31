import React, { memo, useCallback } from "react";
import { Linking, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import { PressableScale } from "./motion";
import {
  UI,
  formatDateTime,
  DRAW_TIME_LABEL,
  formatDrawTime,
  formatLongDate,
  rewardName,
  statusBadge,
  toneColors,
} from "./campaignUi";

const label = (v) => String(v || "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

// Names without spaces (e.g. "Test_Campaign_24_12") would break mid-word: keep them on one line.
const oneWord = (name) => !/\s/.test(String(name || "").trim());

function StatusPill({ status }) {
  if (!status) return null;
  const b = statusBadge(status);
  const tc = toneColors(b.tone);
  return (
    <View style={[styles.pill, { backgroundColor: tc.bg }]}>
      <Text style={[styles.pillText, { color: tc.fg }]} numberOfLines={1}>{b.label}</Text>
    </View>
  );
}

// Names joined by underscores ("Test_Campaign_24_12") get a zero-width break
// after each "_" so they wrap there instead of mid-word. Display only.
const wrapFriendly = (name) => String(name || "").replace(/_/g, "_​");

// Image | title (2 lines max) · date · status badge, stacked beside the image.
function CardHead({ banner, icon, title, meta, status }) {
  return (
    <View style={styles.head}>
      <View style={styles.thumb}>
        {banner?.url
          ? <ProductImage uri={resolveImageUrl(banner.url)} style={styles.thumbImg} />
          : <Ionicons name={icon} size={18} color={UI.gold} />}
      </View>
      <View style={styles.headText}>
        <Text style={styles.title} numberOfLines={2}>{wrapFriendly(title)}</Text>
        <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
        <StatusPill status={status} />
      </View>
    </View>
  );
}

function InfoLine({ icon, text, tone }) {
  return (
    <View style={styles.infoLine}>
      <Ionicons name={icon} size={14} color={tone === "alert" ? UI.buy : UI.gold} />
      <Text style={[styles.infoText, tone === "alert" && styles.infoAlert]}>{text}</Text>
    </View>
  );
}

// Thumbnail; a neutral image icon sits underneath so a missing, failed or still
// loading image never leaves an empty box.
function EntryThumb({ banner }) {
  const uri = banner?.url ? resolveImageUrl(banner.url) : null;
  return (
    <View style={styles.eThumb}>
      <Ionicons name="image-outline" size={16} color={UI.muted} />
      {uri ? <ProductImage uri={uri} style={styles.eThumbImg} /> : null}
    </View>
  );
}

// One lucky-draw participation (GET /campaigns/my-entries) as a plain list row.
// Tapping the row opens the draw; the copy icon shares the entry code (system
// sheet offers "Copy" — unchanged). Prize details live in My Prizes.
// drawAt: the draw's scheduled time from the campaign schedule (see entryDrawTime).
// campaignActive: the entry's campaign is still ACTIVE (daily draws continue), so
// an entry "awaiting results" is really waiting for its upcoming draw — shown as
// "Waiting for draw" so it isn't confused with the Awaiting tab. Display only.
export const EntryCard = memo(function EntryCard({ entry: e, drawAt, campaignActive = false, onViewDraw, onViewPrize }) {
  const drawTime = formatDrawTime(drawAt);
  const won = e.winningRank != null;
  const status = e.participationResult || e.drawStatus;
  const rawBadge = status ? statusBadge(status) : null;
  const badge = rawBadge && campaignActive && !won && rawBadge.label === "Awaiting results"
    ? { ...rawBadge, label: "Waiting for draw" }
    : rawBadge;
  const tone = won ? toneColors("won") : badge ? toneColors(badge.tone) : { fg: UI.muted, bg: UI.soft };
  const prizeName = e.publishedReward ? rewardName(e.publishedReward) : null;
  const share = useCallback(() => {
    if (e.entryCode) Share.share({ message: String(e.entryCode) }).catch(() => {});
  }, [e.entryCode]);
  return (
    <PressableScale
      style={styles.eRow}
      scaleTo={0.99}
      onPress={() => onViewDraw(e)}
      accessibilityRole="button"
      accessibilityLabel={`${e.campaignName || "Campaign"}, view draw details`}
    >
      <EntryThumb banner={e.banner} />
      <View style={styles.eBody}>
        <View style={styles.eTop}>
          <Text
            style={styles.eTitle}
            numberOfLines={oneWord(e.campaignName) ? 1 : 2}
            adjustsFontSizeToFit={oneWord(e.campaignName)}
            minimumFontScale={0.75}
          >
            {e.campaignName || "Campaign"}
          </Text>
          {badge || won ? (
            <View style={[styles.ePill, { backgroundColor: tone.bg }]}>
              <Text style={[styles.eStatus, { color: tone.fg }]} numberOfLines={1}>{won ? "Won" : badge.label}</Text>
            </View>
          ) : null}
        </View>
        {/* Scheduled draw date & time — same text as the campaign's "At a glance" */}
        <View style={styles.eDrawRow}>
          <Ionicons name="time-outline" size={13} color={UI.gold} importantForAccessibility="no" />
          <Text style={styles.eDrawLabel}>{DRAW_TIME_LABEL}</Text>
          <Text style={styles.eDrawTime} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {drawTime || (e.drawDate ? formatLongDate(e.drawDate) : "Date to be announced")}
          </Text>
        </View>
        {/* Entry code + copy */}
        <View style={styles.eMetaRow}>
          <Text style={styles.eMeta} numberOfLines={1}>Entry code</Text>
          <View style={styles.eCodeLine}>
            <Text style={styles.eCode} selectable numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {e.entryCode || "—"}
            </Text>
            {e.entryCode ? (
              <TouchableOpacity onPress={share} hitSlop={12} accessibilityRole="button" accessibilityLabel="Copy entry code">
                <Ionicons name="copy-outline" size={13} color={UI.muted} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
        {won ? (
          <View style={styles.eWinRow}>
            <Text style={styles.eWin} numberOfLines={1}>
              Rank #{e.winningRank}{prizeName ? ` · ${prizeName}` : ""}
            </Text>
            {onViewPrize ? (
              <Text style={styles.eWinLink} onPress={() => onViewPrize(e)} suppressHighlighting accessibilityRole="link">
                View prize ›
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
});

// One won prize (GET /campaigns/my-prizes): reward, status, claim window and delivery progress.
export const PrizeCard = memo(function PrizeCard({ prize: p, onOpen }) {
  const deliveryFuture = p.expectedDeliveryDate && new Date(p.expectedDeliveryDate).getTime() >= new Date().setHours(0, 0, 0, 0);
  const facts = [
    p.prizeCollectionType ? `Collection: ${label(p.prizeCollectionType)}` : null,
    p.deliveryPaymentStatus ? `Payment: ${label(p.deliveryPaymentStatus)}` : null,
  ].filter(Boolean);
  return (
    <View style={styles.card}>
      <CardHead
        banner={p.banner}
        icon="gift-outline"
        title={p.campaignName || "Campaign"}
        meta={`Rank #${p.winningRank} · ${p.drawDate ? formatLongDate(p.drawDate) : "—"}`}
        status={p.customerStatus}
      />

      <View style={styles.prizeBox}>
        <Ionicons name="trophy" size={16} color={UI.goldBright} />
        <View style={styles.flex}>
          <Text style={styles.rewardName} numberOfLines={2}>{p.rewardProductName}</Text>
          {p.rewardWeightGrams != null ? (
            <Text style={styles.prizeWeight}>{p.rewardWeightGrams}g × {p.rewardQuantity ?? 1}</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.infoList}>
        <InfoLine
          icon="calendar-outline"
          text={deliveryFuture ? `Delivery by ${formatLongDate(p.expectedDeliveryDate)}` : "Delivery or pickup is scheduled when you claim"}
        />
        {p.claimAvailable && p.claimDeadline ? (
          <InfoLine icon="time-outline" tone="alert" text={`Claim before ${formatDateTime(p.claimDeadline)}`} />
        ) : null}
        {facts.length ? <InfoLine icon="information-circle-outline" text={facts.join("  ·  ")} /> : null}
        {p.nextAction ? <InfoLine icon="arrow-redo-outline" text={p.nextAction} /> : null}
        {p.trackingNumber ? (
          <View style={styles.infoLine}>
            <Ionicons name="navigate-outline" size={14} color={UI.gold} />
            <Text style={styles.infoText}>Tracking: {p.trackingNumber}</Text>
            {p.trackingUrl ? (
              <TouchableOpacity onPress={() => Linking.openURL(p.trackingUrl).catch(() => {})} hitSlop={8}>
                <Text style={styles.trackLink}>Track</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>

      {p.claimAvailable ? (
        <PressableScale style={styles.primaryBtn} onPress={() => onOpen(p)} accessibilityRole="button">
          <Ionicons name="gift-outline" size={15} color="#FFFFFF" />
          <Text style={styles.primaryText}>Claim Prize</Text>
        </PressableScale>
      ) : (
        <View style={styles.footer}>
          <PressableScale style={styles.linkBtn} onPress={() => onOpen(p)} accessibilityRole="button">
            <Text style={styles.linkText}>View delivery status</Text>
            <Ionicons name="chevron-forward" size={13} color={UI.brown} />
          </PressableScale>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: {
    padding: 12,
    gap: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    backgroundColor: "#FFFFFF",
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  thumb: { width: 84, height: 46, borderRadius: 8, overflow: "hidden", backgroundColor: UI.soft, alignItems: "center", justifyContent: "center" },
  thumbImg: { width: 84, height: 46 },
  headText: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 16, fontWeight: "600", color: UI.ink, lineHeight: 20 },
  meta: { fontSize: 12, color: UI.muted },
  pill: { alignSelf: "flex-start", marginTop: 2, maxWidth: 160, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "600" },


  infoList: { gap: 8 },
  infoLine: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  infoText: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 17, color: UI.body },
  infoAlert: { color: UI.buy, fontWeight: "600" },
  trackLink: { fontSize: 12, fontWeight: "600", color: UI.brown, textDecorationLine: "underline" },

  rewardName: { fontSize: 13, fontWeight: "600", color: UI.ink, lineHeight: 18 },

  prizeBox: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: UI.cream, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  prizeWeight: { fontSize: 12, fontWeight: "600", color: "#7A5410", marginTop: 1 },

  footer: { flexDirection: "row", justifyContent: "flex-end", marginTop: -6, marginBottom: -4 },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 2, paddingLeft: 8 },
  linkText: { fontSize: 13, fontWeight: "600", color: UI.brown },
  primaryBtn: { flexDirection: "row", gap: 6, height: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: UI.green },
  primaryText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  // My Entries (plain list row)
  eRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 14, backgroundColor: "#FFFFFF" },
  eThumb: { width: 64, height: 40, marginTop: 2, borderRadius: 8, overflow: "hidden", backgroundColor: UI.soft, alignItems: "center", justifyContent: "center" },
  eThumbImg: { position: "absolute", top: 0, left: 0, width: 64, height: 40 },
  eBody: { flex: 1, minWidth: 0, gap: 5 },
  eTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  eTitle: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: "600", color: UI.ink, lineHeight: 19 },
  ePill: { flexShrink: 0, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  eStatus: { fontSize: 12, fontWeight: "700", lineHeight: 16 },
  eDrawRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  eDrawLabel: { fontSize: 12, color: UI.muted },
  eDrawTime: { flexShrink: 1, fontSize: 12, fontWeight: "600", color: UI.ink, fontVariant: ["tabular-nums"] },
  eMetaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  eMeta: { flexShrink: 0, fontSize: 12, color: UI.muted },
  eCodeLine: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  eCode: { flexShrink: 1, fontSize: 12, fontWeight: "600", letterSpacing: 0.3, color: UI.body, textAlign: "right", fontVariant: ["tabular-nums"] },
  eWinRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  eWin: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: "600", color: UI.won },
  eWinLink: { flexShrink: 0, fontSize: 13, fontWeight: "600", color: UI.won },
});
