import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import * as pgTheme from "../theme";

function formatCountdown(targetIso) {
  if (!targetIso) return null;
  const diff = Date.parse(targetIso) - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export default function CampaignSpotlightCard({ campaign, onPress }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(-1)).current;
  const [, setTick] = useState(0);

  const statusUpper = String(campaign?.displayStatus || campaign?.status || "").toUpperCase();
  const isLive = statusUpper === "ACTIVE" || statusUpper === "LIVE";
  const isUpcoming = statusUpper === "UPCOMING";
  const targetDate = isUpcoming ? campaign?.purchaseStartsAt : campaign?.purchaseEndsAt;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.45,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const shimmer = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: -1,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    shimmer.start();
    return () => {
      pulse.stop();
      shimmer.stop();
    };
  }, [pulseAnim, shimmerAnim]);

  useEffect(() => {
    if (!targetDate) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [targetDate]);

  const countdown = (isLive || isUpcoming) ? formatCountdown(targetDate) : null;
  const title = campaign?.campaignName || campaign?.name || "Gold Campaigns & Lucky Draw";
  const minGrams = campaign?.minimumWeightGrams;
  const badgeText = isLive ? "LIVE DRAW" : isUpcoming ? "UPCOMING" : "LUCKY DRAW";
  const subtitle = countdown
    ? `${isUpcoming ? "Starts in" : "Ends in"} ${countdown}${minGrams ? ` · Min ${minGrams}g` : ""}`
    : minGrams
      ? `Buy min ${minGrams}g eligible gold/silver to enter`
      : "Buy eligible gold & silver to win bonus rewards";

  const shimmerTranslate = shimmerAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-220, 380],
  });
  const rawBanner = campaign?.primaryBanner?.url || campaign?.banners?.[0]?.url || campaign?.imageUrl;
  const bannerUrl = rawBanner ? resolveImageUrl(rawBanner) : null;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Gold Campaigns and Lucky Draw"
      onPress={onPress}
      activeOpacity={0.9}
      style={styles.wrap}
    >
      <LinearGradient
        colors={["#2B1D13", "#3D291A", "#573B25"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shimmerBeam,
            { transform: [{ translateX: shimmerTranslate }, { rotate: "18deg" }] },
          ]}
        />

        <View style={styles.topRow}>
          <View style={styles.badge}>
            <View style={styles.dotWrap}>
              {isLive && (
                <Animated.View
                  style={[
                    styles.dotHalo,
                    { transform: [{ scale: pulseAnim }] },
                  ]}
                />
              )}
              <View style={[styles.dotCore, isLive ? styles.dotLive : styles.dotGold]} />
            </View>
            <Text style={styles.badgeText}>{badgeText}</Text>
          </View>

          <View style={styles.ctaPill}>
            <Text style={styles.ctaText}>{isLive ? "Join Now" : "Explore"}</Text>
            <Ionicons name="arrow-forward" size={13} color="#2B1D13" />
          </View>
        </View>

        <View style={styles.body}>
          {bannerUrl ? (
            <Image source={{ uri: bannerUrl }} style={styles.bannerThumb} resizeMode="cover" />
          ) : (
            <View style={styles.iconOrb}>
              <Ionicons name="trophy" size={20} color="#F7D57A" />
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: pgTheme.space.lg,
    marginTop: pgTheme.space.md,
    marginBottom: pgTheme.space.xs,
    borderRadius: 16,
    shadowColor: "#2B1D13",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  card: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.45)",
    overflow: "hidden",
    gap: 10,
  },
  shimmerBeam: {
    position: "absolute",
    top: -30,
    bottom: -30,
    width: 72,
    backgroundColor: "rgba(255, 224, 140, 0.08)",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.35)",
  },
  dotWrap: {
    width: 10,
    height: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dotHalo: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(74, 222, 128, 0.45)",
  },
  dotCore: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotLive: { backgroundColor: "#4ADE80" },
  dotGold: { backgroundColor: "#F7D57A" },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#F7D57A",
    letterSpacing: 0.9,
  },
  ctaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F7D57A",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
  },
  ctaText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#2B1D13",
  },
  body: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconOrb: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(212, 175, 55, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerThumb: {
    width: 56,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.4)",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.1,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#E8DAC5",
  },
});
