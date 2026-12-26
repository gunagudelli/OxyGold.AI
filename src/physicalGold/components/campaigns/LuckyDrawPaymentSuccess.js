import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path } from "react-native-svg";
import { fetchMyParticipation } from "../../api/physicalGoldApi";
import { sameId } from "./campaignUi";
import { useReduceMotion } from "./luckyFx";

// Payment success for an order that entered a lucky draw: black-and-gold
// screen, a golden ring + checkmark drawn once, one small burst of gold
// particles, then the order and entry details. No looping animation.
// Data: the order params, the order's campaignEligibility, and the read-only
// my-participation call for the entry code. Nothing here creates or verifies.

const GOLD = "#D4AF37";
const GOLD_SOFT = "#E9CF7A";
const INK = "#F5EFE2";
const MUTED = "#B8AD99";
const LINE = "rgba(212,175,55,0.28)";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const RING_R = 44;
const RING_LEN = 2 * Math.PI * RING_R;
const CHECK_LEN = 64;
const PARTICLES = 12;

const Particles = memo(function Particles({ progress }) {
  const dots = useMemo(
    () =>
      Array.from({ length: PARTICLES }, (_, i) => {
        const a = (i / PARTICLES) * Math.PI * 2 + (i % 2 ? 0.18 : 0);
        const dist = 72 + (i % 3) * 14;
        return { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, size: i % 3 === 0 ? 6 : 4 };
      }),
    [],
  );
  return dots.map((d, i) => (
    <Animated.View
      key={i}
      pointerEvents="none"
      style={[
        styles.particle,
        { width: d.size, height: d.size, borderRadius: d.size / 2 },
        {
          opacity: progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, d.dx] }) },
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, d.dy] }) },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
          ],
        },
      ]}
    />
  ));
});

function GoldCheck({ reduced }) {
  const pop = useRef(new Animated.Value(reduced ? 1 : 0)).current; // native
  const burst = useRef(new Animated.Value(reduced ? 1 : 0)).current; // native
  const ring = useRef(new Animated.Value(reduced ? 0 : RING_LEN)).current; // svg prop
  const check = useRef(new Animated.Value(reduced ? 0 : CHECK_LEN)).current; // svg prop

  useEffect(() => {
    if (reduced) return undefined;
    const anim = Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.timing(ring, { toValue: 0, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.sequence([
        Animated.delay(380),
        Animated.timing(check, { toValue: 0, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      ]),
      Animated.sequence([
        Animated.delay(560),
        Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reduced, pop, ring, check, burst]);

  return (
    <View style={styles.checkWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!reduced ? <Particles progress={burst} /> : null}
      <Animated.View style={[styles.glow, { opacity: pop, transform: [{ scale: pop }] }]} />
      <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <Svg width={108} height={108} viewBox="0 0 108 108">
          <Circle cx={54} cy={54} r={RING_R} stroke="rgba(212,175,55,0.16)" strokeWidth={3} fill="rgba(212,175,55,0.06)" />
          <AnimatedCircle
            cx={54}
            cy={54}
            r={RING_R}
            stroke={GOLD}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${RING_LEN} ${RING_LEN}`}
            strokeDashoffset={ring}
            transform="rotate(-90 54 54)"
          />
          <AnimatedPath
            d="M34 55 L48 69 L75 41"
            stroke={GOLD_SOFT}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`}
            strokeDashoffset={check}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

// Fade + rise for the text blocks, once, after the check.
function Reveal({ delay, reduced, children, style }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) return undefined;
    const a = Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, delay, reduced]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

// Entry code for this draw (read-only). Issued shortly after verification,
// so it is re-read a couple of times before showing "being issued".
function useEntryCode(entry) {
  const [code, setCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const campaignId = entry?.campaignId;
  const drawId = entry?.drawId;
  const eligible = entry?.status === "ELIGIBLE";
  useEffect(() => {
    if (!eligible || campaignId == null || drawId == null) return undefined;
    let cancelled = false;
    setLoading(true);
    (async () => {
      for (const wait of [0, 1500, 3000]) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (cancelled) return;
        const part = await fetchMyParticipation(campaignId, drawId).catch(() => null);
        if (cancelled) return;
        const ok = part && (part.campaignId == null || sameId(part.campaignId, campaignId));
        if (ok && part.entryCode) {
          setCode(String(part.entryCode));
          break;
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [eligible, campaignId, drawId]);
  return { code, loading };
}

const ENTRY_LINE = {
  ELIGIBLE: "You're in! Your entry is confirmed for this draw.",
  IN_PROGRESS: "This order counts toward the draw. Reach the minimum weight before entries close to qualify.",
  PENDING_PAYMENT: "Your entry is awaiting payment verification.",
};

export default function LuckyDrawPaymentSuccess({
  entry,
  orderNumber,
  totalAmount,
  paymentMode,
  invoiceReady,
  invoiceOpening,
  onViewEntry,
  onWatchDraw,
  onShopEligible,
  onViewOrder,
  orderOpening,
  onViewInvoice,
  onContinue,
}) {
  const reduced = useReduceMotion();
  const { code, loading } = useEntryCode(entry);
  const eligible = entry?.status === "ELIGIBLE";
  const amount = Number(totalAmount);
  // Website rule: entry confirmed (or the order belongs to a draw) → Watch Live
  // Draw for that draw; otherwise → Shop Eligible Products for this campaign.
  const canWatch = Boolean(entry?.campaignId != null && (eligible || code || entry?.drawId != null));

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0A08" />
      <LinearGradient colors={["#0B0A08", "#17130B", "#0B0A08"]} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <GoldCheck reduced={reduced} />

          <Reveal delay={620} reduced={reduced} style={styles.center}>
            <Text style={styles.kicker}>PAYMENT SUCCESSFUL</Text>
            <Text accessibilityRole="header" style={styles.title}>Order confirmed</Text>
            <Text style={styles.subtitle}>{ENTRY_LINE[entry?.status] || "Your order has been placed successfully."}</Text>
          </Reveal>

          <Reveal delay={780} reduced={reduced} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.label}>Order number</Text>
              <Text style={styles.value} numberOfLines={1} selectable>{orderNumber || "—"}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Amount paid</Text>
              <Text style={styles.value}>{Number.isFinite(amount) ? `₹${amount.toLocaleString("en-IN")}` : "—"}</Text>
            </View>
            {paymentMode ? (
              <View style={styles.row}>
                <Text style={styles.label}>Paid via</Text>
                <Text style={styles.value}>{paymentMode}</Text>
              </View>
            ) : null}

            <View style={styles.rule} />

            <View style={styles.drawHead}>
              <Ionicons name="trophy-outline" size={14} color={GOLD} />
              <Text style={styles.drawKicker}>LUCKY DRAW</Text>
            </View>
            <Text style={styles.campaign} numberOfLines={2}>
              {String(entry?.campaignName || "Lucky Draw").replace(/_/g, "_​")}
            </Text>

            {eligible ? (
              <View style={styles.codeBox}>
                <Ionicons name="ticket-outline" size={15} color={GOLD} />
                <Text style={styles.codeLabel}>Entry code</Text>
                {code ? (
                  <Text style={styles.code} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} selectable>
                    {code}
                  </Text>
                ) : loading ? (
                  <ActivityIndicator size="small" color={GOLD} style={styles.codeSpin} />
                ) : (
                  <Text style={styles.codePending}>Being issued · see My Entries</Text>
                )}
              </View>
            ) : null}
          </Reveal>

          <Reveal delay={920} reduced={reduced} style={styles.actions}>
            {canWatch ? (
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => onWatchDraw?.(entry.campaignId, entry.drawId)}
                activeOpacity={0.85}
              >
                <Ionicons name="trophy-outline" size={16} color="#1A1408" />
                <Text style={styles.primaryText}>Watch Live Draw</Text>
                <Ionicons name="arrow-forward" size={16} color="#1A1408" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={() => (entry?.campaignId != null ? onShopEligible?.(entry.campaignId) : onContinue?.())}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryText}>Shop Eligible Products</Text>
                <Ionicons name="arrow-forward" size={16} color="#1A1408" />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.secondaryBtn}
              onPress={onViewOrder}
              disabled={orderOpening}
              activeOpacity={0.85}
            >
              {orderOpening ? <ActivityIndicator size="small" color={GOLD} /> : <Text style={styles.secondaryText}>View Order Details</Text>}
            </TouchableOpacity>
            <View style={styles.links}>
              <TouchableOpacity accessibilityRole="button" onPress={onViewEntry} hitSlop={10}>
                <Text style={styles.link}>View My Entry</Text>
              </TouchableOpacity>
              <View style={styles.linkSep} />
              {invoiceReady ? (
                <TouchableOpacity accessibilityRole="button" onPress={onViewInvoice} disabled={invoiceOpening} hitSlop={10}>
                  <Text style={styles.link}>{invoiceOpening ? "Opening…" : "View Invoice"}</Text>
                </TouchableOpacity>
              ) : null}
              {invoiceReady ? <View style={styles.linkSep} /> : null}
              <TouchableOpacity accessibilityRole="button" onPress={onContinue} hitSlop={10}>
                <Text style={styles.link}>Continue Shopping</Text>
              </TouchableOpacity>
            </View>
          </Reveal>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0B0A08" },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 24 },
  center: { alignItems: "center" },
  checkWrap: { alignSelf: "center", width: 108, height: 108, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  glow: { position: "absolute", width: 120, height: 120, borderRadius: 60, backgroundColor: "rgba(212,175,55,0.10)" },
  particle: { position: "absolute", backgroundColor: GOLD_SOFT },
  kicker: { fontSize: 12, fontWeight: "600", letterSpacing: 1.4, color: GOLD },
  title: { marginTop: 6, fontSize: 22, fontWeight: "700", color: INK },
  subtitle: { marginTop: 6, fontSize: 14, lineHeight: 19, color: MUTED, textAlign: "center", maxWidth: 320 },
  card: {
    marginTop: 22,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: "rgba(255,255,255,0.04)",
    padding: 16,
    gap: 10,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  label: { fontSize: 13, color: MUTED },
  value: { flexShrink: 1, fontSize: 14, fontWeight: "600", color: INK, fontVariant: ["tabular-nums"] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: LINE, marginVertical: 2 },
  drawHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  drawKicker: { fontSize: 11, fontWeight: "600", letterSpacing: 1.2, color: GOLD },
  campaign: { fontSize: 16, lineHeight: 21, fontWeight: "600", color: INK },
  codeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: "rgba(212,175,55,0.08)",
  },
  codeLabel: { fontSize: 13, color: MUTED },
  code: { flex: 1, textAlign: "right", fontSize: 14, fontWeight: "700", letterSpacing: 0.4, color: GOLD_SOFT },
  codeSpin: { marginLeft: "auto" },
  codePending: { flex: 1, textAlign: "right", fontSize: 13, color: MUTED },
  actions: { marginTop: 22, gap: 10 },
  primaryBtn: {
    height: 46,
    borderRadius: 10,
    backgroundColor: GOLD,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontSize: 14, fontWeight: "600", color: "#1A1408" },
  secondaryBtn: { height: 46, borderRadius: 10, borderWidth: 1, borderColor: GOLD, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontSize: 14, fontWeight: "600", color: GOLD },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 14, rowGap: 8, marginTop: 6 },
  link: { fontSize: 13, fontWeight: "500", color: MUTED },
  linkSep: { width: 1, height: 12, backgroundColor: LINE },
});
