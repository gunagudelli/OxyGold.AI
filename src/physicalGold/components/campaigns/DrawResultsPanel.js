import React, { memo, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import ProductImage from "../ProductImage";
import GrandPrizeRibbon from "./GrandPrizeRibbon";
import { usePrizePhoto } from "./prizePhoto";
import WinnerCelebrationModal, { Trophy } from "./WinnerCelebrationModal";
import { claimCelebration, claimLiveReveal, markCelebrated } from "./campaignEntry";
import LiveDrawModal, { winnerInfo } from "./LiveDrawModal";
import { FadeInView } from "./motion";
import { BRAND, UI, formatDateTime, recentlyPublished, statusBadge, toneColors, winnerContact, winnerDisplayName } from "./campaignUi";

const MEDALS = ["#C9A227", "#9CA3AF", "#B4763C"];
const NEW_RESULTS_MS = 3 * 24 * 60 * 60 * 1000; // "newly completed": published in the last 3 days
const initials = (name) => String(name || "?").replace(/[^A-Za-z ]/g, "").trim().slice(0, 1).toUpperCase() || "?";

// Draw details, published winners and the masked verified-participant list for the selected draw.
// Winners come only from the server's published results; nothing is inferred on the phone.

// Rank 1 prize: the actual product photo (looked up by product when the result
// has none) with the GRAND PRIZE ribbon over the top-left corner.
function GrandPrizeTile({ info }) {
  const photo = usePrizePhoto(info);
  return (
    <View style={styles.grandTileWrap}>
      <View style={styles.grandTile}>
        {photo ? <ProductImage uri={photo} style={styles.grandImg} /> : <Ionicons name="gift" size={22} color={UI.gold} />}
      </View>
      <GrandPrizeRibbon size="sm" />
    </View>
  );
}

function DrawResultsPanel({
  drawKey,
  drawAt, configuredWinners, results, winners, participants, participantsTotal,
  participantsLoading, participantsError, canLoadMore, loadingMore, onLoadMore,
  rewards = [], campaignName, myWin = null, onClaimPrize,
  participated = false, active = true, ready = true, // ready: this draw's participation status is known
}) {
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState(null); // { winner, celebrate } shown in the big winner popup
  // Live catch-up: a participant opening a draw whose winner came out minutes ago
  // (while the app was closed) gets the full Live Draw once: countdown → wheel → winner.
  const [liveQueue, setLiveQueue] = useState([]);
  // Newly completed draw opened for the first time on this phone: fireworks,
  // then the top winner. Only for results already there when the draw loads
  // (a winner published while watching gets the live wheel instead), and only
  // once per draw.
  const firstLoadRef = useRef({ key: null, done: false });
  useEffect(() => {
    if (firstLoadRef.current.key !== drawKey) {
      firstLoadRef.current = { key: drawKey, done: false };
      setLiveQueue([]);
    }
    // Waits until participation is known, so a participant gets the live wheel (not the results popup).
    if (firstLoadRef.current.done || results == null || !ready) return undefined;
    firstLoadRef.current.done = true;
    // Non-participants see the results list only; nothing opens by itself.
    if (!participated) return undefined;
    const top = winners[0];
    if (!top) return undefined;
    const newest = Math.max(...winners.map((w) => Date.parse(w.publishedAt || "") || 0));
    if (!newest || Date.now() - newest > NEW_RESULTS_MS) return undefined;
    let alive = true;
    const recent = recentlyPublished(winners);
    const t = setTimeout(() => {
      claimCelebration(drawKey).then((first) => {
        if (!alive || !first) return;
        const toPlay = recent.filter((w) => claimLiveReveal(drawKey, w)); // not if Home already played it
        if (toPlay.length) setLiveQueue(toPlay);
        else setPicked({ winner: top, celebrate: true });
      });
    }, 500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey, results, winners, ready]);

  // Winners published while this draw is open on screen. Usually the live stage
  // above plays them, but it can appear late (the draw's stage is re-read every
  // few seconds), so participants get the Live Draw from here too. Each winner
  // plays once (claimLiveReveal), whichever part of the app gets it first.
  const seenWinnersRef = useRef({ key: null, ids: null });
  useEffect(() => {
    if (seenWinnersRef.current.key !== drawKey) seenWinnersRef.current = { key: drawKey, ids: null };
    if (results == null) return;
    const idOf = (w) => `${w.rank}:${w.publicWinnerId}`;
    if (!seenWinnersRef.current.ids) {
      seenWinnersRef.current.ids = new Set(winners.map(idOf)); // first load: handled above
      return;
    }
    const seen = seenWinnersRef.current.ids;
    const fresh = winners.filter((w) => !seen.has(idOf(w))).sort((a, b) => Number(a.rank) - Number(b.rank));
    fresh.forEach((w) => seen.add(idOf(w)));
    if (!participated || !fresh.length) return;
    const toPlay = fresh.filter((w) => claimLiveReveal(drawKey, w));
    if (!toPlay.length) return;
    setLiveQueue((q) => [...q, ...toPlay]);
  }, [drawKey, results, winners, participated]);

  const drawStatus = results?.luckyDrawStatus ? statusBadge(results.luckyDrawStatus) : null;
  const visible = showAll ? participants : participants.slice(0, 3);

  return (
    <View style={styles.wrap}>
      {/* Celebration banner only once results are in; while pending, the status card above says it all. */}
      {winners.length > 0 ? (
        <LinearGradient colors={[BRAND.deep, UI.brown]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={styles.bannerTrophy}>
            <Trophy size={44} />
          </View>
          <View style={styles.bannerText}>
            <Text style={styles.bannerKicker}>OFFICIAL RESULTS</Text>
            <Text accessibilityRole="header" style={styles.bannerTitle}>Results are in</Text>
            <Text style={styles.bannerSub} numberOfLines={1}>
              {winners.length} {winners.length === 1 ? "winner" : "winners"} announced
              {drawStatus ? ` · ${drawStatus.label}` : ""}
            </Text>
          </View>
        </LinearGradient>
      ) : null}

      {winners.length > 0 && (
        <View style={[styles.card, styles.winnerCard]}>
          <View style={styles.cardHead}>
            <View style={styles.titleRow}>
              <Ionicons name="trophy" size={15} color={UI.gold} />
              <Text style={styles.cardTitle}>Draw winners</Text>
            </View>
            {results?.winnersAnnounced != null && (
              <Text style={styles.muted}>{results.winnersAnnounced} announced</Text>
            )}
          </View>
          {winners.map((w, i) => {
            const grand = Number(w.rank) === 1;
            const contact = winnerContact(w);
            const contactLine = [contact.email, contact.mobileNumber].filter(Boolean).join(" · ");
            const prize = [
              w.rewardProductName,
              w.rewardUnitWeightGrams != null ? `${w.rewardUnitWeightGrams}g × ${w.rewardQuantity ?? 1}` : null,
            ].filter(Boolean).join(" · ");
            return (
              <FadeInView key={`${w.rank}:${w.publicWinnerId}`} delay={120 + i * 90}>
              <TouchableOpacity
                style={[styles.row, i > 0 && styles.rowBorder, grand && styles.grandRow]}
                onPress={() => setPicked({ winner: w, celebrate: false })}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Winner rank ${w.rank}: ${winnerDisplayName(w).name}`}
              >
                {grand ? <GrandPrizeTile info={winnerInfo(w, rewards)} /> : null}
                {!grand ? (
                  <View style={[styles.rank, { backgroundColor: MEDALS[w.rank - 1] || UI.goldSoft }]}>
                    <Text style={[styles.rankText, w.rank > 3 && { color: UI.gold }]}>{w.rank}</Text>
                  </View>
                ) : null}
                <View style={{ flex: 1, gap: 1 }}>
                  {grand ? <Text style={styles.grandLabel}>Rank #1 · Grand prize winner</Text> : null}
                  <Text style={[styles.name, grand && styles.grandName]}>{winnerDisplayName(w).name}</Text>
                  <Text style={styles.muted}>Entry #{w.publicWinnerId}{w.publishedAt ? ` · ${formatDateTime(w.publishedAt)}` : ""}</Text>
                  {contactLine ? <Text style={styles.muted} numberOfLines={1}>{contactLine}</Text> : null}
                  {prize ? <Text style={styles.prize} numberOfLines={2}>{prize}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={UI.muted} />
              </TouchableOpacity>
              </FadeInView>
            );
          })}
        </View>
      )}

      {liveQueue.length && active ? (
        <LiveDrawModal
          key={`${liveQueue[0].rank}:${liveQueue[0].publicWinnerId}`}
          visible
          onRevealed={() => markCelebrated(drawKey)}
          campaignName={campaignName}
          winner={liveQueue[0]}
          participants={participants}
          participantsTotal={participantsTotal}
          drawKey={drawKey}
          rewards={rewards}
          isCurrentUserWinner={Boolean(myWin) && Number(myWin.winningRank) === Number(liveQueue[0].rank)}
          claimAvailable={Boolean(myWin?.claimAvailable)}
          onClaimPrize={onClaimPrize ? () => { setLiveQueue([]); onClaimPrize(); } : undefined}
          onViewDetails={() => setLiveQueue([])}
          onClose={() => setLiveQueue((q) => q.slice(1))}
        />
      ) : null}

      {picked ? (
        <WinnerCelebrationModal
          visible
          celebrate={picked.celebrate}
          info={winnerInfo(picked.winner, rewards)}
          campaignName={campaignName}
          isCurrentUserWinner={Boolean(myWin) && Number(myWin.winningRank) === Number(picked.winner.rank)}
          claimAvailable={Boolean(myWin?.claimAvailable)}
          onClaimPrize={onClaimPrize ? () => { setPicked(null); onClaimPrize(); } : undefined}
          onClose={() => setPicked(null)}
        />
      ) : null}

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.titleRow}>
            <Ionicons name="people" size={15} color={UI.gold} />
            <Text style={styles.cardTitle}>
              Verified participants{!participantsError && !participantsLoading ? ` · ${participantsTotal}` : ""}
            </Text>
          </View>
          {participants.length > 3 && (
            <TouchableOpacity onPress={() => setShowAll((v) => !v)} hitSlop={8}>
              <Text style={styles.link}>{showAll ? "Show less" : "View all"}</Text>
            </TouchableOpacity>
          )}
        </View>
        {participants.length === 0 ? (
          <Text style={styles.empty}>
            {participantsLoading ? "Loading participants…" : participantsError ? "Couldn't load participants." : "No verified participants yet."}
          </Text>
        ) : (
          visible.map((p, i) => {
            const isWinner = String(p.participationStatus || "").toUpperCase() === "WINNER";
            const badge = statusBadge(p.participationStatus);
            const tc = toneColors(isWinner ? "won" : badge.tone);
            return (
              <View key={String(p.publicParticipantId ?? i)} style={[styles.row, i > 0 && styles.rowBorder]}>
                <View style={[styles.avatar, isWinner && styles.avatarWinner]}>
                  {isWinner
                    ? <Ionicons name="trophy" size={13} color={UI.gold} />
                    : <Text style={styles.avatarText}>{initials(p.maskedName)}</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.maskedName}</Text>
                  <Text style={styles.muted}>Entry #{p.publicParticipantId}</Text>
                </View>
                {p.participationStatus ? (
                  <View style={styles.statusRow}>
                    <View style={[styles.statusDot, { backgroundColor: tc.fg }]} />
                    <Text style={[styles.statusText, { color: tc.fg }]}>{isWinner ? "Winner" : badge.label}</Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
        {showAll && canLoadMore && (
          <TouchableOpacity style={styles.more} onPress={onLoadMore} disabled={loadingMore}>
            {loadingMore ? <ActivityIndicator size="small" color={UI.brown} /> : <Text style={styles.link}>Load more participants</Text>}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { gap: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  winnerCard: {},
  // Maroon satin gradient (same family as the GRAND PRIZE ribbon).
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(241, 221, 164, 0.45)", // fine champagne edge
  },
  bannerTrophy: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(241, 221, 164, 0.14)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(241, 221, 164, 0.35)",
  },
  bannerText: { flex: 1, gap: 2 },
  bannerKicker: { fontSize: 11, fontWeight: "600", letterSpacing: 1.3, color: "#F1DDA4" },
  bannerTitle: { fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
  bannerSub: { fontSize: 13, color: "rgba(255, 243, 214, 0.85)" },
  grandRow: { marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 10, backgroundColor: UI.cream },
  grandTileWrap: { width: 80, height: 80 },
  grandTile: { width: 80, height: 80, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "flex-end", paddingBottom: 2, backgroundColor: UI.soft },
  grandImg: { width: 58, height: 58 },
  grandLabel: { fontSize: 11, fontWeight: "600", letterSpacing: 0.4, color: "#9A6B12", textTransform: "uppercase" },
  grandName: { fontSize: 16 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingBottom: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  cardTitle: { fontSize: 13, fontWeight: "600", color: UI.ink },
  muted: { fontSize: 11, color: UI.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  rowBorder: { borderTopWidth: 1, borderTopColor: UI.line },
  rank: { width: 26, height: 26, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rankText: { fontSize: 12, fontWeight: "600", color: "#FFFFFF" },
  name: { fontSize: 13, fontWeight: "600", color: UI.ink, letterSpacing: 0.3 },
  prize: { fontSize: 11, color: UI.body },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWinner: { backgroundColor: UI.goldSoft, borderColor: UI.gold },
  avatarText: { fontSize: 12, fontWeight: "600", color: UI.gold },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: "600" },
  empty: { fontSize: 12, color: UI.muted, paddingVertical: 6 },
  link: { fontSize: 12, fontWeight: "600", color: UI.brown },
  more: { height: 36, alignItems: "center", justifyContent: "center" },
});

export default memo(DrawResultsPanel);
