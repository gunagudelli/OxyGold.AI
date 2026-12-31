import React, { memo, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import CampaignCountdown from "./CampaignCountdown";
import ResultsPendingCard from "./ResultsPendingCard";
import LiveDrawModal from "./LiveDrawModal";
import { claimLiveReveal, markCelebrated } from "./campaignEntry";
import { CARD, UI, formatDateTime } from "./campaignUi";

// Live draw status for a campaign's draw view: one status line (green = drawing,
// amber = results pending, grey = scheduled), the draw time and Refresh
// (the participant list is shown once, in the draw details below). When a winner is published while the customer is
// watching, the Live Draw screen (countdown → wheel spinning to that official
// winner → winner announcement with fireworks) opens by itself for customers
// who took part in this draw; anyone else gets a "Watch live draw" button.
// Winners published together play one after another. Nothing is drawn on the phone.

const FINAL_MINUTE_MS = 60 * 1000;

function DrawStagePanel({
  drawKey,
  stage,
  drawAt,
  offset = 0,
  drawRowStatus,
  results,
  winners,
  participants,
  participantsTotal,
  loading,
  onRefresh,
  rewards = [],
  campaignName,
  myWin = null,
  autoOpen = true,
  participated = false,
  onWinnerRevealed,
  onClaimPrize,
  onViewWinners,
}) {
  // Winner reveal: only for a winner published while this draw is on screen.
  const seenRef = useRef({ key: null, sig: "" });
  const [queue, setQueue] = useState([]); // newly published winners, shown one at a time
  const [watching, setWatching] = useState(false); // a non-participant tapped "Watch live draw"

  const sig = winners.map((w) => `${w.rank}:${w.publicWinnerId}`).join("|");
  useEffect(() => {
    if (seenRef.current.key !== drawKey) {
      // First results for this draw: existing winners are history, not a live reveal.
      seenRef.current = { key: drawKey, sig, hydrated: results != null };
      setQueue([]);
      setWatching(false);
      return;
    }
    if (!seenRef.current.hydrated) {
      if (results != null) seenRef.current = { key: drawKey, sig, hydrated: true };
      return;
    }
    if (sig && sig !== seenRef.current.sig) {
      // The newly published winner (ranks can be announced one by one).
      const before = new Set(String(seenRef.current.sig || "").split("|"));
      const fresh = winners
        .filter((w) => !before.has(`${w.rank}:${w.publicWinnerId}`))
        .sort((a, b) => Number(a.rank) - Number(b.rank));
      seenRef.current = { ...seenRef.current, sig };
      if (fresh.length) {
        onWinnerRevealed?.(); // e.g. refresh My Prizes so "you won" is known by the end of the spin
        // Participants: each winner plays live once (not again on Home).
        const toPlay = participated ? fresh.filter((w) => claimLiveReveal(drawKey, w)) : fresh;
        if (toPlay.length) setQueue((q) => [...q, ...toPlay]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey, sig, results, winners]);

  // The winner playing now; it waits while something else is open (e.g. sign-in).
  // Opens by itself for participants; others start it with "Watch live draw".
  const live = queue[0] || null;
  const showLive = Boolean(live) && autoOpen && (participated || watching);
  const closeLive = () => {
    setQueue((q) => q.slice(1));
    if (queue.length <= 1) setWatching(false);
  };
  const watchLive = () => setWatching(true);
  const rolling = Boolean(live);
  const panelVisible = rolling || (stage === "AWAITING_RESULTS" && winners.length === 0);
  const visible = panelVisible;
  // No per-second clock: re-render only when the final minute starts and at draw time
  // (the countdown text ticks by itself).
  const [tick, setTick] = useState(() => Date.now());
  const drawAtMsRaw = Date.parse(drawAt || "");
  useEffect(() => {
    if (!visible || !Number.isFinite(drawAtMsRaw)) return undefined;
    const now = Date.now() + offset;
    const next = [drawAtMsRaw - FINAL_MINUTE_MS, drawAtMsRaw].find((t) => t > now);
    if (next == null || next - now > 2147483647) return undefined;
    const id = setTimeout(() => setTick(Date.now()), next - now + 50);
    return () => clearTimeout(id);
  }, [visible, drawAtMsRaw, offset, tick]);
  const serverNow = tick + offset;
  const isMe = Boolean(myWin) && Boolean(live) && Number(myWin.winningRank) === Number(live.rank);
  const popup = showLive ? (
    <LiveDrawModal
      key={`${live.rank}:${live.publicWinnerId}`}
      visible
      onRevealed={() => markCelebrated(drawKey)} // seen to the end: the results celebration won't replay it
      celebrate={participated || isMe}
      campaignName={campaignName}
      winner={live}
      participants={participants}
      participantsTotal={participantsTotal}
      drawKey={drawKey}
      rewards={rewards}
      isCurrentUserWinner={isMe}
      claimAvailable={Boolean(myWin?.claimAvailable)}
      onClaimPrize={() => {
        setQueue([]);
        setWatching(false);
        onClaimPrize?.();
      }}
      onViewDetails={() => {
        setQueue([]);
        setWatching(false);
        onViewWinners?.();
      }}
      onClose={closeLive}
    />
  ) : null;
  if (!visible) return popup;

  const drawAtMs = drawAtMsRaw;
  const past = !Number.isFinite(drawAtMs) || serverNow >= drawAtMs;
  const finalMinute = !past && drawAtMs - serverNow <= FINAL_MINUTE_MS;
  const status = String(results?.luckyDrawStatus || drawRowStatus || "").toUpperCase();
  const drawing = rolling || (past && status === "DRAWING");
  const verified = results?.totalEligibleEntries ?? participantsTotal;
  const tone = drawing ? "live" : past ? "pending" : "scheduled";

  const statusLabel = rolling
    ? "Drawing live"
    : drawing ? "Drawing live" : past ? "Results pending" : finalMinute ? "Starting soon" : "Scheduled";
  const message = rolling
    ? showLive ? "The official live draw is playing now." : "The official result is in. Watch the wheel spin to the winner."
    : past
      ? "Winners will appear here as soon as they are published."
      : null;

  // Draw time passed, no result yet: the emerald "Results pending" card. Also
  // while this draw's data is still loading (no guessed "Drawing live · 0 entries").
  const firstLoad = loading && results == null && !rolling;
  if ((tone === "pending" || (firstLoad && past)) && !rolling) {
    return (
      <>
        {popup}
        <ResultsPendingCard entries={verified} loading={loading} drawAt={drawAt} onRefresh={onRefresh} />
      </>
    );
  }

  return (
    <View style={styles.card}>
      {popup}
      <View style={styles.headRow}>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, styles[`dot_${tone}`]]} />
          <Text style={[styles.statusText, styles[`text_${tone}`]]}>{statusLabel}</Text>
        </View>
        <Text style={styles.entries}>{loading && verified == null ? "…" : `${verified ?? 0} entries`}</Text>
      </View>

      {!past && !rolling ? (
        <View style={styles.countRow}>
          <Text style={styles.countLabel}>Draw starts in</Text>
          <CampaignCountdown target={drawAt} offset={offset} />
        </View>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <Text style={styles.drawTime} numberOfLines={1}>Draw time · {drawAt ? formatDateTime(drawAt) : "—"}</Text>

      {rolling && !showLive ? (
        <TouchableOpacity style={styles.watch} onPress={watchLive} accessibilityRole="button" activeOpacity={0.85}>
          <Text style={styles.watchText}>Watch live draw</Text>
        </TouchableOpacity>
      ) : null}

      {!rolling ? (
        <View style={styles.footer}>
          <Text style={styles.footText}>Updates automatically</Text>
          <TouchableOpacity style={styles.refresh} onPress={onRefresh} disabled={loading} accessibilityRole="button" accessibilityLabel="Refresh results" hitSlop={8}>
            {loading ? <ActivityIndicator size="small" color={UI.green} /> : null}
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={styles.footText}>Official server-confirmed result</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...CARD, gap: 8, padding: 16 },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dot_live: { backgroundColor: UI.green },
  dot_pending: { backgroundColor: UI.awaiting },
  dot_scheduled: { backgroundColor: UI.ended },
  statusText: { fontSize: 16, fontWeight: "700" },
  text_live: { color: UI.green },
  text_pending: { color: UI.awaiting },
  text_scheduled: { color: UI.ink },
  entries: { fontSize: 13, fontWeight: "700", color: UI.body, fontVariant: ["tabular-nums"] },
  countRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  countLabel: { fontSize: 13, color: UI.body },
  message: { fontSize: 13, lineHeight: 19, color: UI.body },
  drawTime: { fontSize: 12, color: UI.muted },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: UI.line },
  footText: { fontSize: 12, color: UI.muted },
  refresh: { flexDirection: "row", alignItems: "center", gap: 6 },
  refreshText: { fontSize: 13, fontWeight: "600", color: UI.green },
  watch: { alignSelf: "flex-start", height: 40, paddingHorizontal: 16, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: UI.green, marginTop: 2 },
  watchText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
});

export default memo(DrawStagePanel);
