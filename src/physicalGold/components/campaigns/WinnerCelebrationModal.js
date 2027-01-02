import React, { memo, useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Easing, Modal, StatusBar, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSelector } from "react-redux";
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import ProductImage from "../ProductImage";
import { getUserProfile } from "../../api/physicalGoldApi";
import { usePrizePhoto } from "./prizePhoto";
import { selectUserId } from "../../../store/authSlice";
import GrandPrizeRibbon from "./GrandPrizeRibbon";
import { useReduceMotion } from "./luckyFx";
import { goldBurstsDuration } from "./winnerFx";
import NaturalFireworks from "./NaturalFireworks";
import { stopLuckySounds } from "./luckySound";
import useAppActive from "../../hooks/useAppActive";

// Winner announcement after the wheel stops (and from the results list).
// Luxury-jewellery style: a short burst of golden fireworks on a gold-cream stage,
// then the card fades and rises in — deep maroon with a thin metallic gold
// border and a soft shadow, a small 3D gold trophy in a quiet spotlight,
// the winner's name, Rank in a champagne-gold badge, the entry ID muted, and
// the prize on an ivory product card (GRAND PRIZE ribbon for rank 1). Only a
// few gold motes float afterwards. The popup is silent (the wheel and
// countdown keep their sounds).
// It cannot be closed (and does not auto-close) until the reveal has played.
// All data is the published result (`info` from winnerInfo() in
// LiveDrawModal); nothing is computed here.

// Deep maroon card (the app's maroon, darkened towards the bottom).
const CARD_BG = ["#7E2A26", "#601C1A", "#421110"];
// Backdrop behind the card: soft gold-cream (the Home screen's champagne tones).
const CHAMPAGNE = "#F1DDA4";
const CHAMPAGNE_SOFT = "rgba(241, 221, 164, 0.62)";
const CHAMPAGNE_MUTED = "rgba(241, 221, 164, 0.48)";
const IVORY = "#FFF8E7";
const OPENING_BURSTS = 5; // golden bursts before the card
const OPENING_SPACING = 380;
const REVEAL_MS = goldBurstsDuration(OPENING_BURSTS, OPENING_SPACING) - 900; // card rises as the last bursts open
const ENCORE_BURSTS = 3; // a few soft bursts around the card once the name is shown
const ENCORE_SPACING = 700;
const SETTLE_MS = goldBurstsDuration(ENCORE_BURSTS, ENCORE_SPACING) + 300; // reveal done → close / auto-close allowed
// Thin metallic gold border (light → deep gold → light).
const FRAME = ["#FFF0C2", "#D7A73E", "#8E6A1E", "#E6C066", "#FFF0C2"];
const BADGE = ["#FBEBBE", "#E6C46F", "#C99A3A"]; // champagne-gold Rank badge

// The winner's name: fades and scales in just after the card. Once.
function NameReveal({ start, reduced, children }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced || !start) return undefined;
    const a = Animated.sequence([
      Animated.delay(260),
      Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [reduced, start, v]);
  return (
    <Animated.View
      style={{
        alignSelf: "stretch",
        opacity: v,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

// When the signed-in customer is the winner, show their own full name from
// their profile (their own data, on their own phone). Other winners keep the
// name the backend published (masked unless it allows the full name).
function useOwnName(enabled) {
  const userId = useSelector(selectUserId);
  const [name, setName] = useState(null);
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let alive = true;
    getUserProfile(userId)
      .then((res) => {
        const p = res?.body || res?.data || res || {};
        const full = [p.firstName || p.name, p.lastName].filter(Boolean).join(" ").trim();
        if (alive && full) setName(full);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [enabled, userId]);
  return name;
}

// Golden trophy with 3D shading: cylindrical light across the cup, dark
// inside of the rim, specular highlights, a collared stem and a two-tier
// base with a gold plaque. Vector, crisp at any size.
export const Trophy = memo(function Trophy({ size = 64 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <SvgGradient id="tBody" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#7A4C08" />
          <Stop offset="0.16" stopColor="#C88F22" />
          <Stop offset="0.36" stopColor="#FFF1BE" />
          <Stop offset="0.5" stopColor="#F4CB55" />
          <Stop offset="0.74" stopColor="#B67D14" />
          <Stop offset="1" stopColor="#5E3B06" />
        </SvgGradient>
        <SvgGradient id="tRim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF4CC" />
          <Stop offset="1" stopColor="#C18A1C" />
        </SvgGradient>
        <SvgGradient id="tInside" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3B2403" />
          <Stop offset="1" stopColor="#8A5A0E" />
        </SvgGradient>
        <SvgGradient id="tPlinth" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2B1D0A" />
          <Stop offset="1" stopColor="#0F0A03" />
        </SvgGradient>
        <RadialGradient id="tShadow" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.45" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={60} cy={114} rx={34} ry={4.5} fill="url(#tShadow)" />
      {/* handles: thick gold, thin light line on top for the rounded look */}
      <Path d="M31 30 H17 C15 46 22 56 36 59" stroke="url(#tBody)" strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d="M89 30 H103 C105 46 98 56 84 59" stroke="url(#tBody)" strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d="M30 29 H18.5 C17 44 23 53 35 56.5" stroke="#FFF1BE" strokeOpacity={0.45} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      <Path d="M90 29 H101.5 C103 44 97 53 85 56.5" stroke="#FFF1BE" strokeOpacity={0.3} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      {/* cup */}
      <Path d="M28 22 H92 C92 52 80 70 60 72 C40 70 28 52 28 22 Z" fill="url(#tBody)" />
      <Ellipse cx={60} cy={22} rx={32} ry={6} fill="url(#tRim)" />
      <Ellipse cx={60} cy={22.6} rx={28.5} ry={4.3} fill="url(#tInside)" />
      {/* specular highlights */}
      <Path d="M40 30 C40 46 44 58 52 65 C45 60 37 48 37 30 Z" fill="#FFFFFF" opacity={0.42} />
      <Ellipse cx={45} cy={34} rx={2.2} ry={5.5} fill="#FFFFFF" opacity={0.7} />
      {/* star emblem */}
      <Path
        d="M60 33 L63.2 39.6 L70.4 40.5 L65.1 45.4 L66.5 52.6 L60 49 L53.5 52.6 L54.9 45.4 L49.6 40.5 L56.8 39.6 Z"
        fill="#FFF3CF"
        stroke="#A8740F"
        strokeWidth={0.8}
        opacity={0.95}
      />
      {/* collar + stem */}
      <Ellipse cx={60} cy={73} rx={9} ry={2.6} fill="url(#tRim)" />
      <Path d="M55 74 H65 L63 84 H57 Z" fill="url(#tBody)" />
      <Ellipse cx={60} cy={84.5} rx={8} ry={2.4} fill="url(#tRim)" />
      <Path d="M54 85 H66 L72 93 H48 Z" fill="url(#tBody)" />
      {/* base: gold plate, dark plinth, gold plaque */}
      <Rect x={42} y={92.5} width={36} height={5} rx={1.6} fill="url(#tBody)" />
      <Path d="M38 97.5 H82 L84.5 111 H35.5 Z" fill="url(#tPlinth)" />
      <Rect x={38} y={97.5} width={44} height={1.4} fill="#E9C46A" opacity={0.55} />
      <Rect x={50} y={101.5} width={20} height={6} rx={1} fill="url(#tRim)" />
    </Svg>
  );
});

// Quiet radial spotlight behind the trophy (no rays, no sparkles).
const Spotlight = memo(function Spotlight({ size }) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="spot" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FCE7A8" stopOpacity="0.34" />
          <Stop offset="0.45" stopColor="#E9C46A" stopOpacity="0.12" />
          <Stop offset="1" stopColor="#E9C46A" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#spot)" />
    </Svg>
  );
});

// Trophy entrance: rises and settles in softly while the spotlight fades up. Once.
function TrophyEntrance({ reduced, size, start }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced || !start) return undefined;
    const a = Animated.sequence([
      Animated.delay(140),
      Animated.timing(v, { toValue: 1, duration: 720, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [reduced, start, v]);
  const spot = size * 1.9;
  return (
    <View
      style={[styles.trophyWrap, { width: spot, height: size * 1.12 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.spot, { top: (size * 1.12 - spot) / 2, opacity: v }]}>
        <Spotlight size={spot} />
      </Animated.View>
      <Animated.View
        style={{
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
          ],
        }}
      >
        <Trophy size={size} />
      </Animated.View>
    </View>
  );
}

// Fallback prize art when the product has no photo: a minted coin in the
// prize's metal (silver or gold), instead of a generic gift icon.
const PrizeCoin = memo(function PrizeCoin({ size, metal }) {
  const gold = /gold/i.test(String(metal || ""));
  const c = gold
    ? { a: "#FFF1BE", b: "#E2B33F", c: "#9A6A12", rim: "#C8922A", ink: "#7A520C" }
    : { a: "#FFFFFF", b: "#D9DDE2", c: "#8E959D", rim: "#A9B0B8", ink: "#5E656C" };
  const id = gold ? "coinG" : "coinS";
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <SvgGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.a} />
          <Stop offset="0.55" stopColor={c.b} />
          <Stop offset="1" stopColor={c.c} />
        </SvgGradient>
        <RadialGradient id={id + "sh"} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#000000" stopOpacity="0.22" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={50} cy={92} rx={30} ry={4} fill={`url(#${id}sh)`} />
      <Circle cx={50} cy={48} r={40} fill={`url(#${id})`} stroke={c.rim} strokeWidth={2} />
      <Circle cx={50} cy={48} r={33} fill="none" stroke={c.rim} strokeWidth={1.2} strokeDasharray="2 2.4" />
      <Circle cx={50} cy={48} r={29} fill={`url(#${id})`} opacity={0.9} />
      <Path d="M50 32 L54 43 L65.5 43.4 L56.4 50.4 L59.7 61.4 L50 55 L40.3 61.4 L43.6 50.4 L34.5 43.4 L46 43 Z" fill={c.ink} opacity={0.55} />
      <Path d="M24 34 C30 22 42 15 56 16" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </Svg>
  );
});

export default function WinnerCelebrationModal({
  visible,
  info,
  campaignName,
  isCurrentUserWinner = false,
  claimAvailable = false,
  autoCloseSec = 0, // 0 = stays until closed
  celebrate = true, // announcement: fireworks first, then the card. false = opened from the list (quiet)
  onClaimPrize,
  onViewWinners,
  onClose,
}) {
  const reduced = useReduceMotion();
  const appActive = useAppActive();
  const { width, height } = useWindowDimensions();
  const show = celebrate && !reduced; // the full fireworks show
  const [revealed, setRevealed] = useState(!show); // card on screen
  const [settled, setSettled] = useState(!show); // celebration finished: closing allowed
  const pop = useRef(new Animated.Value(show ? 0 : 1)).current;
  const [left, setLeft] = useState(autoCloseSec);
  const expiredRef = useRef(false); // set only by this countdown reaching 0
  const ownName = useOwnName(Boolean(visible && isCurrentUserWinner && info && !info.nameIsPublic));
  const prizePhoto = usePrizePhoto(info, Boolean(visible));

  // Fireworks → card (with the victory chime) → celebration settles. Sent to
  // the background before it finished: it plays again from the start on return.
  const settledRef = useRef(!show);
  settledRef.current = settled;
  useEffect(() => {
    if (!visible) return undefined;
    if (show && settledRef.current) return undefined; // already played to the end
    if (show && !appActive) return undefined; // waits for the app to be back in front
    if (!show) {
      setRevealed(true);
      setSettled(true);
      pop.setValue(1);
      return undefined;
    }
    setRevealed(false);
    setSettled(false);
    pop.setValue(0);
    const t1 = setTimeout(() => {
      setRevealed(true);
      Animated.timing(pop, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, REVEAL_MS);
    const t2 = setTimeout(() => setSettled(true), REVEAL_MS + SETTLE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      pop.stopAnimation();
    };
  }, [visible, show, pop, appActive]);

  // The popup is silent: opening it stops any draw sound still playing.
  useEffect(() => {
    if (visible) stopLuckySounds();
    return () => stopLuckySounds();
  }, [visible]);

  // Optional auto close, counted only once the celebration has finished
  // (never when the customer won, so they don't miss claiming).
  useEffect(() => {
    // Paused in the background: it never closes while the customer is away.
    if (!visible || !settled || !autoCloseSec || isCurrentUserWinner || !appActive) return undefined;
    expiredRef.current = false;
    setLeft(autoCloseSec);
    const id = setInterval(() => {
      setLeft((c) => {
        if (c <= 1) {
          clearInterval(id);
          expiredRef.current = true;
        }
        return Math.max(0, c - 1);
      });
    }, 1000);
    return () => clearInterval(id);
  }, [visible, settled, autoCloseSec, isCurrentUserWinner, appActive]);

  // Close outside the state updater (never update the parent while rendering).
  useEffect(() => {
    if (!visible || left !== 0 || !expiredRef.current) return;
    expiredRef.current = false;
    onClose?.();
  }, [left, visible, onClose]);

  // Android back waits for the celebration too.
  useEffect(() => {
    if (!visible || settled) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [visible, settled]);

  if (!info) return null;
  const compact = height < 700;
  const trophySize = compact ? 60 : 72;
  const prizeSize = compact ? 76 : 88;
  const cardWidth = Math.min(width - 40, 380);
  const rewardMetal = info.rewardMeta ? String(info.rewardMeta).split("·")[0].trim() : "";
  const grand = Number(info.rank) === 1;
  const autoClosing = Boolean(autoCloseSec) && !isCurrentUserWinner && settled;
  const name = (isCurrentUserWinner && ownName) || info.name;
  const primary =
    isCurrentUserWinner && onClaimPrize
      ? { label: claimAvailable ? "Claim your prize" : "View prize status", onPress: onClaimPrize, filled: true }
      : onViewWinners
        ? { label: "View winners", onPress: onViewWinners, filled: false }
        : null;
  const translateY = pop.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={settled ? onClose : () => {}}>
      <StatusBar barStyle="light-content" />
      <View style={styles.stage}>
        {/* Website-style natural fireworks over the dimmed screen, for the whole celebration. */}
        {show && visible ? <NaturalFireworks variant="screen" /> : null}

        {revealed ? (
          <Animated.View style={[styles.cardGlow, { width: cardWidth, opacity: pop, transform: [{ translateY }, { scale }] }]}>
            <LinearGradient colors={FRAME} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.frame}>
            <LinearGradient colors={CARD_BG} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={[styles.card, compact && styles.cardCompact]}>
              {/* Small fireworks inside the card too (as on the website). */}
              {visible && !reduced ? <NaturalFireworks variant="card" /> : null}
              {settled ? (
                <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
                  <Ionicons name="close" size={17} color={CHAMPAGNE} />
                </TouchableOpacity>
              ) : null}

              <TrophyEntrance reduced={!show} size={trophySize} start={revealed} />

              <Text style={styles.kicker} maxFontSizeMultiplier={1.2}>{isCurrentUserWinner ? "YOU WON" : "LUCKY DRAW WINNER"}</Text>
              <NameReveal start={revealed} reduced={!show}>
                <Text accessibilityRole="header" style={[styles.name, compact && styles.nameCompact]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>
                  {name}
                </Text>
              </NameReveal>
              <View style={styles.idRow}>
                <LinearGradient colors={BADGE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.rankBadge}>
                  <Ionicons name="ribbon" size={12} color="#5A3A06" />
                  <Text style={styles.rankText} maxFontSizeMultiplier={1.2}>Rank #{info.rank}</Text>
                </LinearGradient>
                {info.entryLabel ? <Text style={styles.entry} numberOfLines={1} maxFontSizeMultiplier={1.2}>{info.entryLabel}</Text> : null}
              </View>

              {(info.email || info.mobileNumber) ? (
                <View style={styles.contactRow}>
                  {info.email ? (
                    <View style={styles.contactItem}>
                      <Ionicons name="mail-outline" size={12} color={CHAMPAGNE_MUTED} />
                      <Text style={styles.contactText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{info.email}</Text>
                    </View>
                  ) : null}
                  {info.mobileNumber ? (
                    <View style={styles.contactItem}>
                      <Ionicons name="call-outline" size={12} color={CHAMPAGNE_MUTED} />
                      <Text style={styles.contactText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{info.mobileNumber}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {info.rewardName ? (
                <>
                  <LinearGradient
                    colors={["rgba(241,221,164,0)", "rgba(241,221,164,0.45)", "rgba(241,221,164,0)"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.rule}
                  />
                  {/* Ivory product card: prize photo (or a coin in its metal), ribbon, name, details. */}
                  <View style={styles.prizeCard}>
                    <View style={{ width: prizeSize, height: prizeSize }}>
                      <View style={[styles.prizeTile, { width: prizeSize, height: prizeSize, borderRadius: prizeSize * 0.18 }]}>
                        {prizePhoto ? (
                          <ProductImage uri={prizePhoto} style={{ width: prizeSize * 0.82, height: prizeSize * 0.82, marginTop: grand ? 8 : 0 }} />
                        ) : (
                          <View style={{ marginTop: grand ? 8 : 0 }}>
                            <PrizeCoin size={prizeSize * 0.7} metal={rewardMetal} />
                          </View>
                        )}
                      </View>
                      {grand ? <GrandPrizeRibbon size="sm" /> : null}
                    </View>
                    <View style={styles.prizeText}>
                      <Text style={styles.prizeLabel} maxFontSizeMultiplier={1.2}>PRIZE</Text>
                      <Text style={styles.prizeName} numberOfLines={3} maxFontSizeMultiplier={1.25}>{info.rewardName}</Text>
                      {info.rewardMeta ? <Text style={styles.prizeMeta} numberOfLines={1} maxFontSizeMultiplier={1.25}>{info.rewardMeta}</Text> : null}
                    </View>
                  </View>
                </>
              ) : null}

              {campaignName ? <Text style={styles.campaign} numberOfLines={1} maxFontSizeMultiplier={1.2}>{campaignName}</Text> : null}

              {primary ? (
                primary.filled ? (
                  <TouchableOpacity onPress={primary.onPress} accessibilityRole="button" activeOpacity={0.85} style={styles.btnWrap}>
                    <LinearGradient colors={["#F7E7B4", "#E2BE62", "#C99A36"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btn}>
                      <Ionicons name="gift-outline" size={15} color="#3A2604" />
                      <Text style={styles.btnFilledText}>{primary.label}</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={primary.onPress} accessibilityRole="button" activeOpacity={0.75} style={[styles.btnWrap, styles.btn, styles.btnOutline]}>
                    <Text style={styles.btnOutlineText}>{primary.label}</Text>
                    <Ionicons name="arrow-forward" size={15} color={CHAMPAGNE} />
                  </TouchableOpacity>
                )
              ) : null}
              {autoClosing ? <Text style={styles.autoClose}>Closes in {left}s</Text> : null}
            </LinearGradient>
            </LinearGradient>
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(14,10,4,0.72)" },
  // Soft dark drop shadow under the card (no gold glow).
  cardGlow: {
    borderRadius: 24,
    backgroundColor: "#601C1A", // needed for the Android shadow (elevation)
    shadowColor: "#5A1714",
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  frame: { borderRadius: 24, padding: 1.2 },
  card: {
    alignItems: "center",
    borderRadius: 23,
    paddingTop: 18,
    paddingBottom: 20,
    paddingHorizontal: 20,
    overflow: "hidden",
  },
  cardCompact: { paddingTop: 12, paddingBottom: 14 },
  close: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(241, 221, 164, 0.10)",
  },
  trophyWrap: { alignItems: "center", justifyContent: "center" },
  spot: { position: "absolute" },
  kicker: { marginTop: 8, fontSize: 10.5, fontWeight: "700", letterSpacing: 2.8, color: CHAMPAGNE_SOFT },
  name: {
    marginTop: 6,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    color: IVORY,
    textAlign: "center",
    letterSpacing: 0.3,
  },
  nameCompact: { fontSize: 22, lineHeight: 28 },
  idRow: { marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 10 },
  rankBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 244, 204, 0.8)",
  },
  rankText: { fontSize: 12.5, fontWeight: "800", color: "#4A2F05", letterSpacing: 0.3 },
  entry: { fontSize: 12.5, fontWeight: "500", color: CHAMPAGNE_MUTED, letterSpacing: 0.2 },
  contactRow: { marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 12 },
  contactItem: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  contactText: { fontSize: 12, fontWeight: "500", color: CHAMPAGNE_MUTED, letterSpacing: 0.2 },
  rule: { alignSelf: "stretch", height: 1, marginTop: 16, marginBottom: 14 },
  // Ivory product card.
  prizeCard: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: "#FFF8E9",
    borderWidth: 1,
    borderColor: "rgba(233, 196, 106, 0.85)",
  },
  prizeTile: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFDDB2",
  },
  prizeText: { flex: 1, minWidth: 0 },
  prizeLabel: { fontSize: 9.5, fontWeight: "800", letterSpacing: 1.6, color: "#A8740F" },
  prizeName: { marginTop: 3, fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: "#2E2215" },
  prizeMeta: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#8A6A3A", letterSpacing: 0.3 },
  campaign: { marginTop: 12, fontSize: 11.5, color: "rgba(255, 248, 231, 0.42)", textAlign: "center" },
  btnWrap: { marginTop: 16, alignSelf: "center" },
  btn: {
    minWidth: 172,
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 20,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutline: { borderWidth: 1, borderColor: "rgba(241, 221, 164, 0.6)" },
  btnOutlineText: { fontSize: 14, fontWeight: "600", color: CHAMPAGNE },
  btnFilledText: { fontSize: 14, fontWeight: "700", color: "#3A2604" },
  autoClose: { marginTop: 10, fontSize: 11.5, color: "rgba(255, 248, 231, 0.4)" },
});
