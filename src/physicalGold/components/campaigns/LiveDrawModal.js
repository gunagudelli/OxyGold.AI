import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import LuckyDrawWheel from "./LuckyDrawWheel";
import WinnerCelebrationModal from "./WinnerCelebrationModal";
import { UI, rewardImageOf, rewardName, rewardSpecs, winnerContact, winnerDisplayName } from "./campaignUi";
import SoundToggle from "./SoundToggle";
import { playLuckySound, preloadLuckySounds, stopLuckySounds } from "./luckySound";
import { liveDrawShown } from "./liveDrawRegistry";
import useAppActive from "../../hooks/useAppActive";
import { fetchAllPublicParticipants } from "../../api/physicalGoldApi";

// Live draw popup, same flow as the web (LiveDrawRevealModal):
// - no winner yet → honest "Waiting for admin to start draw" (no fake timer);
// - the moment a winner is published → 12s countdown → 2s preparing →
//   wheel spins (8.2s) to the published winner → winner locked (1.8s) →
//   winner card, closing itself after 4s (never when the customer won).
// With Reduce motion on it goes straight to the winner card.

const COUNTDOWN_SEC = 12;
const PREP_SEC = 2;
const SPIN_SEC = 8.2;
const LOCK_MS = 1800;

export function winnerInfo(winner, rewards = []) {
  const rank = winner?.rank ?? 1;
  const byRank = rewards.find((r) => Number(r.rank) === Number(rank)) ?? (winner ? null : rewards[0]);
  // Use the reward's details only when it is this winner's prize: a campaign's
  // reward list can belong to another draw, so a different product is ignored
  // (the winner's own prize fields and product photo are used instead).
  const rewardPid = byRank?.productId ?? byRank?.rewardProductId ?? null;
  const reward = byRank && (winner?.rewardProductId == null || rewardPid == null || String(rewardPid) === String(winner.rewardProductId))
    ? byRank
    : null;
  const meta = winner
    ? [
        winner.rewardMetal,
        winner.rewardPurity,
        winner.rewardUnitWeightGrams != null ? `${winner.rewardUnitWeightGrams}g × ${winner.rewardQuantity ?? 1}` : null,
      ].filter(Boolean).join(" · ")
    : rewardSpecs(reward);
  const img = reward ? rewardImageOf(reward) : null;
  const contact = winnerContact(winner);
  return {
    rank,
    name: winnerDisplayName(winner).name,
    nameIsPublic: winnerDisplayName(winner).isPublic,
    entryLabel: winner?.publicWinnerId ? `Entry #${winner.publicWinnerId}` : "Verified Entry",
    email: contact.email,
    mobileNumber: contact.mobileNumber,
    rewardName: winner?.rewardProductName || (reward ? rewardName(reward) : null),
    rewardMeta: meta || null,
    rewardImageUrl: img ? resolveImageUrl(img) : null,
    // For the photo lookup when the result carries no image (same as the prize list).
    rewardProductId: winner?.rewardProductId ?? reward?.productId ?? reward?.rewardProductId ?? null,
  };
}

const STATUS = {
  waiting: "Results pending",
  countdown: "Draw opening",
  preparing: "Preparing wheel",
  spinning: "Spinning live",
  locked: "Winner locked",
};

export default function LiveDrawModal({
  visible,
  campaignName,
  winner,
  participants = [],
  participantsTotal,
  drawKey, // "campaignId:drawId": the wheel loads every participant of this draw
  rewards = [],
  isCurrentUserWinner = false,
  claimAvailable = false,
  onClaimPrize,
  onViewDetails,
  onClose,
  onRevealed, // the official winner is on screen (the reveal was seen to the end)
  celebrate = true, // false: non-participant watching by choice, winner card without fireworks
}) {
  const [reduced, setReduced] = useState(false);
  const appActive = useAppActive();
  const [phase, setPhase] = useState(winner ? "countdown" : "waiting");
  const [countLeft, setCountLeft] = useState(COUNTDOWN_SEC);
  // Countdown number pops in each second (native driver, one short animation per tick).
  const tickPop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (phase !== "countdown" || reduced) return undefined;
    tickPop.setValue(0);
    const a = Animated.timing(tickPop, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(2)), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [countLeft, phase, reduced, tickPop]);

  // Tells the other watchers a Live Draw is on screen (no second one on top).
  useEffect(() => (visible ? liveDrawShown() : undefined), [visible]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => setReduced(Boolean(v))).catch(() => {});
  }, []);

  // Sounds: a beep each countdown second, a higher one as the wheel opens, ticks
  // from the wheel itself; the winner card brings the fireworks and victory
  // chime. Everything stops when this closes.
  useEffect(() => {
    if (!visible || phase !== "countdown" || countLeft <= 0) return;
    playLuckySound("beep");
  }, [visible, phase, countLeft]);
  useEffect(() => {
    if (!visible) return;
    if (phase === "preparing") playLuckySound("beepFinal");
  }, [visible, phase]);
  useEffect(() => {
    if (visible) preloadLuckySounds(); // ready before the wheel starts
    else stopLuckySounds();
    return () => stopLuckySounds();
  }, [visible]);

  // Each time the popup opens, start from the right phase.
  useEffect(() => {
    if (visible) setPhase(winner ? "countdown" : "waiting");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // App sent to the background mid-reveal: nothing runs there, and on return the
  // reveal starts again from the countdown, so the customer never misses it.
  useEffect(() => {
    if (!appActive && ["preparing", "spinning", "locked"].includes(phase)) setPhase("countdown");
  }, [appActive, phase]);

  // The winner card is showing: the reveal was seen.
  const revealedRef = useRef(false);
  useEffect(() => {
    if (!visible || phase !== "winner" || !winner || revealedRef.current) return;
    revealedRef.current = true;
    onRevealed?.();
  }, [visible, phase, winner, onRevealed]);

  // Waiting room upgrades itself the moment the admin's draw publishes a winner.
  useEffect(() => {
    if (phase === "waiting" && winner) setPhase("countdown");
  }, [phase, winner]);

  useEffect(() => {
    if (!visible || phase === "waiting" || !appActive) return undefined;
    if (reduced && phase !== "winner") {
      setPhase("winner");
      return undefined;
    }
    if (phase === "countdown") {
      setCountLeft(COUNTDOWN_SEC);
      const id = setInterval(() => {
        setCountLeft((c) => {
          if (c <= 1) {
            clearInterval(id);
            setPhase("preparing");
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(id);
    }
    if (phase === "preparing") {
      if (!winner) {
        setPhase("waiting");
        return undefined;
      }
      const t = setTimeout(() => setPhase("spinning"), PREP_SEC * 1000);
      return () => clearTimeout(t);
    }
    if (phase === "spinning") {
      const t = setTimeout(() => setPhase("locked"), Math.round(SPIN_SEC * 1000));
      return () => clearTimeout(t);
    }
    if (phase === "locked") {
      const t = setTimeout(() => setPhase("winner"), LOCK_MS);
      return () => clearTimeout(t);
    }
    // phase "winner": the celebration popup handles its own closing.
    return undefined;
  }, [visible, phase, winner, reduced, isCurrentUserWinner, onClose, appActive]);

  // Full participant list for the wheel (all pages), loaded while the popup is
  // open; the first page passed in is used until it arrives.
  const [allParticipants, setAllParticipants] = useState(null);
  useEffect(() => {
    if (!visible || !drawKey) return undefined;
    const [cid, did] = String(drawKey).split(":");
    if (!cid || !did) return undefined;
    let alive = true;
    fetchAllPublicParticipants(cid, did)
      .then((res) => {
        if (alive && Array.isArray(res?.content) && res.content.length) setAllParticipants(res.content);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [visible, drawKey]);
  const wheelParticipants = allParticipants && allParticipants.length >= participants.length ? allParticipants : participants;

  const info = winnerInfo(winner, rewards);
  const entries = participantsTotal ?? participants.length;
  const live = phase !== "waiting";
  const statusLabel = phase === "winner" ? `Rank #${info.rank} winner` : STATUS[phase];

  // Wheel finished: the big winner announcement (confetti, name, prize).
  if (phase === "winner" && winner) {
    return (
      <WinnerCelebrationModal
        visible={visible}
        info={info}
        campaignName={campaignName}
        isCurrentUserWinner={isCurrentUserWinner}
        claimAvailable={claimAvailable}
        celebrate={celebrate}
        autoCloseSec={10}
        onClaimPrize={onClaimPrize}
        onViewWinners={onViewDetails}
        onClose={onClose}
      />
    );
  }

  return (
    // Once the draw is running (countdown → wheel → winner), nothing closes it:
    // no outside tap, no back button, no X. It plays to the winner card, which
    // then closes by itself. Only the "waiting" room can be closed.
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={live ? () => {} : onClose}>
      <View style={styles.mask}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={live ? undefined : onClose} disabled={live} accessible={!live} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          {/* White header: handle, status, campaign name and the only close action */}
          <View style={styles.header}>
            <View style={styles.handle} />
            <View style={styles.head}>
              <View style={styles.headText}>
                <View style={styles.status}>
                  <View style={[styles.statusDot, live && styles.statusDotLive]} />
                  <Text style={[styles.statusText, live && styles.statusTextLive]}>{statusLabel}</Text>
                </View>
                {campaignName ? <Text style={styles.campaign} numberOfLines={2}>{campaignName}</Text> : null}
              </View>
              {live ? <SoundToggle color={UI.ink} background={UI.soft} /> : null}
              {!live ? (
                <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close draw" hitSlop={10}>
                  <Ionicons name="close" size={20} color={UI.ink} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} bounces={false}>
            {phase === "waiting" && (
              <View style={styles.waiting}>
                <Text style={styles.waitText}>
                  The draw time has passed. The wheel opens here automatically when the official result is published.
                </Text>
                <View style={styles.facts}>
                  {info.rewardName ? (
                    <View style={styles.fact}>
                      <Text style={styles.factLabel}>Rank #{info.rank} prize</Text>
                      <Text style={styles.factValue} numberOfLines={2}>{info.rewardName}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.fact, styles.factSmall]}>
                    <Text style={styles.factLabel}>Entries</Text>
                    <Text style={styles.factValue}>{entries}</Text>
                  </View>
                </View>
              </View>
            )}

            {phase === "countdown" && (
              <>
                <View style={styles.ring}>
                  <Animated.Text
                    style={[
                      styles.ringNum,
                      {
                        opacity: tickPop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
                        transform: [{ scale: tickPop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
                      },
                    ]}
                  >
                    {countLeft}
                  </Animated.Text>
                  <Text style={styles.ringSec}>sec</Text>
                </View>
                <Text style={styles.h2}>Lucky draw starting</Text>
                <Text style={styles.sub}>The official wheel starts automatically.</Text>
                {info.rewardName ? <PrizeChip rank={info.rank} name={info.rewardName} /> : null}
              </>
            )}

            {phase === "preparing" && (
              <>
                <Text style={styles.h2}>Opening the wheel…</Text>
                <Text style={styles.sub}>Official result received from the server.</Text>
              </>
            )}

            {(phase === "spinning" || phase === "locked") && (
              <>
                <Text style={styles.spinTitle}>{phase === "locked" ? "Winner verified" : "Spinning to the winner…"}</Text>
                <LuckyDrawWheel participants={wheelParticipants} winner={winner} locked={phase === "locked"} reduced={reduced} spinDurationSec={SPIN_SEC} sound />
                <View style={styles.note}>
                  <Ionicons name="lock-closed-outline" size={13} color={UI.muted} />
                  <Text style={styles.noteText}>Official server-confirmed result</Text>
                </View>
              </>
            )}

          </ScrollView>

          {/* One primary action (waiting); closing is the header X */}
          {phase === "waiting" && onViewDetails ? (
            <View style={styles.actions}>
              <TouchableOpacity style={styles.btnPrimary} onPress={onViewDetails} accessibilityRole="button">
                <Text style={styles.btnPrimaryText}>View draw details</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function PrizeChip({ rank, name }) {
  return (
    <View style={styles.prizeChip}>
      <Ionicons name="ribbon-outline" size={13} color={UI.gold} />
      <Text style={styles.prizeChipText} numberOfLines={1}>Rank #{rank} · {name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mask: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(28, 20, 12, 0.45)" },
  sheet: { maxHeight: "92%", backgroundColor: "#FFFCF5", borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", paddingBottom: 24 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: UI.line },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#E4DACA", marginBottom: 10 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  headText: { flex: 1, gap: 4 },
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: UI.awaiting },
  statusDotLive: { backgroundColor: UI.green },
  statusText: { fontSize: 12, fontWeight: "800", letterSpacing: 0.4, color: UI.awaiting, textTransform: "uppercase" },
  statusTextLive: { color: UI.green },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: UI.soft },
  campaign: { fontSize: 17, lineHeight: 22, fontWeight: "800", color: UI.ink },
  waiting: { alignSelf: "stretch", gap: 14 },
  waitText: { fontSize: 13.5, lineHeight: 20, color: UI.body },
  facts: { flexDirection: "row", gap: 10 },
  fact: { flex: 1, gap: 3, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#FAF6EE" },
  factSmall: { flex: 0, minWidth: 84 },
  factLabel: { fontSize: 11, fontWeight: "600", color: UI.muted },
  factValue: { fontSize: 14, fontWeight: "700", color: UI.ink },
  body: { alignItems: "center", gap: 10, paddingTop: 16, paddingBottom: 8, paddingHorizontal: 14 },
  h2: { fontSize: 19, fontWeight: "700", color: UI.ink, textAlign: "center" },
  spinTitle: { fontSize: 17, fontWeight: "600", color: UI.ink, textAlign: "center" },
  sub: { fontSize: 13.5, lineHeight: 20, color: UI.body, textAlign: "center", paddingHorizontal: 6 },
  // Emerald + gold, same palette as the wheel.
  ring: { width: 112, height: 112, borderRadius: 56, borderWidth: 4, borderColor: "#D4AF37", backgroundColor: "#0E4A30", alignItems: "center", justifyContent: "center", marginTop: 4 },
  ringNum: { fontSize: 40, fontWeight: "800", color: "#FFF3D6", fontVariant: ["tabular-nums"] },
  ringSec: { fontSize: 11, fontWeight: "700", color: "#F1DDA4", marginTop: -2, letterSpacing: 0.6 },
  prizeChip: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: UI.goldSoft },
  prizeChipText: { fontSize: 12.5, fontWeight: "700", color: UI.gold, flexShrink: 1 },
  note: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  noteText: { fontSize: 12, color: UI.muted },
  actions: { gap: 10, paddingTop: 12, paddingHorizontal: 20 },
  btnPrimary: { height: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: UI.green },
  btnPrimaryText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
});
