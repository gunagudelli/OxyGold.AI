  import React, { memo, useCallback, useEffect, useRef, useState } from "react";
  import {
    FlatList,
    Image as RNImage,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
  } from "react-native";
  import { requireOptionalNativeModule } from "expo";
  import { Ionicons } from "@expo/vector-icons";
  import { useIsFocused } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
  import { resolveImageUrl } from "../utils/resolveImageUrl";
  import { unsignedUrl } from "../utils/stableData";
  import * as pgTheme from "../theme";
  import { campaignCustomerStage } from "./campaigns/campaignUi";

  // expo-image (cached, no flicker) when the installed native build includes it;
  // otherwise React Native's Image. Requiring expo-image without its native
  // module crashes the app, so it is only loaded after this check.
  const ExpoImage = requireOptionalNativeModule("ExpoImage")
    ? require("expo-image").Image
    : null;

  // Natural width/height ratio per banner (keyed by its URL without the signing
// query, which changes on every fetch), so portrait banners get the compact
// layout and a re-render never jumps. The carousel listens for new ratios.
const ratioCache = new Map();
const ratioSubs = new Set();
const ratioKey = (url) => unsignedUrl(url);
const getRatio = (url) => (url ? ratioCache.get(ratioKey(url)) : undefined);
const setRatio = (url, r) => {
  const key = ratioKey(url);
  if (Math.abs((ratioCache.get(key) ?? 0) - r) < 0.01) return;
  ratioCache.set(key, r);
  ratioSubs.forEach((fn) => fn());
};
// Box shapes the banner may take (wide web strips included).
const MIN_BOX = 1.6;
const MAX_BOX = 4.4;
const landscapeRatio = (r) => Math.min(MAX_BOX, Math.max(MIN_BOX, r));
const isPortrait = (r) => Number.isFinite(r) && r < 1.1;
// A banner fills its box edge to edge only when that trims at most 15% of it;
// a very different shape is shown whole on cream instead (text never cut off).
const FILL_MAX_TRIM = 0.15;
// Fill (cover) only when the banner is practically the box's shape (≤3% would be
// trimmed), so nothing visible is cut off. Every other banner is shown whole and
// the leftover space is filled with a soft blurred copy of itself (no cream bands).
const FILL_MAX_CROP = 0.03;
const fillsBox = (r, box) => Number.isFinite(r) && r > 0 && 1 - Math.min(r, box) / Math.max(r, box) <= FILL_MAX_CROP;
const bannerUrlOf = (campaign) => {
  const raw = campaign?.primaryBanner?.url || campaign?.banners?.[0]?.url || campaign?.imageUrl;
  return raw ? resolveImageUrl(raw) : null;
};

// Banner shown whole ("contain"), or with `fill` covering the box edge to edge
// (only for banners the box's shape, see fillsBox). With `backdrop`, the space
// around a contained banner shows a blurred, softened copy of the same banner,
// so a wide strip or a taller banner never leaves blank bands in the box.
const BACKDROP = { ...StyleSheet.absoluteFillObject, backgroundColor: pgTheme.colors.ivory };
const BLUR_VEIL = { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(255,255,255,0.18)" };
function BannerImage({ uri, style, onRatio, onFail, backdrop = false, fill = false }) {
  if (ExpoImage) {
    return (
      <>
        {backdrop ? <View style={BACKDROP} /> : null}
        {backdrop && !fill ? (
          <>
            <ExpoImage
              source={{ uri }}
              style={StyleSheet.absoluteFillObject}
              contentFit="cover"
              blurRadius={18}
              cachePolicy="memory-disk"
              transition={200}
              recyclingKey={`blur-${uri}`}
              accessible={false}
            />
            <View style={BLUR_VEIL} />
          </>
        ) : null}
        <ExpoImage
          source={{ uri }}
          style={style}
          contentFit={fill ? "cover" : "contain"}
          cachePolicy="memory-disk"
          transition={200}
          recyclingKey={uri}
          onLoad={(e) => onRatio?.(e?.source?.width / e?.source?.height)}
          onError={onFail}
          accessibilityIgnoresInvertColors
        />
      </>
    );
  }
  return (
    <>
      {backdrop ? <View style={BACKDROP} /> : null}
      {backdrop && !fill ? (
        <>
          <RNImage source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" blurRadius={18} accessible={false} />
          <View style={BLUR_VEIL} />
        </>
      ) : null}
      <RNImage
        source={{ uri }}
        style={style}
        resizeMode={fill ? "cover" : "contain"}
        fadeDuration={150}
        onLoad={(e) => onRatio?.(e?.nativeEvent?.source?.width / e?.nativeEvent?.source?.height)}
        onError={onFail}
        accessibilityIgnoresInvertColors
      />
    </>
  );
}

// Missing / failed banner: soft champagne panel with a gold trophy and label.
function BannerFallback({ compact }) {
  return (
    <LinearGradient colors={FALLBACK_BG} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fallback}>
      <Ionicons name="trophy-outline" size={compact ? 26 : 32} color={GOLD_ACCENT} />
      <Text style={styles.fallbackKicker}>OXYGOLD.AI</Text>
      {!compact ? <Text style={styles.fallbackText}>Lucky Draw</Text> : null}
    </LinearGradient>
  );
}

// "Live now" label: small steady mint dot + text (no blinking).
  function LiveBadge() {
    return (
      <View style={styles.liveRow} accessibilityLabel="Entries open">
        <View style={styles.liveDot} />
        <Text style={styles.liveText}>ENTRIES OPEN</Text>
      </View>
    );
  }

  function formatCountdown(targetIso, now = Date.now()) {
    if (!targetIso) return null;
    const diff = Date.parse(targetIso) - now;
    if (!Number.isFinite(diff) || diff <= 0) return null;
    const totalSec = Math.floor(diff / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (d > 0)
      return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
    return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }

  // Time left as [value, unit] pairs: "1d 04h 12m 09s" over a day, else "04h 12m 09s".
  function countdownParts(targetIso, now = Date.now()) {
    if (!targetIso) return null;
    const diff = Date.parse(targetIso) - now;
    if (!Number.isFinite(diff) || diff <= 0) return null;
    const totalSec = Math.floor(diff / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    const p2 = (n) => String(n).padStart(2, "0");
    return d > 0
      ? [[String(d), "d"], [p2(h), "h"], [p2(m), "m"], [p2(sec), "s"]]
      : [[p2(h), "h"], [p2(m), "m"], [p2(sec), "s"]];
  }

  // Only this row re-renders while counting, once a second (seconds are always shown).
  // It stops ticking while its screen is in the background and catches up on return.
  // Small caps label, then each unit in its own dark chip.
  const CountdownText = memo(function CountdownText({ target, prefix }) {
    const focused = useIsFocused();
    const [now, setNow] = useState(Date.now);
    const parts = countdownParts(target, now);
    useEffect(() => {
      if (focused) setNow(Date.now());
    }, [focused]);
    useEffect(() => {
      if (!parts || !focused) return undefined;
      const id = setTimeout(
        () => setNow(Date.now()),
        1000 - (Date.now() % 1000),
      );
      return () => clearTimeout(id);
    }, [now, !parts, focused]);
    if (!parts) return null;
    return (
      <View style={styles.countRow} accessibilityLabel={`${prefix} ${formatCountdown(target, now) || ""}`}>
        <Ionicons name="time-outline" size={13} color={DETAIL} />
        <Text style={styles.countLabel}>{String(prefix).toUpperCase()}</Text>
        <View style={styles.chips}>
          {parts.map(([v, u]) => (
            <View key={u} style={styles.chip}>
              <Text style={styles.chipValue}>{v}</Text>
              <Text style={styles.chipUnit}>{u}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  });

  // Home "Lucky Draw" banner: campaign image on top, white info section below.
  function CampaignSpotlightCard({
    campaign,
    onPress,
    style,
    signedOut = false,
    fixedRatio, // carousel: same box for every banner so the row never jumps
  }) {
    // Same stage field (customerStage) the Campaigns screen uses.
    const stage = campaign ? campaignCustomerStage(campaign) : null;
    const isLive = stage === "ACTIVE";
    const isUpcoming = stage === "UPCOMING";
    const targetDate = isUpcoming
      ? campaign?.purchaseStartsAt
      : campaign?.purchaseEndsAt;
    const targetMs = Date.parse(targetDate);

    // The card itself re-renders once, when the window ends (the countdown text ticks on its own).
    const [ended, setEnded] = useState(
      () => Number.isFinite(targetMs) && targetMs <= Date.now(),
    );
    useEffect(() => {
      const left = targetMs - Date.now();
      setEnded(Number.isFinite(targetMs) && left <= 0);
      if (!Number.isFinite(targetMs) || left <= 0 || left > 2147483647)
        return undefined;
      const id = setTimeout(() => setEnded(true), left + 50);
      return () => clearTimeout(id);
    }, [targetMs]);

    const hasCountdown =
      (isLive || isUpcoming) && Number.isFinite(targetMs) && !ended;
    // Purchase window just ended on this device (Home refetches and drops it a moment later).
    const justClosed = isLive && ended;
    // Live Draw tab (purchase closed, draw pending) and Winners tab (results published).
    const isAwaiting = stage === "AWAITING_RESULTS" || justClosed;
    const isDone = stage === "COMPLETED";
    const winnerCount =
      campaign?.configuredWinnerCount ||
      (Array.isArray(campaign?.rankRewards) ? campaign.rankRewards.length : 0);
    const title =
      campaign?.campaignName || campaign?.name || "Gold Campaigns & Lucky Draw";
    const minGrams = campaign?.minimumWeightGrams;
  // Names without spaces (e.g. "Test_Campaign_24_12") would break mid-word: keep on one line.
  const oneWord = !/\s/.test(String(title).trim());
    const statusText = isAwaiting
      ? "Awaiting lucky draw"
      : isDone
        ? "Winners announced"
        : isLive
          ? "Live now"
          : isUpcoming
            ? "Opening soon"
            : "Lucky Draw";
    const drawFacts = [
      campaign?.minimumWeightGrams ? `Min ${campaign.minimumWeightGrams}g` : null,
      winnerCount
        ? `${winnerCount} ${winnerCount === 1 ? "Winner" : "Winners"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const timeLine = signedOut
      ? "Sign in to join live gold & silver lucky draws"
      : isAwaiting
        ? `Purchase closed${drawFacts ? ` · ${drawFacts}` : " · Draw coming soon"}`
        : isDone
          ? `Results are out${drawFacts ? ` · ${drawFacts}` : ""}`
          : hasCountdown
            ? `${isUpcoming ? "Opens in" : "Closes in"} ${formatCountdown(targetDate) || ""}`
            : minGrams
              ? `Buy min ${minGrams}g eligible gold/silver to enter`
              : "Buy eligible gold & silver to enter";

    const bannerUrl = bannerUrlOf(campaign);
    const [rawRatio, setRawRatio] = useState(() => getRatio(bannerUrl) ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setRawRatio(getRatio(bannerUrl) ?? null);
    setFailed(false);
  }, [bannerUrl]);
  const onRatio = useCallback(
    (r) => {
      if (!Number.isFinite(r) || r <= 0) return;
      setRatio(bannerUrl, r);
      setRawRatio((prev) => (prev != null && Math.abs(prev - r) < 0.01 ? prev : r));
    },
    [bannerUrl],
  );
  const onFail = useCallback(() => setFailed(true), []);
  const showImage = Boolean(bannerUrl) && !failed;

  const ctaLabel = signedOut
      ? "Sign in"
      : isAwaiting
        ? "View status"
        : isDone
          ? "View winners"
          : isLive
            ? "Join now"
            : "Explore";

    // Details line: countdown (only this text ticks) or purchase facts. Never cut short.
  const details = hasCountdown ? (
    <CountdownText target={targetDate} prefix={isUpcoming ? "Opens in" : "Closes in"} />
  ) : (
    <Text style={styles.details} numberOfLines={2}>
      {timeLine}
    </Text>
  );
  // Status on its own line: green only when live.
  const status =
    isLive && !isAwaiting ? (
      <LiveBadge />
    ) : (
      <View style={styles.liveRow}>
        <View style={[styles.dot, isAwaiting && styles.dotAwaiting]} />
        <Text style={[styles.statusText, isAwaiting && styles.statusAwaiting]}>{statusText}</Text>
      </View>
    );
  const info = (
    <>
      {status}
      <Text style={styles.title} numberOfLines={oneWord ? 1 : 2} adjustsFontSizeToFit={oneWord} minimumFontScale={0.75}>
        {title}
      </Text>
      {details}
    </>
  );
  const button = (extra) => (
    <View style={[styles.btn, extra]}>
      <Text style={styles.btnText} numberOfLines={1}>
        {ctaLabel}
      </Text>
    </View>
  );

  if (signedOut) {
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Lucky draw: ${title}`} onPress={onPress} activeOpacity={0.88} style={[styles.wrap, style]}>
        <View style={[styles.card, styles.row]}>
          <View style={styles.compactMedia}>
            <BannerFallback compact />
          </View>
          <View style={styles.compactInfo}>
            {info}
            {button(styles.btnStart)}
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Portrait banner: compact image-left, text-right layout (no tall empty box).
  if (showImage && isPortrait(rawRatio)) {
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Lucky draw: ${title}. ${timeLine}`} onPress={onPress} activeOpacity={0.88} style={[styles.wrap, style]}>
        <View style={[styles.card, styles.row, styles.fill]}>
          <View style={styles.compactMedia}>
            <BannerImage uri={bannerUrl} style={styles.image} onRatio={onRatio} onFail={onFail} backdrop />
          </View>
          <View style={styles.compactInfo}>
            {info}
            {button(styles.btnStart)}
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Landscape banner (or fallback): image whole on top, white info section below.
  const heroRatio = fixedRatio || (rawRatio ? landscapeRatio(rawRatio) : 2);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Lucky draw: ${title}. ${timeLine}`} onPress={onPress} activeOpacity={0.88} style={[styles.wrap, style]}>
      <View style={[styles.card, styles.fill]}>
        <View style={[styles.hero, { aspectRatio: heroRatio }]}>
          {showImage ? <BannerImage uri={bannerUrl} style={styles.image} onRatio={onRatio} onFail={onFail} backdrop fill={fillsBox(rawRatio, heroRatio)} /> : <BannerFallback />}
        </View>
        <LinearGradient colors={GOLD_LINE} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.goldLine} />
        <View style={styles.infoRow}>
          <View style={styles.infoText}>{info}</View>
          {button()}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Several live campaigns: one card each, swiped sideways, with page dots.
  const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

  export const CampaignSpotlightCarousel = memo(function CampaignSpotlightCarousel({
    campaigns,
    onOpen,
    onPageChange,
    paused = false,
    style,
  }) {
    const { width } = useWindowDimensions();
    const gutter = pgTheme.space.lg;
    const pageWidth = width; // one whole page per banner: nothing peeks in from the sides
    const [page, setPage] = useState(0);
    const listRef = useRef(null);
    const pageRef = useRef(0);
    const [dragging, setDragging] = useState(false);
    pageRef.current = page;
    const onPageChangeRef = useRef(onPageChange);
    onPageChangeRef.current = onPageChange;

    // Auto-slide right-to-left every 4s; paused while the customer is swiping.
    useEffect(() => {
      if (paused || dragging || campaigns.length < 2) return undefined;
      const id = setInterval(() => {
        const next = (pageRef.current + 1) % campaigns.length;
        listRef.current?.scrollToOffset({
          offset: next * pageWidth,
          animated: true,
        });
      }, 4000);
      return () => clearInterval(id);
    }, [paused, dragging, campaigns.length, pageWidth]);

    const onViewableItemsChanged = useRef(({ viewableItems }) => {
      const index = viewableItems?.[0]?.index;
      if (index != null) {
        setPage(index);
        onPageChangeRef.current?.(index);
      }
    }).current;
    // One box shape for every card (the row never jumps), taken from the banners
    // themselves: when they all have about the same shape (within 15%), the box
    // takes that shape and each one fills it; a mix of very different shapes (or
    // banners not loaded yet) keeps the standard 2:1 box, each shown whole.
    const [, setRatioTick] = useState(0);
    useEffect(() => {
      const fn = () => setRatioTick((t) => t + 1);
      ratioSubs.add(fn);
      return () => ratioSubs.delete(fn);
    }, []);
    const shapes = campaigns.map(bannerUrlOf).filter(Boolean).map(getRatio);
    let boxRatio = 2;
    if (shapes.length && shapes.every((r) => Number.isFinite(r) && !isPortrait(r))) {
      const lo = Math.min(...shapes);
      const hi = Math.max(...shapes);
      if (1 - lo / hi <= FILL_MAX_TRIM) boxRatio = landscapeRatio(shapes.reduce((a, b) => a + b, 0) / shapes.length);
    }
    const box = Math.round(boxRatio * 100) / 100; // tiny differences never re-render the row
    const renderItem = useCallback(
      ({ item }) => (
        <View style={{ width: pageWidth, paddingHorizontal: gutter, paddingBottom: 8, alignSelf: "stretch" }}>
          <CampaignSpotlightCard
            campaign={item}
            onPress={() => onOpen(item)}
            style={[styles.carouselCard, styles.fill]}
            fixedRatio={box}
          />
        </View>
      ),
      [pageWidth, gutter, onOpen, box],
    );

    return (
      <View style={[styles.carousel, style]}>
        <FlatList
          ref={listRef}
          horizontal
          onScrollBeginDrag={() => setDragging(true)}
          onMomentumScrollEnd={() => setDragging(false)}
          data={campaigns}
          extraData={box}
          keyExtractor={(c, i) => String(c.campaignId ?? c.id ?? i)}
          renderItem={renderItem}
          showsHorizontalScrollIndicator={false}
          snapToInterval={pageWidth}
          snapToAlignment="start"
          disableIntervalMomentum
          decelerationRate="fast"
          getItemLayout={(_, index) => ({
            length: pageWidth,
            offset: pageWidth * index,
            index,
          })}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY}
        />
        <View
          style={styles.dots}
          accessibilityLabel={`Lucky draw ${page + 1} of ${campaigns.length}`}
        >
          {campaigns.map((c, i) => (
            <View
              key={String(c.campaignId ?? c.id ?? i)}
              style={[styles.pageDot, i === page && styles.pageDotActive]}
            />
          ))}
        </View>
      </View>
    );
  });

  export default memo(CampaignSpotlightCard);

  // White info section, dark brown type, brown button, champagne-gold accents;
// green only for "live".
const TITLE = "#30271D";
const DETAIL = "#5C4A3A"; // level 2 body text (details line)
const BUTTON_BG = pgTheme.colors.actionGreen; // Join now: green action button
const BUTTON_TEXT = pgTheme.colors.onActionGreen;
const LIVE_STATUS = "#17653D";
const AMBER = "#B45309"; // awaiting results
const GREY = "#8A7B68"; // completed / inactive (warm grey)
const IVORY = pgTheme.colors.ivory; // campaign information panel
// Countdown chips: soft light-maroon tint with the app's maroon digits.
// Countdown tiles: solid maroon with white digits (same as the Campaigns screen).
const CHIP_BG = pgTheme.colors.checkoutCta; // #8A2F2B
const CHIP_BORDER = "#6E211E";
const CHIP_TEXT = "#FFFFFF";
const CHIP_UNIT = "#F3D9B0";
const GOLD_ACCENT = "#A8791F";
const CARD_BORDER = "#D6B36A"; // solid gold border (Lucky Draw card), clear on the champagne background
const GOLD_LINE = [CARD_BORDER, CARD_BORDER]; // one solid gold line under the banner (no pale fade)
const FALLBACK_BG = ["#FFF9EE", "#F3E5C8"];

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: pgTheme.space.lg,
    marginTop: pgTheme.space.md,
    marginBottom: pgTheme.space.xs,
    borderRadius: pgTheme.radius.card,
    backgroundColor: "#FFFFFF",
    // Flat: no outline, no shadow.
  },
  fill: { flexGrow: 1 },
  carousel: { marginTop: pgTheme.space.md, marginBottom: pgTheme.space.xs, gap: 4 },
  carouselCard: { marginHorizontal: 0, marginTop: 0, marginBottom: 0 },
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5 },
  pageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#E2D6C2" },
  pageDotActive: { width: 16, backgroundColor: GOLD_ACCENT },
  card: { borderRadius: pgTheme.radius.card, overflow: "hidden", backgroundColor: "#FFFFFF" },
  row: { flexDirection: "row" },
  // Landscape
  hero: { width: "100%", backgroundColor: "#FFFFFF" },
  image: { ...StyleSheet.absoluteFillObject },
  goldLine: { height: 2 },
  infoRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", gap: pgTheme.spacing.cardPadding, paddingHorizontal: pgTheme.spacing.cardPadding, paddingVertical: pgTheme.spacing.cardPadding, backgroundColor: IVORY },
  infoText: { flex: 1, gap: 4 },
  // Compact (portrait banner / signed out)
  compactMedia: { width: "36%", minHeight: 150, backgroundColor: "#FBF5EA" },
  compactInfo: { flex: 1, gap: 4, padding: pgTheme.spacing.cardPadding, justifyContent: "center", backgroundColor: IVORY },
  // Status / text
  liveRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: LIVE_STATUS },
  liveText: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.medium, color: LIVE_STATUS, letterSpacing: 0.6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: GREY },
  dotAwaiting: { backgroundColor: AMBER },
  statusText: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.medium, color: GREY, letterSpacing: 0.6, textTransform: "uppercase" },
  statusAwaiting: { color: AMBER },
  title: { fontSize: pgTheme.font.title, lineHeight: 21, fontWeight: pgTheme.weight.semibold, color: TITLE, letterSpacing: -0.1 },
  details: { fontSize: pgTheme.font.caption, lineHeight: 17, fontWeight: pgTheme.weight.regular, color: DETAIL, fontVariant: ["tabular-nums"] },
  // Countdown: label + soft light-maroon chips with maroon digits.
  countRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  countLabel: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.medium, letterSpacing: 0.6, color: DETAIL },
  chips: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 2 },
  chip: {
    flexDirection: "row",
    alignItems: "baseline",
    minWidth: 30,
    justifyContent: "center",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: pgTheme.radius.badge,
    backgroundColor: CHIP_BG, // flat (no outline)
  },
  chipValue: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.bold, color: CHIP_TEXT, fontVariant: ["tabular-nums"] },
  chipUnit: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.medium, color: CHIP_UNIT, marginLeft: 1 },
  btn: {
    height: pgTheme.button.height.sm, paddingHorizontal: pgTheme.button.paddingX.sm, borderRadius: pgTheme.button.radius, alignItems: "center", justifyContent: "center", backgroundColor: BUTTON_BG, // flat button
  },
  btnStart: { alignSelf: "flex-start", marginTop: 8 },
  btnText: { fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: BUTTON_TEXT },
  // Fallback
  fallback: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 4 },
  fallbackKicker: { fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.semibold, letterSpacing: 1.6, color: GOLD_ACCENT },
  fallbackText: { fontSize: 18, fontWeight: "700", color: TITLE },
});
