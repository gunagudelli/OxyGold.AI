import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  CARD,
  TEXT,
  UI,
  eligibilityStatusLabel,
  formatDateTime,
  DRAW_TIME_LABEL,
  formatDrawTime,
  isQualificationComplete,
  statusBadge,
  toneColors,
} from "./campaignUi";
import { PressableScale, ProgressFill } from "./motion";
import { colors as pgColors } from "../../theme";

const grams = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? `${n}g` : "—";
};

// The signed-in user's progress for the selected draw (GET /campaigns/{id}/my-participation).
function ParticipationCard({ signedIn, participation: p, minimum, loading, purchaseWindowClosed, onOpenPrizes, onSignIn, otherDrawNote, drawAt, drawType }) {
  const drawTime = formatDrawTime(drawAt);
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

  // Under the ticket: what was verified and when the code was issued.
  const meta = p ? [
    complete && p.verifiedQualifyingWeight != null ? `${grams(p.verifiedQualifyingWeight)} verified` : null,
    p.entryCreatedAt ? `Issued ${formatDateTime(p.entryCreatedAt)}` : null,
  ].filter(Boolean).join("  ·  ") : "";

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>Your entry</Text>
        {badge && (
          <View style={[styles.status, { backgroundColor: badgeColors.bg }]}>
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
          {/* Progress only while still qualifying (a full bar adds nothing once qualified). */}
          {!complete ? (
            <>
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
              <Text style={styles.facts} numberOfLines={1}>
                {grams(p.remainingWeight)} more to qualify  ·  {p.qualifyingPurchaseCount ?? 0} qualifying {Number(p.qualifyingPurchaseCount) === 1 ? "order" : "orders"}
              </Text>
            </>
          ) : null}

          {/* Ticket: entry code, then this entry's draw time (same text as "At a glance" and My Entries). */}
          <View style={styles.ticket}>
            <Text style={styles.ticketLabel}>Entry code</Text>
            <Text
              style={[styles.code, !p.entryCode && styles.codeEmpty]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              selectable={Boolean(p.entryCode)}
            >
              {p.entryCode || "Not issued yet"}
            </Text>
            {drawTime ? (
              <>
                <View style={styles.perforation} />
                <View style={styles.drawRow}>
                  <Ionicons name="time-outline" size={15} color={UI.gold} />
                  <Text style={styles.drawLabel}>{DRAW_TIME_LABEL}</Text>
                  <Text style={styles.drawTime} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{drawTime}</Text>
                </View>
                {drawType ? <Text style={styles.drawType}>{drawType}</Text> : null}
              </>
            ) : null}
          </View>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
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

          {/* Once qualified the status pill already says so. */}
          {showMessage && !complete ? (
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
  // "Your entry": soft green card (same green as the Lucky Draw section on Checkout).
  card: { ...CARD, gap: 8, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: pgColors.luckyGreenBg, borderWidth: StyleSheet.hairlineWidth, borderColor: pgColors.luckyGreenBorder },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  // Same heading and status style as every other section on the page.
  titleBlock: TEXT.title,
  title: { ...TEXT.title, fontSize: 16, flex: 1 },
  status: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0, maxWidth: 190, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: "600" },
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
  progressVal: { flex: 1, fontSize: 16, fontWeight: "700", color: UI.ink },
  progressOf: { fontSize: 13, fontWeight: "500", color: UI.muted },
  pct: { fontSize: 13, fontWeight: "600", color: UI.gold },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(56,39,27,0.10)", overflow: "hidden" },
  fill: { borderRadius: 3, backgroundColor: UI.goldBright },
  facts: { fontSize: 12, color: UI.muted },
  // Cream "ticket": code on top, a perforation, then the draw time.
  ticket: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: UI.cream, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.creamLine },
  ticketLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", color: UI.muted },
  code: { marginTop: 2, fontSize: 16, fontWeight: "700", letterSpacing: 0.6, color: UI.maroon, fontVariant: ["tabular-nums"] },
  codeEmpty: { fontSize: 14, fontWeight: "600", letterSpacing: 0, color: UI.muted },
  perforation: { marginVertical: 7, borderTopWidth: 1, borderStyle: "dashed", borderColor: UI.creamLine },
  drawRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  drawLabel: { fontSize: 12, color: UI.body },
  drawTime: { flex: 1, minWidth: 0, textAlign: "right", fontSize: 13, fontWeight: "700", color: UI.green, fontVariant: ["tabular-nums"] },
  drawType: { marginTop: 2, fontSize: 12, color: UI.muted, textAlign: "right" },
  meta: { fontSize: 12, color: UI.muted, marginTop: -2 },
  hint: { fontSize: 12, lineHeight: 17, color: UI.body, marginTop: -2 },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: UI.body },
  link: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-end" },
  otherDraw: { flexDirection: "row", alignItems: "flex-start", gap: 6, padding: 9, borderRadius: 10, backgroundColor: UI.liveSoft },
  otherDrawText: { flex: 1, fontSize: 12, lineHeight: 17, color: UI.live, fontWeight: "500" },
  linkText: { fontSize: 12, fontWeight: "600", color: UI.brown },
});

export default memo(ParticipationCard);
