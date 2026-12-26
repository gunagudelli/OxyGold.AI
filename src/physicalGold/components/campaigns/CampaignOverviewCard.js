import React, { memo, useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "../ProductImage";
import CampaignCountdown from "./CampaignCountdown";
import { CARD, STAGE_PRESENTATION, TEXT, UI, toneColors } from "./campaignUi";
import { FadeInView, PressableScale, PulseDot } from "./motion";

const DEFAULT_BANNER_RATIO = 1.93; // used only until the real image size is known

// Banner(s) shown whole (contain + the image's own aspect ratio): never cropped or stretched.
function BannerPager({ banners, altText }) {
  const [width, setWidth] = useState(0);
  const [ratio, setRatio] = useState(DEFAULT_BANNER_RATIO);
  const [index, setIndex] = useState(0);

  const firstUrl = banners[0]?.resolvedUrl;
  useEffect(() => {
    setIndex(0);
    setRatio(DEFAULT_BANNER_RATIO);
  }, [firstUrl]);

  const onFirstSize = useCallback((w, h) => setRatio(w / h), []);
  const height = width > 0 ? Math.round(width / ratio) : 0;

  return (
    <View style={styles.bannerWrap} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width > 0 && (
        <ScrollView
          horizontal
          pagingEnabled={banners.length > 1}
          scrollEnabled={banners.length > 1}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / width);
            setIndex(Math.max(0, Math.min(banners.length - 1, i)));
          }}
        >
          {banners.map((b, i) => (
            <View key={String(b.bannerId || i)} accessibilityLabel={b.altText || altText} accessible>
              <ProductImage
                uri={b.resolvedUrl}
                style={{ width, height, backgroundColor: UI.soft }}
                priority={i === 0 ? "high" : "normal"}
                onLoadSize={i === 0 ? onFirstSize : undefined}
              />
            </View>
          ))}
        </ScrollView>
      )}
      {banners.length > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {banners.map((b, i) => (
            <View key={String(b.bannerId || i)} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

// Hero for the selected campaign + draw. `stage` is ACTIVE | UPCOMING | AWAITING_RESULTS | COMPLETED.
function CampaignOverviewCard({
  detail, banners, stage, opensAt, closesAt, offset, selfPickup, cta, onCta,
}) {
  const presentation = STAGE_PRESENTATION[stage] || STAGE_PRESENTATION.COMPLETED;
  const tc = toneColors(presentation.tone);
  const title = detail.campaignName || detail.name;
  const counting = stage === "ACTIVE" || stage === "UPCOMING";

  const chips = [
    // Minimum and winners are listed in "At a glance"; only extras appear here.
    selfPickup ? { icon: "gift-outline", text: "Bonus Pickup Gift" } : null,
  ].filter(Boolean);

  return (
    <FadeInView replayKey={title} scaleFrom={0.97} distance={10} duration={480} style={styles.card}>
      {banners.length > 0 && <BannerPager banners={banners} altText={title || "Campaign banner"} />}

      <View style={styles.body}>
        <View style={styles.badge}>
          {stage === "ACTIVE"
            ? <PulseDot color={tc.fg} />
            : <View style={[styles.badgeDot, { backgroundColor: tc.fg }]} />}
          <Text style={[styles.badgeText, { color: tc.fg }]}>{presentation.label}</Text>
        </View>

        <FadeInView replayKey={title} delay={80} style={styles.titleWrap}>
          <Text style={styles.title}>{title}</Text>
          <View style={styles.rule} />
        </FadeInView>

        {counting ? (
          <CampaignCountdown
            target={stage === "UPCOMING" ? opensAt : closesAt}
            label={stage === "UPCOMING" ? "Purchase opens in" : "Purchase closes in"}
            offset={offset}
          />
        ) : (
          <Text style={styles.closedText}>
            {stage === "COMPLETED" ? "Campaign ended" : "The purchase window has closed."}
          </Text>
        )}

        {chips.length > 0 && (
          <View style={styles.metaRow}>
            {chips.map((c) => (
              <View key={c.text} style={styles.metaChip}>
                <Ionicons name={c.icon} size={12} color={UI.gold} />
                <Text style={styles.metaText}>{c.text}</Text>
              </View>
            ))}
          </View>
        )}

        {cta ? (
          <PressableScale
            containerStyle={styles.ctaContainer}
            scaleTo={0.98}
            style={[styles.cta, cta.disabled && styles.ctaDisabled]}
            disabled={cta.disabled}
            onPress={onCta}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(cta.disabled) }}
          >
            <Ionicons name={cta.icon || (cta.disabled ? "time-outline" : "bag-handle-outline")} size={16} color={cta.disabled ? UI.muted : "#FFFFFF"} />
            <Text style={[styles.ctaText, cta.disabled && styles.ctaTextDisabled]}>{cta.label}</Text>
          </PressableScale>
        ) : null}
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  card: { ...CARD, borderColor: UI.creamLine, overflow: "hidden" },
  bannerWrap: { backgroundColor: UI.soft },
  dots: { position: "absolute", bottom: 8, alignSelf: "center", flexDirection: "row", gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.6)" },
  dotActive: { width: 14, backgroundColor: "#FFFFFF" },
  body: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 10, alignItems: "center", backgroundColor: "#FFFFFF" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6 },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 13, fontWeight: "600" },
  titleWrap: { alignItems: "center", gap: 10, alignSelf: "stretch" },
  title: { ...TEXT.heroTitle, textAlign: "center" },
  rule: { width: 32, height: 2, borderRadius: 1, backgroundColor: UI.creamLine },
  closedText: { fontSize: 12, color: UI.body },
  metaRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 6 },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: UI.line,
  },
  metaText: { fontSize: 12, fontWeight: "600", color: UI.gold },
  ctaContainer: { alignSelf: "stretch", marginTop: 2 },
  cta: {
    flexDirection: "row",
    gap: 8,
    height: 46,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.green,
    marginTop: 2,
  },
  ctaDisabled: { backgroundColor: UI.soft },
  ctaText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  ctaTextDisabled: { color: UI.muted },
});

export default memo(CampaignOverviewCard);
