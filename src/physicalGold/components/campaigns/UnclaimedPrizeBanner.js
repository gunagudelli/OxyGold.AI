import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { fetchMyPrizes } from "../../api/physicalGoldApi";
import { FadeInView, PressableScale } from "./motion";
import { BRAND, UI, formatShortDate } from "./campaignUi";
import * as DS from "../../theme";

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

// ── Motion: the gift box wiggles + bounces every few seconds, and a soft light
// sweeps across the card. Native-driver only (no JS work per frame), paused
// while the screen is out of view, and off when the phone asks to reduce motion.
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (alive) setReduce(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduce(Boolean(v)));
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduce;
}

const WIGGLE_EVERY = 2600; // ms of rest between wiggles

function MovingGift({ active }) {
  const rot = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) { rot.setValue(0); lift.setValue(0); return undefined; }
    const step = (to, ms) => Animated.timing(rot, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(WIGGLE_EVERY),
      Animated.parallel([
        Animated.sequence([step(1, 110), step(-1, 140), step(0.7, 130), step(-0.5, 120), step(0, 110)]),
        Animated.sequence([
          Animated.timing(lift, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(lift, { toValue: 0, friction: 4, tension: 120, useNativeDriver: true }),
        ]),
      ]),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, rot, lift]);
  const rotate = rot.interpolate({ inputRange: [-1, 1], outputRange: ["-12deg", "12deg"] });
  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });
  return (
    <Animated.View style={{ transform: [{ translateY }, { rotate }, { scale }] }}>
      <Image source={GIFT} style={styles.unclaimedIcon} resizeMode="contain" accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

const SHINE_W = 70;
function CardShine({ active, width }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || !width) { x.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(1400),
      Animated.timing(x, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.delay(2400),
      Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, width, x]);
  if (!active || !width) return null;
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-SHINE_W * 1.5, width + SHINE_W] });
  return (
    <Animated.View pointerEvents="none" style={[styles.shine, { transform: [{ translateX }, { rotate: "18deg" }] }]}>
      <LinearGradient
        colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.55)", "rgba(255,255,255,0)"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

// The gold "Congratulations! You've won a prize!" banner (same on Home and Campaigns).
function UnclaimedPrizeBanner({ prize, onPress, style, cardStyle }) {
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const [cardW, setCardW] = useState(0);
  if (!prize) return null;
  const moving = focused && !reduce;
  const sub = [
    "Your prize is waiting",
    prize.claimDeadline ? `Claim by ${formatShortDate(prize.claimDeadline)}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <FadeInView style={style}>
      <PressableScale
        style={[styles.unclaimed, cardStyle]}
        onPress={onPress}
        accessibilityRole="button"
        onLayout={(e) => setCardW(Math.round(e.nativeEvent.layout.width))}
        accessibilityLabel={`Congratulations! You've won a prize! ${prize.rewardProductName ? prize.rewardProductName + ". " : ""}${sub}. Claim`}
      >
        <CardShine active={moving} width={cardW} />
        <MovingGift active={moving} />
        <View style={{ flex: 1 }}>
          <Text style={styles.unclaimedTitle} numberOfLines={1} maxFontSizeMultiplier={1.3}>Congratulations! 🎉</Text>
          <Text style={styles.unclaimedWon} numberOfLines={1} maxFontSizeMultiplier={1.3}>You've won a prize!</Text>
          <Text style={styles.unclaimedSub} numberOfLines={1} maxFontSizeMultiplier={1.3}>{sub}</Text>
        </View>
        <View style={styles.unclaimedBtn}>
          <Text style={styles.unclaimedBtnText}>Claim</Text>
          <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
        </View>
      </PressableScale>
    </FadeInView>
  );
}

export default memo(UnclaimedPrizeBanner);

const styles = StyleSheet.create({
  unclaimed: { flexDirection: "row", alignItems: "center", gap: 10, padding: DS.spacing.cardPadding, borderRadius: DS.radius.card, backgroundColor: UI.goldSoft, overflow: "hidden" },
  shine: { position: "absolute", top: -20, bottom: -20, left: 0, width: SHINE_W },
  unclaimedIcon: { width: 38, height: 39 },
  // One bold line (the headline); the two lines under it are regular.
  unclaimedTitle: { ...DS.textStyles.headline, color: DS.colors.actionPrimary },
  unclaimedWon: { fontSize: DS.font.caption, fontWeight: DS.weight.regular, color: DS.colors.textBody, marginTop: 1 },
  unclaimedSub: { ...DS.textStyles.caption, marginTop: 1 },
  unclaimedBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: DS.button.paddingX.sm, height: DS.button.height.sm, borderRadius: DS.button.radius, backgroundColor: DS.colors.actionPrimary },
  unclaimedBtnText: { fontSize: DS.button.fontSize.sm, fontWeight: DS.button.fontWeight, color: DS.colors.onActionPrimary },
});
