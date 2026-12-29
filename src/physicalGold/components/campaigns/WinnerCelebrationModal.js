import React, { memo, useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Easing, Modal, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSelector } from "react-redux";
import Svg, { Defs, Ellipse, G, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import ProductImage from "../ProductImage";
import { getUserProfile } from "../../api/physicalGoldApi";
import { usePrizePhoto } from "./prizePhoto";
import { selectUserId } from "../../../store/authSlice";
import GrandPrizeRibbon from "./GrandPrizeRibbon";
import { Confetti, useReduceMotion } from "./luckyFx";
import { GoldBursts, GoldDust, LightRays, Shockwave, StageGlow, goldBurstsDuration } from "./winnerFx";
import SoundToggle from "./SoundToggle";
import { playLuckySound, preloadLuckySounds, stopLuckySounds } from "./luckySound";
import useAppActive from "../../hooks/useAppActive";

// Winner announcement after the wheel stops (and from the results list).
// Announcement: golden firework bursts on a dark stage with a warm light pool
// first, then the card rises in (gold-framed) with a golden shockwave, turning
// light rays, more golden bursts around it, floating gold sparkles and gold
// confetti; the winner's name scales in with a sweep of light. The card itself
// is unchanged: 3D golden trophy, the winner's name, rank · entry in gold, and
// the actual prize photo (GRAND PRIZE ribbon for rank 1). Dark emerald with
// champagne-gold accents. Burst sounds only — no rocket-launch sound. It cannot be closed (and does not auto-close)
// until the celebration has played. All data is the published result (`info`
// from winnerInfo() in LiveDrawModal); nothing is computed here.

const EMERALD = ["#0B3B29", "#072A1D", "#041A12"];
const CHAMPAGNE = "#F1DDA4";
const CHAMPAGNE_SOFT = "rgba(241, 221, 164, 0.62)";
const IVORY = "#FFF8E7";
const CONFETTI = ["#F3DFA2", "#E2B84F", "#C9962B", "#FFE9A8", "#D4AF37", "#FFF6DA"];
const OPENING_BURSTS = 7; // golden bursts before the card
const OPENING_SPACING = 360;
const REVEAL_MS = goldBurstsDuration(OPENING_BURSTS, OPENING_SPACING) - 900; // card rises as the last bursts open
const ENCORE_BURSTS = 8; // golden bursts around the card once the name is shown
const ENCORE_SPACING = 480;
const SETTLE_MS = goldBurstsDuration(ENCORE_BURSTS, ENCORE_SPACING) + 300; // celebration done → close / auto-close allowed
const FRAME = ["#FFF1C1", "#D9A637", "#8A6418", "#E8C15A", "#FFF1C1"]; // gold frame around the card

// The winner's name: scales in just after the card, with a golden glow and a
// soft sweep of light across it (twice). Text stays fully readable.
function NameReveal({ start, reduced, children }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    if (reduced || !start) return undefined;
    const a = Animated.parallel([
      Animated.sequence([
        Animated.delay(320),
        Animated.spring(v, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(1400),
        Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    a.start();
    return () => a.stop();
  }, [reduced, start, v, sweep]);
  const band = Math.max(60, w * 0.35);
  return (
    <Animated.View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{
        alignSelf: "stretch",
        opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
      }}
    >
      {children}
      {!reduced && w > 0 ? (
        <View pointerEvents="none" style={styles.sweepClip}>
          <Animated.View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              width: band,
              transform: [
                { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-band * 1.5, w + band * 0.5] }) },
                { skewX: "-20deg" },
              ],
            }}
          >
            <LinearGradient
              colors={["rgba(255,241,193,0)", "rgba(255,241,193,0.32)", "rgba(255,241,193,0)"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>
      ) : null}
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

// Soft light rays behind the trophy (drawn once, turn slowly, then rest).
const Rays = memo(function Rays({ size }) {
  const n = 14;
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="rayFade" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={CHAMPAGNE} stopOpacity="0.55" />
          <Stop offset="1" stopColor={CHAMPAGNE} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <G>
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          const w = Math.PI / n / 2.6;
          const p = (ang) => `${r + Math.cos(ang) * r} ${r + Math.sin(ang) * r}`;
          return <Path key={i} d={`M${r} ${r} L${p(a - w)} L${p(a + w)} Z`} fill="url(#rayFade)" />;
        })}
      </G>
    </Svg>
  );
});

// Trophy entrance: drops in with a springy scale, the halo and rays fade in
// and turn a little, two sparkles twinkle once. No loop.
function TrophyEntrance({ reduced, size, start }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const halo = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const twinkle = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced || !start) return undefined;
    const a = Animated.parallel([
      Animated.sequence([
        Animated.delay(180),
        Animated.spring(v, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }),
      ]),
      Animated.timing(halo, { toValue: 1, duration: 3200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(twinkle, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    a.start();
    return () => a.stop();
  }, [reduced, start, v, halo, twinkle]);
  const raySize = size * 1.9;
  const sparkle = {
    opacity: twinkle.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 0] }),
    transform: [{ scale: twinkle.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.2, 1.15, 0.8] }) }],
  };
  return (
    <View
      style={[styles.trophyWrap, { width: raySize, height: size * 1.18 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.rays,
          {
            width: raySize,
            height: raySize,
            top: (size * 1.18 - raySize) / 2,
            opacity: halo.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 0.55] }),
            transform: [{ rotate: halo.interpolate({ inputRange: [0, 1], outputRange: ["-12deg", "18deg"] }) }],
          },
        ]}
      >
        <Rays size={raySize} />
      </Animated.View>
      <Animated.View
        style={[
          styles.glow,
          {
            width: size * 1.05,
            height: size * 1.05,
            borderRadius: size * 0.525,
            opacity: halo.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0.8] }),
          },
        ]}
      />
      <Animated.View
        style={{
          opacity: v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) },
          ],
        }}
      >
        <Trophy size={size} />
      </Animated.View>
      {!reduced ? (
        <>
          <Animated.Text style={[styles.sparkle, { top: size * 0.08, right: raySize * 0.26 }, sparkle]}>✦</Animated.Text>
          <Animated.Text style={[styles.sparkle, styles.sparkleSmall, { top: size * 0.62, left: raySize * 0.24 }, sparkle]}>✦</Animated.Text>
        </>
      ) : null}
    </View>
  );
}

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
      if (celebrate) playLuckySound("win");
      return undefined;
    }
    setRevealed(false);
    setSettled(false);
    pop.setValue(0);
    const t1 = setTimeout(() => {
      setRevealed(true);
      playLuckySound("win");
      Animated.spring(pop, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start();
    }, REVEAL_MS);
    const t2 = setTimeout(() => setSettled(true), REVEAL_MS + SETTLE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      pop.stopAnimation();
    };
  }, [visible, show, celebrate, pop, appActive]);

  // Closing (or leaving) stops every draw sound.
  useEffect(() => {
    if (visible) preloadLuckySounds();
    else stopLuckySounds();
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
  const trophySize = compact ? 84 : 104;
  const prizeSize = compact ? 104 : 124;
  const cardWidth = Math.min(width - 32, 400);
  const grand = Number(info.rank) === 1;
  const autoClosing = Boolean(autoCloseSec) && !isCurrentUserWinner && settled;
  const name = (isCurrentUserWinner && ownName) || info.name;
  const primary =
    isCurrentUserWinner && onClaimPrize
      ? { label: claimAvailable ? "Claim your prize" : "View prize status", onPress: onClaimPrize, filled: true }
      : onViewWinners
        ? { label: "View winners", onPress: onViewWinners, filled: false }
        : null;
  const translateY = pop.interpolate({ inputRange: [0, 1], outputRange: [36, 0] });
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={settled ? onClose : () => {}}>
      <View style={styles.stage}>
        <StageGlow width={width} height={height} centerY={height / 2} strength={revealed ? 1 : 0.6} />
        {revealed && celebrate ? <LightRays size={Math.max(width, height) * 1.25} centerY={height / 2} /> : null}
        {show && celebrate ? <GoldDust count={revealed ? 34 : 18} /> : null}
        {show ? <GoldBursts bursts={OPENING_BURSTS} spacing={OPENING_SPACING} sound scale={1.5} /> : null}
        {show && revealed ? <Shockwave centerY={height / 2} size={Math.min(width * 0.6, 240)} start /> : null}
        {show && revealed ? <GoldBursts bursts={ENCORE_BURSTS} spacing={ENCORE_SPACING} startDelay={150} sound zone="frame" scale={1.1} /> : null}
        {show && revealed ? <Confetti colors={CONFETTI} count={30} waves={2} scale={0.8} delay={250} /> : null}

        {revealed ? (
          <Animated.View style={[styles.cardGlow, { width: cardWidth, opacity: pop, transform: [{ translateY }, { scale }] }]}>
            <LinearGradient colors={FRAME} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.frame}>
            <LinearGradient colors={EMERALD} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.card, compact && styles.cardCompact]}>
              {celebrate ? (
                <SoundToggle color={CHAMPAGNE} background="rgba(241,221,164,0.10)" size={30} style={styles.sound} />
              ) : null}
              {settled ? (
                <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
                  <Ionicons name="close" size={17} color={CHAMPAGNE} />
                </TouchableOpacity>
              ) : null}

              <TrophyEntrance reduced={!show} size={trophySize} start={revealed} />

              <Text style={styles.kicker}>{isCurrentUserWinner ? "YOU WON" : "LUCKY DRAW WINNER"}</Text>
              <NameReveal start={revealed} reduced={!show}>
                <Text accessibilityRole="header" style={[styles.name, compact && styles.nameCompact]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {name}
                </Text>
              </NameReveal>
              <Text style={styles.rankLine}>
                <Text style={styles.rank}>Rank #{info.rank}</Text>
                <Text style={styles.dot}>{"   ·   "}</Text>
                {info.entryLabel}
              </Text>

              {info.rewardName ? (
                <>
                  <LinearGradient
                    colors={["rgba(241,221,164,0)", "rgba(241,221,164,0.55)", "rgba(241,221,164,0)"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.rule}
                  />
                  <View style={{ width: prizeSize, height: prizeSize }}>
                    <View style={[styles.prizeTile, { width: prizeSize, height: prizeSize, borderRadius: prizeSize * 0.16 }]}>
                      {prizePhoto ? (
                        <ProductImage uri={prizePhoto} style={{ width: prizeSize * 0.8, height: prizeSize * 0.8, marginTop: grand ? 10 : 0 }} />
                      ) : (
                        <Ionicons name="gift" size={34} color="#A8740F" />
                      )}
                    </View>
                    {grand ? <GrandPrizeRibbon size="lg" /> : null}
                  </View>
                  <Text style={styles.prizeName} numberOfLines={2}>{info.rewardName}</Text>
                  {info.rewardMeta ? <Text style={styles.prizeMeta} numberOfLines={1}>{info.rewardMeta}</Text> : null}
                </>
              ) : null}

              {campaignName ? <Text style={styles.campaign} numberOfLines={1}>{campaignName}</Text> : null}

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
  stage: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#030806" },
  // Gold frame + warm glow around the card.
  cardGlow: {
    borderRadius: 26,
    backgroundColor: "#0B3B29", // needed for the Android glow (elevation)
    shadowColor: "#F2CF6B",
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 18,
  },
  frame: { borderRadius: 26, padding: 1.6 },
  sweepClip: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  card: {
    alignItems: "center",
    borderRadius: 24.5,
    paddingTop: 14,
    paddingBottom: 18,
    paddingHorizontal: 22,
    overflow: "hidden",
  },
  cardCompact: { paddingTop: 8, paddingBottom: 14 },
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
  sound: { position: "absolute", top: 12, left: 12, zIndex: 2 },
  trophyWrap: { alignItems: "center", justifyContent: "center" },
  rays: { position: "absolute" },
  glow: { position: "absolute", backgroundColor: "rgba(241, 221, 164, 0.13)" },
  sparkle: { position: "absolute", color: CHAMPAGNE, fontSize: 14 },
  sparkleSmall: { fontSize: 10 },
  kicker: { marginTop: 2, fontSize: 11, fontWeight: "700", letterSpacing: 2.4, color: CHAMPAGNE_SOFT },
  name: {
    marginTop: 6,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    color: IVORY,
    textAlign: "center",
    letterSpacing: 0.4,
    textShadowColor: "rgba(242, 207, 107, 0.55)",
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  nameCompact: { fontSize: 24, lineHeight: 30 },
  rankLine: { marginTop: 6, fontSize: 13.5, fontWeight: "600", color: CHAMPAGNE_SOFT, textAlign: "center" },
  rank: { fontWeight: "800", color: CHAMPAGNE, letterSpacing: 0.3 },
  dot: { color: "rgba(241, 221, 164, 0.35)" },
  rule: { alignSelf: "stretch", height: 1, marginTop: 16, marginBottom: 16 },
  prizeTile: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#FBF4E0",
    borderWidth: 1,
    borderColor: "rgba(241, 221, 164, 0.7)",
  },
  prizeName: { marginTop: 12, fontSize: 16, lineHeight: 21, fontWeight: "600", color: IVORY, textAlign: "center" },
  prizeMeta: { marginTop: 3, fontSize: 12.5, color: CHAMPAGNE_SOFT, textAlign: "center" },
  campaign: { marginTop: 10, fontSize: 12, color: "rgba(255, 248, 231, 0.45)", textAlign: "center" },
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
