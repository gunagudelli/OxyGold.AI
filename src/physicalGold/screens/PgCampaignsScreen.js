import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSelector, useDispatch } from "react-redux";
import { selectUserId } from "../../store/authSlice";
import { setCartCount } from "../../store/cartSlice";
import {
  fetchCampaigns,
  fetchCampaignDetail,
  fetchCampaignEligibleProducts,
  fetchMyParticipation,
  fetchLuckyDrawResults,
  addToCart,
  getCart,
} from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import * as pgTheme from "../theme";

const FILTERS = [
  { key: undefined, label: "All" },
  { key: "ACTIVE", label: "Live" },
  { key: "UPCOMING", label: "Upcoming" },
  { key: "COMPLETED", label: "Ended" },
];

const HOW_IT_WORKS = [
  { icon: "bag-check-outline", title: "1. Shop Eligible", sub: "Meet min weight" },
  { icon: "ticket-outline", title: "2. Entry Minted", sub: "Auto-added on pay" },
  { icon: "trophy-outline", title: "3. Win Gold", sub: "Fair lucky draw" },
];

function formatCountdown(targetIso) {
  if (!targetIso) return null;
  const diff = Date.parse(targetIso) - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return {
    days: String(d).padStart(2, "0"),
    hours: String(h).padStart(2, "0"),
    mins: String(m).padStart(2, "0"),
    secs: String(s).padStart(2, "0"),
  };
}

function formatShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function humanStatus(raw) {
  const s = String(raw || "").toUpperCase();
  if (s === "ACTIVE" || s === "LIVE" || s === "OPEN" || s === "PURCHASE_OPEN") return "Live Now";
  if (s === "UPCOMING" || s === "SCHEDULED") return "Starts Soon";
  if (s === "COMPLETED" || s === "DRAW_COMPLETED") return "Ended";
  if (s === "CLOSED" || s === "UNAVAILABLE") return "Closed";
  return s ? s.replace(/_/g, " ") : "Active";
}

function cleanDescription(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/\r\n/g, "\n")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default function PgCampaignsScreen({ navigation, route }) {
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();
  const initialCampaignId = route?.params?.campaignId ?? null;

  const [filter, setFilter] = useState(undefined);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaignId);
  const [detail, setDetail] = useState(null);
  const [eligibleProducts, setEligibleProducts] = useState([]);
  const [eligibleTotal, setEligibleTotal] = useState(0);
  const [eligiblePage, setEligiblePage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [participation, setParticipation] = useState(null);
  const [drawResults, setDrawResults] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [addingVariantId, setAddingVariantId] = useState(null);
  const [guestSheetVisible, setGuestSheetVisible] = useState(false);
  const [showFullTerms, setShowFullTerms] = useState(false);
  const [, setTick] = useState(0);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.5,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const shimmer = Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1200,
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

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCampaigns(0, 20, filter);
      const list = Array.isArray(res?.content) ? res.content : [];
      setCampaigns(list);
      if (list.length > 0 && (!selectedCampaignId || !list.some((c) => (c.campaignId || c.id) === selectedCampaignId))) {
        const preferred =
          list.find((c) => String(c.displayStatus || c.status).toUpperCase() === "ACTIVE") || list[0];
        setSelectedCampaignId(preferred.campaignId || preferred.id);
      } else if (list.length === 0) {
        setSelectedCampaignId(null);
      }
    } catch {
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    setShowFullTerms(false);
    if (!selectedCampaignId) {
      setDetail(null);
      return;
    }
    let alive = true;
    (async () => {
      setDetailLoading(true);
      try {
        const [d, prods] = await Promise.all([
          fetchCampaignDetail(selectedCampaignId),
          fetchCampaignEligibleProducts(selectedCampaignId, 0, 20).catch(() => ({ content: [] })),
        ]);
        if (!alive) return;
        setDetail(d);
        setEligibleProducts(Array.isArray(prods?.content) ? prods.content : []);
        setEligibleTotal(Number(prods?.totalElements ?? prods?.content?.length ?? 0));
        setEligiblePage(0);

        const drawId = d?.currentDrawId;
        if (userId) {
          fetchMyParticipation(selectedCampaignId, drawId)
            .then((p) => { if (alive) setParticipation(p); })
            .catch(() => { if (alive) setParticipation(null); });
        } else {
          setParticipation(null);
        }

        if (drawId) {
          fetchLuckyDrawResults(selectedCampaignId, drawId)
            .then((r) => { if (alive) setDrawResults(r); })
            .catch(() => { if (alive) setDrawResults(null); });
        } else {
          setDrawResults(null);
        }
      } catch {
        if (alive) setDetail(null);
      } finally {
        if (alive) setDetailLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [selectedCampaignId, userId]);

  const statusUpper = String(detail?.displayStatus || detail?.status || "").toUpperCase();
  const availUpper = String(detail?.participationAvailability || "").toUpperCase();
  const isLive = statusUpper === "ACTIVE" && availUpper === "OPEN";
  const isUpcoming = statusUpper === "UPCOMING";
  const countdownTarget = isUpcoming ? detail?.purchaseStartsAt : detail?.purchaseEndsAt;

  useEffect(() => {
    if (!countdownTarget || (!isLive && !isUpcoming)) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [countdownTarget, isLive, isUpcoming]);

  const countdown = (isLive || isUpcoming) ? formatCountdown(countdownTarget) : null;

  const handleJoinWithProduct = async (prod) => {
    if (!userId) {
      setGuestSheetVisible(true);
      return;
    }
    const productId = prod.productId || prod.id;
    const variantId = prod.variantId || prod.productVariantId;
    if (!productId || !variantId) {
      Alert.alert("Unavailable", "Product variant is not available right now.");
      return;
    }
    setAddingVariantId(variantId);
    try {
      await addToCart(userId, productId, variantId, 1);
      const cart = await getCart(userId).catch(() => null);
      if (cart?.itemsInCart) dispatch(setCartCount(cart.itemsInCart.length));
      navigation.navigate("PgCheckout", { campaignId: selectedCampaignId });
    } catch (err) {
      Alert.alert("Action Failed", err?.message || "Unable to add campaign product.");
    } finally {
      setAddingVariantId(null);
    }
  };

  const shimmerTranslate = shimmerAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-220, 420],
  });

  const handleLoadMoreProducts = async () => {
    if (!selectedCampaignId || loadingMore || eligibleProducts.length >= eligibleTotal) return;
    setLoadingMore(true);
    try {
      const next = eligiblePage + 1;
      const res = await fetchCampaignEligibleProducts(selectedCampaignId, next, 20);
      const items = Array.isArray(res?.content) ? res.content : [];
      setEligibleProducts((prev) => [...prev, ...items]);
      setEligiblePage(next);
    } catch {}
    finally {
      setLoadingMore(false);
    }
  };

  const entryCount = participation?.entryCount ?? participation?.entriesCount ?? 0;
  const boughtGrams = Number(participation?.totalEligibleWeightGrams ?? participation?.eligibleWeightGrams ?? 0);
  const minGrams = Number(detail?.minimumWeightGrams ?? 0);
  const progressPct = minGrams > 0 ? Math.min(100, Math.round((boughtGrams / minGrams) * 100)) : 0;
  const rankRewards = Array.isArray(detail?.rankRewards) ? detail.rankRewards : Array.isArray(detail?.rewards) ? detail.rewards : [];
  const detailBanners = (() => {
    const raw = Array.isArray(detail?.banners) && detail.banners.length > 0
      ? [...detail.banners].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
      : detail?.primaryBanner
        ? [detail.primaryBanner]
        : [];
    return raw
      .map((b) => ({ ...b, resolvedUrl: b?.url ? resolveImageUrl(b.url) : null }))
      .filter((b) => Boolean(b.resolvedUrl));
  })();
  const cleanedDesc = cleanDescription(detail?.description);
  const shortDesc = cleanedDesc.length > 140 && !showFullTerms
    ? `${cleanedDesc.slice(0, 140).trim()}...`
    : cleanedDesc;

  return (
    <PgLayout
      title="Campaigns & Lucky Draw"
      showBack
      onBack={() => navigation.goBack()}
    >
      <View style={styles.root}>
        {/* ── Filter Bar ── */}
        <View style={styles.filterBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <TouchableOpacity
                  key={f.label}
                  onPress={() => setFilter(f.key)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {userId && (
            <TouchableOpacity
              style={styles.headerRewardBtn}
              onPress={() => navigation.navigate("PgRewards")}
              activeOpacity={0.8}
            >
              <Ionicons name="trophy" size={14} color={pgTheme.colors.primary} />
              <Text style={styles.headerRewardText}>Rewards</Text>
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <PgLoader label="Loading campaigns..." fullscreen={false} />
        ) : campaigns.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconOrb}>
              <Ionicons name="sparkles-outline" size={30} color={pgTheme.colors.brandGold} />
            </View>
            <Text style={styles.emptyTitle}>No Campaigns Right Now</Text>
            <Text style={styles.emptyDesc}>
              Switch filter or check back soon for upcoming gold & silver lucky draws.
            </Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            {/* ── Campaign Selector Carousel ── */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.campaignTabs}>
              {campaigns.map((c) => {
                const cid = c.campaignId || c.id;
                const active = cid === selectedCampaignId;
                const cStatus = String(c.displayStatus || c.status || "ACTIVE").toUpperCase();
                const cLive = cStatus === "ACTIVE";
                return (
                  <TouchableOpacity
                    key={String(cid)}
                    style={[styles.campaignTab, active && styles.campaignTabActive]}
                    onPress={() => setSelectedCampaignId(cid)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.tabTopRow}>
                      <View style={[styles.tabStatusPill, active && styles.tabStatusPillActive]}>
                        {cLive && <View style={styles.liveDotSmall} />}
                        <Text style={[styles.tabStatusText, active && { color: "#F7D57A" }]}>
                          {humanStatus(cStatus)}
                        </Text>
                      </View>
                      {c.minimumWeightGrams != null && (
                        <Text style={[styles.tabMinWeight, active && { color: "#E8DAC5" }]}>
                          Min {c.minimumWeightGrams}g
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.campaignTitle, active && { color: "#FFFFFF" }]} numberOfLines={2}>
                      {c.campaignName || c.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {detailLoading ? (
              <ActivityIndicator size="small" color={pgTheme.colors.primary} style={{ marginTop: 32 }} />
            ) : detail ? (
              <View style={styles.detailWrap}>
                {/* ── Campaign Banner Image(s) ── */}
                {detailBanners.length > 0 && (
                  <FadeSlideIn delay={15}>
                    <ScrollView
                      horizontal
                      pagingEnabled={detailBanners.length > 1}
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 10 }}
                    >
                      {detailBanners.map((b, idx) => (
                        <Image
                          key={String(b.bannerId || idx)}
                          source={{ uri: b.resolvedUrl }}
                          style={styles.bannerHeroImg}
                          resizeMode="cover"
                          accessibilityLabel={b.altText || detail.campaignName || "Campaign banner"}
                        />
                      ))}
                    </ScrollView>
                  </FadeSlideIn>
                )}

                {/* ── Hero Campaign Card ── */}
                <FadeSlideIn delay={30}>
                  <LinearGradient
                    colors={["#2B1D13", "#3D291A", "#573B25"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                  >
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.shimmerBeam,
                        { transform: [{ translateX: shimmerTranslate }, { rotate: "18deg" }] },
                      ]}
                    />

                    <View style={styles.heroBadgeRow}>
                      <View style={styles.heroStatusBadge}>
                        <View style={styles.dotWrap}>
                          {isLive && (
                            <Animated.View style={[styles.dotHalo, { transform: [{ scale: pulseAnim }] }]} />
                          )}
                          <View style={[styles.dotCore, isLive ? styles.dotLive : styles.dotMuted]} />
                        </View>
                        <Text style={styles.heroStatusText}>
                          {isLive ? "LIVE · ENTRIES OPEN" : isUpcoming ? "UPCOMING DRAW" : "CAMPAIGN ENDED"}
                        </Text>
                      </View>

                      {detail.minimumWeightGrams != null && (
                        <View style={styles.heroRuleBadge}>
                          <Text style={styles.heroRuleText}>Min {detail.minimumWeightGrams}g</Text>
                        </View>
                      )}
                    </View>

                    <Text style={styles.heroTitle}>{detail.campaignName || detail.name}</Text>

                    {/* Countdown blocks when active/upcoming */}
                    {countdown ? (
                      <View style={styles.countdownWrap}>
                        <Text style={styles.countdownLabel}>
                          {isUpcoming ? "OPENS IN" : "CLOSES IN"}
                        </Text>
                        <View style={styles.countdownRow}>
                          {[
                            { val: countdown.days, unit: "D" },
                            { val: countdown.hours, unit: "H" },
                            { val: countdown.mins, unit: "M" },
                            { val: countdown.secs, unit: "S" },
                          ].map((blk) => (
                            <View key={blk.unit} style={styles.timeBox}>
                              <Text style={styles.timeVal}>{blk.val}</Text>
                              <Text style={styles.timeUnit}>{blk.unit}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    ) : (
                      <View style={styles.windowDatesRow}>
                        <Ionicons name="calendar-outline" size={14} color="#E8DAC5" />
                        <Text style={styles.windowDatesText}>
                          Window: {formatShortDate(detail.purchaseStartsAt)} – {formatShortDate(detail.purchaseEndsAt)}
                        </Text>
                      </View>
                    )}

                    {/* User Participation & Qualification Progress */}
                    <View style={styles.entryBanner}>
                      <View style={{ flex: 1, gap: 8 }}>
                        <View style={styles.entryLeft}>
                          <Ionicons name="ticket" size={18} color="#F7D57A" />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.entryTitle}>
                              {userId ? `Your Entries: ${entryCount}` : "Sign in to track entries"}
                            </Text>
                            <Text style={styles.entrySub}>
                              {entryCount > 0
                                ? "Qualified! You're in the lucky draw."
                                : isLive
                                  ? minGrams > 0
                                    ? `Buy ${Math.max(0, minGrams - boughtGrams).toFixed(1)}g more to qualify`
                                    : "Buy any eligible product below to enter"
                                  : "Check Rewards for draw outcomes"}
                            </Text>
                          </View>
                          {userId && (
                            <TouchableOpacity
                              style={styles.entryActionBtn}
                              onPress={() => navigation.navigate("PgRewards")}
                            >
                              <Text style={styles.entryActionText}>My Prizes</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        {userId && minGrams > 0 && (
                          <View style={{ gap: 4 }}>
                            <View style={styles.progressTrack}>
                              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
                            </View>
                            <Text style={styles.progressLabel}>
                              {boughtGrams.toFixed(1)}g / {minGrams}g minimum weight
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </LinearGradient>
                </FadeSlideIn>

                {/* ── How It Works 3-Step Visual Guide ── */}
                <FadeSlideIn delay={80}>
                  <View style={styles.sectionCard}>
                    <Text style={styles.cardHeading}>How It Works</Text>
                    <View style={styles.stepsRow}>
                      {HOW_IT_WORKS.map((step, i) => (
                        <View key={step.title} style={styles.stepCol}>
                          <View style={styles.stepIconOrb}>
                            <Ionicons name={step.icon} size={18} color={pgTheme.colors.primary} />
                          </View>
                          <Text style={styles.stepTitle}>{step.title}</Text>
                          <Text style={styles.stepSub}>{step.sub}</Text>
                          {i < HOW_IT_WORKS.length - 1 && <View style={styles.stepConnector} />}
                        </View>
                      ))}
                    </View>
                  </View>
                </FadeSlideIn>

                {/* ── Prizes You Can Win ── */}
                {rankRewards.length > 0 && (
                  <FadeSlideIn delay={100}>
                    <View style={styles.sectionCard}>
                      <View style={styles.cardHeadingRow}>
                        <Ionicons name="gift-outline" size={16} color={pgTheme.colors.brandGold} />
                        <Text style={styles.cardHeading}>Prizes You Can Win</Text>
                      </View>
                      {rankRewards.map((rw, idx) => (
                        <View
                          key={String(rw.id || rw.rank || idx)}
                          style={[styles.winnerRow, idx > 0 && styles.scheduleRowBorder]}
                        >
                          <View style={styles.winnerLeft}>
                            <View style={styles.rankBadge}>
                              <Text style={styles.rankText}>#{rw.rank || rw.winningRank || idx + 1}</Text>
                            </View>
                            <Text style={styles.winnerName}>
                              {rw.rewardProductName || rw.prizeName || "Gold / Silver Reward"}
                            </Text>
                          </View>
                          <Text style={styles.winnerPrize}>
                            {rw.rewardWeightGrams ? `${rw.rewardWeightGrams}g` : ""}
                            {rw.rewardQuantity && rw.rewardQuantity > 1 ? ` × ${rw.rewardQuantity}` : ""}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </FadeSlideIn>
                )}

                {/* ── Campaign Details (Clean & Expandable) ── */}
                {cleanedDesc ? (
                  <FadeSlideIn delay={120}>
                    <View style={styles.sectionCard}>
                      <Text style={styles.cardHeading}>Campaign Rules & Offer</Text>
                      <Text style={styles.detailDesc}>{shortDesc}</Text>
                      {cleanedDesc.length > 140 && (
                        <TouchableOpacity
                          onPress={() => setShowFullTerms((v) => !v)}
                          style={styles.readMoreBtn}
                        >
                          <Text style={styles.readMoreText}>
                            {showFullTerms ? "Show Less" : "Read Full Details & T&C"}
                          </Text>
                          <Ionicons
                            name={showFullTerms ? "chevron-up" : "chevron-down"}
                            size={14}
                            color={pgTheme.colors.primary}
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </FadeSlideIn>
                ) : null}

                {/* ── Draw Schedule Timeline ── */}
                {Array.isArray(detail.luckyDrawSchedule) && detail.luckyDrawSchedule.length > 0 && (
                  <FadeSlideIn delay={150}>
                    <View style={styles.sectionCard}>
                      <Text style={styles.cardHeading}>Draw Schedule</Text>
                      {detail.luckyDrawSchedule.map((row, idx) => (
                        <View
                          key={String(row.drawId || idx)}
                          style={[styles.scheduleRow, idx > 0 && styles.scheduleRowBorder]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.scheduleTitle}>
                              {row.drawName || `Draw #${row.drawId || idx + 1}`}
                            </Text>
                            <Text style={styles.scheduleMeta}>
                              {formatShortDate(row.purchaseOpensAt)} – {formatShortDate(row.purchaseClosesAt)}
                            </Text>
                          </View>
                          <View style={styles.scheduleBadge}>
                            <Text style={styles.scheduleBadgeText}>
                              {humanStatus(row.drawStatus || "SCHEDULED")}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </FadeSlideIn>
                )}

                {/* ── Lucky Draw Winners ── */}
                {drawResults?.winners?.length > 0 && (
                  <FadeSlideIn delay={180}>
                    <View style={styles.sectionCard}>
                      <View style={styles.cardHeadingRow}>
                        <Ionicons name="trophy" size={16} color={pgTheme.colors.brandGold} />
                        <Text style={styles.cardHeading}>Lucky Draw Winners</Text>
                      </View>
                      {drawResults.winners.slice(0, 5).map((w, idx) => (
                        <View
                          key={String(w.winnerId || idx)}
                          style={[styles.winnerRow, idx > 0 && styles.scheduleRowBorder]}
                        >
                          <View style={styles.winnerLeft}>
                            <View style={styles.rankBadge}>
                              <Text style={styles.rankText}>#{idx + 1}</Text>
                            </View>
                            <Text style={styles.winnerName}>{w.winnerName || w.customerName || "Winner"}</Text>
                          </View>
                          <Text style={styles.winnerPrize}>{w.prizeTitle || w.prizeName || "Gold Prize"}</Text>
                        </View>
                      ))}
                    </View>
                  </FadeSlideIn>
                )}

                {/* ── Eligible Products ── */}
                <FadeSlideIn delay={200}>
                  <View style={{ gap: 10 }}>
                    <View style={styles.productsHeaderRow}>
                      <Text style={styles.sectionTitle}>Eligible Products</Text>
                      <Text style={styles.productsCount}>{eligibleProducts.length} items</Text>
                    </View>

                    {eligibleProducts.length === 0 ? (
                      <View style={styles.sectionCard}>
                        <Text style={styles.emptyDesc}>No eligible products listed for this campaign.</Text>
                      </View>
                    ) : (
                      <FlatList
                        data={eligibleProducts}
                        scrollEnabled={false}
                        keyExtractor={(item, i) => String(item.variantId || item.productId || i)}
                        contentContainerStyle={{ gap: 10 }}
                        renderItem={({ item }) => {
                          const vid = item.variantId || item.productVariantId;
                          const busy = addingVariantId === vid;
                          const canBuy = Boolean(item.purchasable) && isLive;
                          const priceNum = Number(item.price);
                          return (
                            <TouchableOpacity
                              style={styles.productCard}
                              activeOpacity={0.85}
                              onPress={() => {
                                if (item.productId || item.id) {
                                  navigation.navigate("PgProductDetails", {
                                    productId: item.productId || item.id,
                                  });
                                }
                              }}
                            >
                              <View style={{ flex: 1, gap: 6 }}>
                                <Text style={styles.productName} numberOfLines={2}>
                                  {item.productName || item.name}
                                </Text>
                                <View style={styles.productChips}>
                                  {[item.metalType, item.purity, item.weightGrams ? `${item.weightGrams}g` : null]
                                    .filter(Boolean)
                                    .map((tag) => (
                                      <View key={String(tag)} style={styles.productChip}>
                                        <Text style={styles.productChipText}>{tag}</Text>
                                      </View>
                                    ))}
                                  <View style={[styles.stockPill, !item.purchasable && styles.stockPillOut]}>
                                    <Text style={[styles.stockPillText, !item.purchasable && styles.stockPillOutText]}>
                                      {item.purchasable ? "In Stock" : "Out of Stock"}
                                    </Text>
                                  </View>
                                </View>
                                {Number.isFinite(priceNum) && priceNum > 0 && (
                                  <Text style={styles.productPrice}>
                                    ₹{priceNum.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                  </Text>
                                )}
                              </View>
                              <TouchableOpacity
                                style={[styles.joinBtn, (!canBuy || busy) && styles.joinBtnDisabled]}
                                disabled={!canBuy || busy}
                                onPress={() => handleJoinWithProduct(item)}
                                activeOpacity={0.85}
                              >
                                {busy ? (
                                  <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                  <>
                                    <Text style={styles.joinBtnText}>
                                      {!item.purchasable ? "Sold Out" : !isLive ? "Closed" : "Buy & Enter"}
                                    </Text>
                                    {canBuy && <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />}
                                  </>
                                )}
                              </TouchableOpacity>
                            </TouchableOpacity>
                          );
                        }}
                      />
                    )}
                    {eligibleProducts.length < eligibleTotal && (
                      <TouchableOpacity
                        style={styles.loadMoreBtn}
                        onPress={handleLoadMoreProducts}
                        disabled={loadingMore}
                      >
                        {loadingMore ? (
                          <ActivityIndicator size="small" color={pgTheme.colors.primary} />
                        ) : (
                          <Text style={styles.loadMoreText}>
                            Load More ({eligibleTotal - eligibleProducts.length} remaining)
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                </FadeSlideIn>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>

      <GuestLoginSheet
        visible={guestSheetVisible}
        onClose={() => setGuestSheetVisible(false)}
        onSuccess={() => setGuestSheetVisible(false)}
      />
    </PgLayout>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  headerRewardBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginRight: pgTheme.space.lg,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.champagne,
    borderWidth: 1,
    borderColor: pgTheme.colors.primaryBorder,
  },
  headerRewardText: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.primary },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: pgTheme.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: pgTheme.colors.divider,
    backgroundColor: pgTheme.colors.bg,
  },
  filterRow: { paddingHorizontal: pgTheme.space.lg, gap: 8 },
  filterChip: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  filterChipActive: { backgroundColor: pgTheme.colors.primary, borderColor: pgTheme.colors.primary },
  filterText: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.textMuted },
  filterTextActive: { color: pgTheme.colors.onPrimary },

  scroll: { paddingBottom: pgTheme.space.xxl },
  campaignTabs: { paddingHorizontal: pgTheme.space.lg, gap: 10, paddingTop: 14, paddingBottom: 6 },
  campaignTab: {
    width: 195,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bg,
    gap: 8,
  },
  campaignTabActive: {
    backgroundColor: "#38271B",
    borderColor: "#B8860B",
    shadowColor: "#2B1D13",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  tabTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  tabStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  tabStatusPillActive: { backgroundColor: "rgba(255, 255, 255, 0.12)" },
  liveDotSmall: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#4ADE80" },
  tabStatusText: { fontSize: 10, fontWeight: "800", color: pgTheme.colors.goldInk, letterSpacing: 0.5 },
  tabMinWeight: { fontSize: 11, fontWeight: "600", color: pgTheme.colors.textMuted },
  campaignTitle: { fontSize: 14, fontWeight: "700", color: pgTheme.colors.text, lineHeight: 19 },

  detailWrap: { paddingHorizontal: pgTheme.space.lg, paddingTop: 10, gap: 14 },
  bannerHeroImg: {
    width: 328,
    height: 170,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: pgTheme.colors.primaryBorder,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.45)",
    overflow: "hidden",
    gap: 12,
  },
  shimmerBeam: {
    position: "absolute",
    top: -40,
    bottom: -40,
    width: 80,
    backgroundColor: "rgba(255, 224, 140, 0.08)",
  },
  heroBadgeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  heroStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  dotWrap: { width: 10, height: 10, alignItems: "center", justifyContent: "center" },
  dotHalo: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: "rgba(74,222,128,0.45)" },
  dotCore: { width: 6, height: 6, borderRadius: 3 },
  dotLive: { backgroundColor: "#4ADE80" },
  dotMuted: { backgroundColor: "#E8DAC5" },
  heroStatusText: { fontSize: 10, fontWeight: "800", color: "#F7D57A", letterSpacing: 0.8 },
  heroRuleBadge: {
    backgroundColor: "rgba(247, 213, 122, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(247, 213, 122, 0.4)",
  },
  heroRuleText: { fontSize: 11, fontWeight: "700", color: "#F7D57A" },
  heroTitle: { fontSize: 20, fontWeight: "700", color: "#FFFFFF", lineHeight: 26 },
  countdownWrap: { gap: 6 },
  countdownLabel: { fontSize: 10, fontWeight: "700", color: "#E8DAC5", letterSpacing: 1 },
  countdownRow: { flexDirection: "row", gap: 8 },
  timeBox: {
    backgroundColor: "rgba(0, 0, 0, 0.28)",
    borderWidth: 1,
    borderColor: "rgba(212, 175, 55, 0.35)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
    minWidth: 46,
  },
  timeVal: { fontSize: 16, fontWeight: "800", color: "#FFFFFF", fontVariant: ["tabular-nums"] },
  timeUnit: { fontSize: 9, fontWeight: "700", color: "#F7D57A" },
  windowDatesRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  windowDatesText: { fontSize: 12, fontWeight: "500", color: "#E8DAC5" },

  entryBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: "rgba(255, 255, 255, 0.09)",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  entryLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  entryTitle: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  entrySub: { fontSize: 11, color: "#E8DAC5" },
  entryActionBtn: {
    backgroundColor: "#F7D57A",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  entryActionText: { fontSize: 11, fontWeight: "800", color: "#2B1D13" },

  sectionCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bg,
    gap: 10,
  },
  cardHeadingRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cardHeading: { fontSize: 14, fontWeight: "700", color: pgTheme.colors.text },
  stepsRow: { flexDirection: "row", justifyContent: "space-between", gap: 8, paddingTop: 4 },
  stepCol: { flex: 1, alignItems: "center", gap: 4 },
  stepIconOrb: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: pgTheme.colors.champagne,
    borderWidth: 1,
    borderColor: pgTheme.colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  stepTitle: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.text, textAlign: "center" },
  stepSub: { fontSize: 11, color: pgTheme.colors.textMuted, textAlign: "center" },
  stepConnector: {
    position: "absolute",
    top: 19,
    right: -12,
    width: 16,
    height: 1.5,
    backgroundColor: pgTheme.colors.primaryBorder,
  },

  detailDesc: { fontSize: 13, color: pgTheme.colors.textSecondary, lineHeight: 20 },
  readMoreBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  readMoreText: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.primary },

  scheduleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },
  scheduleRowBorder: { borderTopWidth: 1, borderTopColor: pgTheme.colors.divider },
  scheduleTitle: { fontSize: 13, fontWeight: "600", color: pgTheme.colors.text },
  scheduleMeta: { fontSize: 11, color: pgTheme.colors.textMuted, marginTop: 2 },
  scheduleBadge: {
    backgroundColor: pgTheme.colors.primaryTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  scheduleBadgeText: { fontSize: 10, fontWeight: "700", color: pgTheme.colors.goldInk },

  winnerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },
  winnerLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: pgTheme.colors.champagne,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: { fontSize: 11, fontWeight: "800", color: pgTheme.colors.goldInk },
  winnerName: { fontSize: 13, fontWeight: "600", color: pgTheme.colors.text },
  winnerPrize: { fontSize: 13, fontWeight: "700", color: pgTheme.colors.brandGold },

  productsHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: pgTheme.colors.text },
  productsCount: { fontSize: 12, fontWeight: "600", color: pgTheme.colors.textMuted },
  productCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bg,
  },
  productName: { fontSize: 14, fontWeight: "700", color: pgTheme.colors.text },
  productChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  productChip: {
    backgroundColor: pgTheme.colors.bgSubtle,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
  },
  productChipText: { fontSize: 11, fontWeight: "600", color: pgTheme.colors.textSecondary },
  stockPill: {
    backgroundColor: pgTheme.colors.successTint,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockPillText: { fontSize: 11, fontWeight: "700", color: pgTheme.colors.success },
  stockPillOut: { backgroundColor: pgTheme.colors.bgSubtle },
  stockPillOutText: { color: pgTheme.colors.textMuted },
  productPrice: { fontSize: 15, fontWeight: "700", color: pgTheme.colors.cardPrice },
  joinBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: pgTheme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  joinBtnDisabled: { backgroundColor: pgTheme.colors.textDisabled, opacity: 0.7 },
  joinBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },

  emptyBox: { alignItems: "center", padding: 40, gap: 10 },
  emptyIconOrb: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: pgTheme.colors.champagne,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: pgTheme.colors.text },
  emptyDesc: { fontSize: 13, color: pgTheme.colors.textMuted, textAlign: "center", lineHeight: 19 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: "#F7D57A",
  },
  progressLabel: { fontSize: 11, color: "#E8DAC5", fontWeight: "600" },
  loadMoreBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: pgTheme.colors.primaryBorder,
    backgroundColor: pgTheme.colors.champagne,
    alignItems: "center",
  },
  loadMoreText: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.primary },
});
