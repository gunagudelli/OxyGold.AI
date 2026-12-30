import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { fetchMyPrizes } from "../../api/physicalGoldApi";
import { FadeInView, PressableScale } from "./motion";
import { BRAND, UI, formatShortDate } from "./campaignUi";

const GIFT = require("../../../../assets/unclaimed-gift.png"); // 130×134, transparent

// A prize the winner can still claim: the server says claimAvailable and its
// claim deadline (when given) hasn't passed yet.
export function isClaimablePrize(p, now = Date.now()) {
  if (!p?.claimAvailable) return false;
  const deadline = Date.parse(p.claimDeadline || "");
  return !Number.isFinite(deadline) || deadline > now;
}

// The first claimable prize in a my-prizes list, or null.
export const firstClaimablePrize = (prizes, now = Date.now()) =>
  (Array.isArray(prizes) ? prizes : []).find((p) => isClaimablePrize(p, now)) ?? null;

// Home: the signed-in user's claimable prize (GET /campaigns/my-prizes — the
// same request the Campaigns screen makes). Read when the screen comes into
// view (at most every 15s), so a prize claimed meanwhile disappears on return;
// hidden by itself the moment its claim deadline passes.
const MIN_REFETCH_MS = 15000;
export function useUnclaimedPrize(userId) {
  const [prizes, setPrizes] = useState([]);
  const [now, setNow] = useState(Date.now());
  const loadedAtRef = useRef(0);
  const userRef = useRef(userId);

  useEffect(() => {
    userRef.current = userId;
    loadedAtRef.current = 0;
    setPrizes([]);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      if (!userId || Date.now() - loadedAtRef.current < MIN_REFETCH_MS) return undefined;
      loadedAtRef.current = Date.now();
      let alive = true;
      fetchMyPrizes(0, 50)
        .then((res) => {
          if (alive && userRef.current === userId) {
            setPrizes(Array.isArray(res?.content) ? res.content : []);
            setNow(Date.now());
          }
        })
        .catch(() => {}); // keep what is shown; the next visit retries
      return () => { alive = false; };
    }, [userId]),
  );

  const prize = userId ? firstClaimablePrize(prizes, now) : null;

  // Hide exactly when the claim period ends.
  const deadline = Date.parse(prize?.claimDeadline || "");
  useEffect(() => {
    if (!Number.isFinite(deadline)) return undefined;
    const wait = deadline - Date.now() + 500;
    const id = setTimeout(() => setNow(Date.now()), Math.max(500, Math.min(wait, 2147483000)));
    return () => clearTimeout(id);
  }, [deadline]);

  return prize;
}

// The gold "You have an unclaimed prize!" banner (same on Home and Campaigns).
function UnclaimedPrizeBanner({ prize, onPress, style }) {
  if (!prize) return null;
  const sub = [
    prize.rewardProductName,
    prize.winningRank != null ? `Rank #${prize.winningRank}` : null,
    prize.claimDeadline ? `Claim by ${formatShortDate(prize.claimDeadline)}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <FadeInView style={style}>
      <PressableScale
        style={styles.unclaimed}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`You have an unclaimed prize. ${sub}. Claim`}
      >
        <Image source={GIFT} style={styles.unclaimedIcon} resizeMode="contain" accessibilityIgnoresInvertColors />
        <View style={{ flex: 1 }}>
          <Text style={styles.unclaimedTitle}>You have an unclaimed prize!</Text>
          {sub ? <Text style={styles.unclaimedSub} numberOfLines={1}>{sub}</Text> : null}
        </View>
        <View style={styles.unclaimedBtn}>
          <Text style={styles.unclaimedBtnText}>Claim</Text>
          <Ionicons name="arrow-forward" size={13} color="#F3D9A0" />
        </View>
      </PressableScale>
    </FadeInView>
  );
}

export default memo(UnclaimedPrizeBanner);

const styles = StyleSheet.create({
  unclaimed: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: UI.creamLine, backgroundColor: UI.goldSoft },
  unclaimedIcon: { width: 38, height: 39 },
  unclaimedTitle: { fontSize: 13, fontWeight: "600", color: BRAND.deep },
  unclaimedSub: { fontSize: 11, color: UI.body, marginTop: 1 },
  unclaimedBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, height: 32, borderRadius: 10, backgroundColor: UI.green,
    // Soft green glow (subtle, not a bright halo).
    shadowColor: "#1F7A4D", shadowOpacity: 0.22, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  unclaimedBtnText: { fontSize: 12, fontWeight: "600", color: "#F3D9A0" },
});
