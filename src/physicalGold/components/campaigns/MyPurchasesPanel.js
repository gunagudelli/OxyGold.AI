import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SectionHeader from "./SectionHeader";
import {
  UI,
  eligibilityModeLabel,
  eligibilityStatusLabel,
  formatDateTime,
  formatShortDate,
  sameId,
  statusBadge,
  toneColors,
} from "./campaignUi";

// The signed-in user's purchases counted for this campaign (GET /campaigns/{id}/my-purchases).
// A campaign runs a draw per business day: each purchase says which draw it
// counted for, so it is never mistaken for the draw selected above.
// schedule (optional): the campaign's luckyDrawSchedule, so the tag names the
// draw exactly like the draw chips above ("Draw 1 · 25 Dec").
function MyPurchasesPanel({ purchases, loading, error, onRetry, selectedDrawId, schedule }) {
  return (
    <View style={styles.section}>
      <SectionHeader
        eyebrow="Your history"
        title="My purchases"
        right={<Text style={styles.count}>{purchases.length ? `${purchases.length} record${purchases.length === 1 ? "" : "s"}` : ""}</Text>}
      />

      <View style={styles.card}>
        {purchases.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={20} color={UI.muted} />
            <Text style={styles.emptyText}>
              {loading ? "Loading your purchases…" : error ? "Couldn't load your purchases." : "No campaign purchases recorded yet."}
            </Text>
            {/* Development builds only: the server's reason, to help fix the API. */}
            {!loading && typeof error === "string" ? <Text style={styles.debug}>{error}</Text> : null}
            {!loading && error && onRetry ? (
              <TouchableOpacity style={styles.retry} onPress={onRetry} activeOpacity={0.8} accessibilityRole="button">
                <Ionicons name="refresh" size={14} color={UI.brown} />
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          purchases.map((p, i) => {
            const key = p.campaignPurchaseId ?? p.purchaseId ?? `${p.orderId ?? "purchase"}-${p.purchaseTimestamp ?? i}`;
            const tc = toneColors(statusBadge(p.eligibilityContribution).tone);
            const meta = [
              p.orderId != null ? `Order #${p.orderId}` : null,
              eligibilityModeLabel(p.eligibilityMode) || null,
              p.purchaseTimestamp ? formatDateTime(p.purchaseTimestamp) : null,
            ].filter(Boolean).join(" · ");
            const thisDraw = selectedDrawId != null && p.drawId != null && sameId(p.drawId, selectedDrawId);
            const row = p.drawId != null && Array.isArray(schedule)
              ? schedule.find((r) => sameId(r?.drawId, p.drawId))
              : null;
            const named = row?.sequenceNumber != null
              ? `Draw ${row.sequenceNumber} · ${formatShortDate(row.businessDate || row.scheduledDrawAt)}`
              : null;
            const drawLabel = p.drawId == null && !p.drawBusinessDate
              ? null
              : thisDraw
                ? (named ? `This draw (${named})` : "This draw")
                : named || (p.drawBusinessDate ? `${formatShortDate(p.drawBusinessDate)} draw` : "Another draw");
            return (
              <View key={`${key}-${i}`} style={[styles.row, i > 0 && styles.rowBorder]}>
                <View style={styles.index}>
                  <Text style={styles.indexText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.rowHead}>
                    <Text style={styles.rowTitle}>Purchase {i + 1}</Text>
                    <Text style={[styles.status, { color: tc.fg }]}>{eligibilityStatusLabel(p.eligibilityContribution)}</Text>
                  </View>
                  {meta ? <Text style={styles.meta}>{meta}</Text> : null}
                  {drawLabel ? (
                    <View style={[styles.drawTag, thisDraw && styles.drawTagThis]}>
                      <Ionicons name="calendar-outline" size={11} color={thisDraw ? UI.live : UI.gold} />
                      <Text style={[styles.drawTagText, thisDraw && styles.drawTagTextThis]}>Counted for: {drawLabel}</Text>
                    </View>
                  ) : null}
                  {p.statusMessage ? <Text style={styles.message}>{p.statusMessage}</Text> : null}
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  count: { fontSize: 11, color: UI.muted },
  card: { borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, borderRadius: 12, paddingHorizontal: 14 },
  debug: { fontSize: 11, color: UI.danger, textAlign: "center" },
  retry: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, paddingHorizontal: 14, height: 34, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  retryText: { fontSize: 13, fontWeight: "600", color: UI.brown },
  empty: { alignItems: "center", gap: 6, paddingVertical: 16 },
  emptyText: { fontSize: 12, color: UI.muted, textAlign: "center" },
  row: { flexDirection: "row", gap: 10, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.line },
  index: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    alignItems: "center",
    justifyContent: "center",
  },
  indexText: { fontSize: 11, fontWeight: "600", color: UI.gold },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowTitle: { fontSize: 13, fontWeight: "600", color: UI.ink },
  status: { fontSize: 11, fontWeight: "600" },
  meta: { fontSize: 12, color: UI.muted },
  drawTag: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: UI.goldSoft },
  drawTagThis: { backgroundColor: UI.liveSoft },
  drawTagText: { fontSize: 11, fontWeight: "600", color: UI.gold },
  drawTagTextThis: { color: UI.live },
  message: { fontSize: 12, lineHeight: 17, color: UI.body, marginTop: 2 },
});

export default memo(MyPurchasesPanel);
