import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  TEXT,
  UI,
  eligibilityStatusLabel,
  formatDateTime,
  isQualificationComplete,
  statusBadge,
  toneColors,
} from "./campaignUi";
import { PressableScale, ProgressFill } from "./motion";

const grams = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? `${n}g` : "—";
};

// The signed-in user's progress for the selected draw (GET /campaigns/{id}/my-participation).
function ParticipationCard({ signedIn, participation: p, minimum, loading, purchaseWindowClosed, onOpenPrizes, onSignIn, otherDrawNote }) {
  if (!signedIn) {
    return (
      <View style={styles.card}>
        <Text style={styles.titleBlock}>Your entry</Text>
        <Text style={styles.empty}>Sign in to see your qualifying purchases and entry code.</Text>
        <PressableScale onPress={onSignIn} style={styles.signInBtn} accessibilityRole="button">
          <Text style={styles.signInText}>Sign in</Text>
        </PressableScale>
      </View>
    );
  }

  const total = p?.minimumWeightGrams ?? minimum;
  const percent = p && Number(p.minimumWeightGrams) > 0
    ? Math.max(0, Math.min(100, (Number(p.verifiedQualifyingWeight) / Number(p.minimumWeightGrams)) * 100))
    : 0;
  const complete = isQualificationComplete(p?.eligibilityStatus, p?.entryCode);
  const message = String(p?.eligibilityMessage || "").trim() || String(p?.statusMessage || "").trim();
  const showMessage = Boolean(message) && (!purchaseWindowClosed || complete);
  const badge = p ? statusBadge(p.eligibilityStatus) : null;
  const badgeColors = badge ? toneColors(badge.tone) : null;
  const remaining = Number(p?.remainingWeight);
  // "2g more needed" is clearer than the generic "More grams needed".
  const badgeLabel = p
    ? (String(p.eligibilityStatus || "").toUpperCase() === "MINIMUM_WEIGHT_PENDING" && remaining > 0
      ? `${grams(remaining)} more needed`
      : eligibilityStatusLabel(p.eligibilityStatus))
    : "";

  // A soft, status-coloured panel: green when qualified, amber while pending, grey otherwise.
  const tint = badgeColors ? { backgroundColor: badgeColors.bg } : null;

  return (
    <View style={[styles.card, tint]}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>Your entry</Text>
        {badge && (
          <View style={styles.status}>
            <View style={[styles.statusDot, { backgroundColor: badgeColors.fg }]} />
            <Text style={[styles.statusText, { color: badgeColors.fg }]} numberOfLines={1}>{badgeLabel}</Text>
          </View>
        )}
      </View>

      {!p ? (
        <Text style={styles.empty}>
          {loading ? "Loading your eligibility…" : "Participation details are not available for this draw."}
          {total != null ? `
Minimum qualifying purchase: ${total}g` : ""}
        </Text>
      ) : (
        <>
          {/* Progress: one line + thin bar */}
          <View style={styles.progressRow}>
            <Text style={styles.progressVal} numberOfLines={1}>
              {grams(p.verifiedQualifyingWeight)}
              <Text style={styles.progressOf}> of {grams(total)}</Text>
            </Text>
            <Text style={styles.pct}>{Math.round(percent)}%</Text>
          </View>
          <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}>
            <ProgressFill percent={percent} style={styles.fill} />
          </View>
          {!complete ? (
            <Text style={styles.facts} numberOfLines={1}>
              {grams(p.remainingWeight)} more to qualify  ·  {p.qualifyingPurchaseCount ?? 0} qualifying {Number(p.qualifyingPurchaseCount) === 1 ? "order" : "orders"}
            </Text>
          ) : null}

          {/* Entry code: one plain row */}
          <View style={styles.row}>
            <Ionicons name="ticket-outline" size={14} color={p.entryCode ? UI.gold : UI.muted} />
            <Text style={styles.rowLabel} numberOfLines={1}>Entry code</Text>
            <Text
              style={[styles.code, !p.entryCode && styles.codeEmpty]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              selectable={Boolean(p.entryCode)}
            >
              {p.entryCode || "Not issued"}
            </Text>
          </View>
          {p.entryCreatedAt ? <Text style={styles.caption}>Issued {formatDateTime(p.entryCreatedAt)}</Text> : null}
          {!p.entryCode ? (
            <Text style={styles.hint}>
              {p.paymentVerificationPending
                ? "Your code will appear here once your payment is verified."
                : `You'll get your entry code after your payment is verified${total != null ? ` and you reach ${grams(total)}` : ""}.`}
            </Text>
          ) : null}

          {p.paymentVerificationPending ? (
            <View style={styles.note}>
              <Ionicons name="time-outline" size={14} color={UI.awaiting} />
              <Text style={styles.noteText}>Payment verification pending</Text>
            </View>
          ) : null}

          {showMessage ? (
            <View style={styles.note}>
              <Ionicons name={complete ? "checkmark-circle" : "information-circle-outline"} size={14} color={complete ? UI.live : UI.gold} />
              <Text style={styles.noteText}>{message}</Text>
            </View>
          ) : null}
        </>
      )}

      {signedIn && otherDrawNote ? (
        <View style={styles.otherDraw}>
          <Ionicons name="checkmark-circle" size={15} color={UI.live} />
          <Text style={styles.otherDrawText}>{otherDrawNote}</Text>
        </View>
      ) : null}

      <TouchableOpacity onPress={onOpenPrizes} hitSlop={8} activeOpacity={0.7} style={styles.link}>
        <Text style={styles.linkText}>My Entries & Prizes</Text>
        <Ionicons name="chevron-forward" size={13} color={UI.brown} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16, borderRadius: 12, backgroundColor: UI.soft },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 2 },
  // Same heading and status style as every other section on the page.
  titleBlock: TEXT.title,
  title: { ...TEXT.title, flex: 1 },
  status: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0, maxWidth: 180 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 13, fontWeight: "600" },
  empty: { fontSize: 13, lineHeight: 19, color: UI.body },
  signInBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.brown,
  },
  signInText: { fontSize: 13, fontWeight: "600", color: "#FFFFFF" },
  progressRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  progressVal: { flex: 1, fontSize: 18, fontWeight: "700", color: UI.ink },
  progressOf: { fontSize: 13, fontWeight: "500", color: UI.muted },
  pct: { fontSize: 13, fontWeight: "600", color: UI.gold },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(56,39,27,0.10)", overflow: "hidden" },
  fill: { borderRadius: 3, backgroundColor: UI.goldBright },
  facts: { fontSize: 13, color: UI.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 10, backgroundColor: UI.card },
  rowLabel: { flexShrink: 0, fontSize: 13, color: UI.body },
  code: { flex: 1, minWidth: 0, textAlign: "right", fontSize: 14, fontWeight: "700", letterSpacing: 0.6, color: UI.maroon },
  codeEmpty: { fontSize: 13, fontWeight: "600", letterSpacing: 0, color: UI.muted },
  caption: { fontSize: 12, color: UI.muted, textAlign: "right", marginTop: -6 },
  hint: { fontSize: 12, lineHeight: 17, color: UI.body, marginTop: -2 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: UI.body },
  link: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-end", paddingTop: 2 },
  otherDraw: { flexDirection: "row", alignItems: "flex-start", gap: 6, padding: 10, borderRadius: 10, backgroundColor: UI.liveSoft },
  otherDrawText: { flex: 1, fontSize: 13, lineHeight: 18, color: UI.live, fontWeight: "500" },
  linkText: { fontSize: 13, fontWeight: "600", color: UI.brown },
});

export default memo(ParticipationCard);
