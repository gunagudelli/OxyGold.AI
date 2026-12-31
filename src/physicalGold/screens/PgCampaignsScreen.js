import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import useAppActive from "../hooks/useAppActive";
import { useSelector, useDispatch } from "react-redux";
import { selectUserId } from "../../store/authSlice";
import { setCartCount } from "../../store/cartSlice";
import {
  fetchCampaigns,
  fetchCampaignDetail,
  fetchCampaignEligibleProducts,
  fetchMyParticipation,
  fetchMyPurchases,
  fetchLuckyDrawResults,
  fetchPublicParticipants,
  fetchMyPrizes,
  fetchMyEntries,
  addToCart,
  getCart,
} from "../api/physicalGoldApi";
import { getProductImages } from "../api/sharedCatalogReads";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import GuestLoginSheet from "../components/GuestLoginSheet";
import CampaignOverviewCard from "../components/campaigns/CampaignOverviewCard";
import CampaignFactsCard from "../components/campaigns/CampaignFactsCard";
import ParticipationCard from "../components/campaigns/ParticipationCard";
import EligibleProductCard from "../components/campaigns/EligibleProductCard";
import PrizeList from "../components/campaigns/PrizeList";
import DrawResultsPanel from "../components/campaigns/DrawResultsPanel";
import DrawStagePanel from "../components/campaigns/DrawStagePanel";
import ParticipantsMarquee from "../components/campaigns/ParticipantsMarquee";
import OtherDrawLiveWatcher from "../components/campaigns/OtherDrawLiveWatcher";
import MyPurchasesPanel from "../components/campaigns/MyPurchasesPanel";
import CollapsibleSection from "../components/campaigns/CollapsibleSection";
import HowToParticipateVideo from "../components/campaigns/HowToParticipateVideo";
import SectionHeader from "../components/campaigns/SectionHeader";
import CampaignListCard from "../components/campaigns/CampaignListCard";
import { FadeInView, PressableScale } from "../components/campaigns/motion";
import UnderlineTabs from "../components/campaigns/UnderlineTabs";
import {
  CAMPAIGN_FILTERS,
  STAGE_PRESENTATION,
  TEXT,
  campaignCustomerStage,
  UI,
  campaignPurchaseOpen,
  cleanDescription,
  cleanTerms,
  confirmCampaignAvailability,
  drawTypeLine,
  formatShortDate,
  nextCampaignRefresh,
  productImageOf,
  participatedInDraw,
  publishedWinners,
  rewardHeadline,
  rewardImageOf,
  rewardName,
  rewardSpecs,
  sameId,
  selectedDrawStage,
  serverOffsetFrom,
  sortCampaignsForDisplay,
  statusBadge,
  toneColors,
  BRAND,
} from "../components/campaigns/campaignUi";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import * as pgTheme from "../theme";
import { claimDrawWatch } from "../components/campaigns/liveDrawRegistry";
import { useDrawEntered } from "../components/campaigns/campaignEntry";
import { sameDataStillValid, stableJson } from "../utils/stableData";
import UnclaimedPrizeBanner, { firstClaimablePrize } from "../components/campaigns/UnclaimedPrizeBanner";

const PAGE_SIZE = 20;

// Product photo lookups by productId, kept for the app session so switching
// campaigns or filters never re-requests an image we already resolved.
const productImageCache = new Map();

// Polled responses carry the server clock and freshly re-signed image links,
// which change on every call. Compare without them so an otherwise identical
// response keeps the old object: React skips re-rendering the screen and the
// banner / prize photos don't reload (see utils/stableData).
const keepIfSame = (next) => (prev) => (sameDataStillValid(prev, next) ? prev : next);
// Clock offset: ignore sub-second jitter between calls.
const keepOffset = (next) => (prev) => (Math.abs((prev || 0) - next) < 1000 ? prev : next);
const FAST_POLL_MS = 1500;
const CALM_POLL_MS = 5000; // after ~15s with no change while waiting
const CALM_AFTER = 10; // unchanged polls before slowing down
// A draw still waiting for results this long after its draw time (results
// delayed or never published) is checked once a minute instead of every few
// seconds; any change brings back the normal rate.
const STALE_DRAW_MS = 3 * 60 * 60 * 1000;
const STALE_POLL_MS = 60 * 1000;
// Participation and the participant list change rarely while a draw runs:
// refreshed every 30s, and at once when the results change (a winner appears).
const SIDE_REFRESH_MS = 30 * 1000;

// Tab labels: "Awaiting Results" is shortened so all four stages and
// "My prizes" fit on one row (the stage badge keeps the full name).
const TAB_ITEMS = CAMPAIGN_FILTERS.map((f) => ({
  key: f.value,
  label: f.value === "awaiting_results" ? "Awaiting" : f.label,
}));

// Empty Active tab: the same "Campaign Coming Soon" artwork as Home (1200×675),
// shown whole at the list width.
const COMING_SOON_BANNER = require("../../../assets/campaign-coming-soon.jpg");
function ComingSoonBanner() {
  const { width } = useWindowDimensions();
  const w = width - pgTheme.space.lg * 2;
  return (
    <View style={styles.comingSoonCard} accessible accessibilityRole="image" accessibilityLabel="Lucky Draw campaign coming soon">
      <Image source={COMING_SOON_BANNER} style={{ width: w, height: Math.round((w * 675) / 1200) }} resizeMode="cover" />
    </View>
  );
}

export default function PgCampaignsScreen({ navigation, route }) {
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();
  const isFocused = useIsFocused();
  // Polls pause while the app is in the background.
  const appActive = useAppActive();
  const appActiveRef = useRef(appActive);
  appActiveRef.current = appActive;
  const resumePollRef = useRef(null); // draw poll waiting for the app to come back
  const drawCacheRef = useRef(new Map()); // `${campaignId}:${drawId}` → last loaded draw data
  const initialCampaignId = route?.params?.campaignId ?? null;

  // Default to Upcoming first, then Active, Awaiting Results, Completed.
  const [filter, setFilter] = useState(route?.params?.filter || "upcoming");
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [listPage, setListPage] = useState(0);
  const [listLast, setListLast] = useState(true);
  const [loadingMoreList, setLoadingMoreList] = useState(false);
  // Server clock offset from the list response, and a 30s tick for "Closes in …".
  const [listOffset, setListOffset] = useState(0);
  const [listTick, setListTick] = useState(() => Date.now());
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaignId);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [clockOffset, setClockOffset] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [eligibleProducts, setEligibleProducts] = useState([]);
  const [eligibleTotal, setEligibleTotal] = useState(0);
  const [eligiblePage, setEligiblePage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [purchasesLoading, setPurchasesLoading] = useState(false);
  const [purchasesError, setPurchasesError] = useState(false);

  // Per selected lucky draw
  const [selectedDrawId, setSelectedDrawId] = useState(null);
  const [drawLoading, setDrawLoading] = useState(false);
  const [participation, setParticipation] = useState(null);
  // Entered this draw: what the server says now, or an entry it showed earlier
  // (after the draw a non-winning entry shows as "processing").
  const enteredSelected = useDrawEntered(
    selectedCampaignId && selectedDrawId != null ? `${selectedCampaignId}:${selectedDrawId}` : null,
    participatedInDraw(participation, selectedCampaignId, selectedDrawId),
  );
  const [drawResults, setDrawResults] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [participantsTotal, setParticipantsTotal] = useState(0);
  const [participantsPage, setParticipantsPage] = useState(0);
  const [participantsLast, setParticipantsLast] = useState(true);
  const [participantsError, setParticipantsError] = useState(false);
  const [loadingMoreParticipants, setLoadingMoreParticipants] = useState(false);

  const [addingVariantId, setAddingVariantId] = useState(null);
  const [guestSheetVisible, setGuestSheetVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [productImageMap, setProductImageMap] = useState(() => Object.fromEntries(productImageCache));

  // Guards against late responses after the filter, campaign or draw has changed.
  const listRequestRef = useRef(0);
  const selectedRef = useRef(selectedCampaignId);
  selectedRef.current = selectedCampaignId;
  const drawRef = useRef(selectedDrawId);
  drawRef.current = selectedDrawId;
  // A draw requested by the caller (e.g. "View draw details" from My Rewards).
  const preferredDrawRef = useRef(route?.params?.drawId ?? null);

  // Opening this screen again with new params (it may already be in the stack).
  const routeCampaignId = route?.params?.campaignId ?? null;
  const routeDrawId = route?.params?.drawId ?? null;
  const routeOpenAt = route?.params?.openAt ?? null; // changes on every Home banner tap
  useEffect(() => {
    if (routeCampaignId == null) return;
    preferredDrawRef.current = routeDrawId;
    setSelectedCampaignId(routeCampaignId);
    if (routeDrawId != null) setSelectedDrawId(routeDrawId);
  }, [routeCampaignId, routeDrawId, routeOpenAt]);
  // Opened as a list (Home banner with several live draws): show that tab, no campaign selected.
  const routeListAt = route?.params?.listAt ?? null;
  const routeFilter = route?.params?.filter ?? null;
  const userPickedFilterRef = useRef(Boolean(routeFilter));
  // When the current tab is empty, holds the first other tab that has campaigns (or null if none).
  const [fallbackFilter, setFallbackFilter] = useState(null);
  useEffect(() => {
    if (routeListAt == null || route?.params?.campaignId != null) return;
    if (routeFilter) {
      userPickedFilterRef.current = true;
      setFilter(routeFilter);
    }
    setSelectedCampaignId(null);
  }, [routeListAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastDetailCampaignRef = useRef(null);
  const scrollRef = useRef(null);
  const productsYRef = useRef(0);
  const resultsYRef = useRef(0);
  // Latest draw time + server clock offset, read by the draw polling loop.
  const drawAtRef = useRef(null);
  const clockOffsetRef = useRef(0);
  // Signed-in user's prizes: unclaimed-prize prompt and "View Winners" → My Prizes.
  const [myPrizes, setMyPrizes] = useState([]);
  const detailYRef = useRef(0);
  const participantPagesRef = useRef(0);

  // ── Campaign list (server-side stage filter, as on the website) ──
  // The list only lists: a campaign's details load when the customer opens it.
  const loadList = useCallback(async () => {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    setListError(false);
    const startedAt = Date.now();
    try {
      const res = await fetchCampaigns(0, PAGE_SIZE, filter);
      if (requestId !== listRequestRef.current) return;
      const list = Array.isArray(res?.content) ? res.content : [];
      setCampaigns(list);
      setListPage(res?.number ?? 0);
      setListLast(res?.last ?? true);
      setListOffset(serverOffsetFrom(list[0]?.serverTime, startedAt));
      setListTick(Date.now());
      if (list.length > 0) {
        setFallbackFilter(null);
      } else {
        const others = CAMPAIGN_FILTERS.map((f) => f.value).filter((v) => v !== filter);
        const checks = await Promise.all(
          others.map((v) =>
            fetchCampaigns(0, 1, v)
              .then((r) => (Array.isArray(r?.content) && r.content.length > 0 ? v : null))
              .catch(() => null),
          ),
        );
        if (requestId !== listRequestRef.current) return;
        const firstAvailable = checks.find(Boolean) || null;
        setFallbackFilter(firstAvailable);
        // On initial open with no explicit filter, jump straight to the next available tab (Active -> Awaiting -> Completed).
        if (!userPickedFilterRef.current && firstAvailable) {
          userPickedFilterRef.current = true;
          setFilter(firstAvailable);
          return;
        }
      }
    } catch {
      if (requestId !== listRequestRef.current) return;
      setCampaigns([]);
      setListError(true);
    } finally {
      if (requestId === listRequestRef.current) setLoading(false);
    }
  }, [filter, userId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const loadMoreList = useCallback(async () => {
    if (loadingMoreList || listLast) return;
    const requestId = listRequestRef.current;
    setLoadingMoreList(true);
    try {
      const res = await fetchCampaigns(listPage + 1, PAGE_SIZE, filter);
      if (requestId !== listRequestRef.current) return;
      const more = Array.isArray(res?.content) ? res.content : [];
      setCampaigns((prev) => [
        ...prev,
        ...more.filter((c) => !prev.some((old) => sameId(old.campaignId ?? old.id, c.campaignId ?? c.id))),
      ]);
      setListPage(res?.number ?? listPage + 1);
      setListLast(res?.last ?? true);
    } catch {
      // keep what is shown; the button stays for another try
    } finally {
      setLoadingMoreList(false);
    }
  }, [loadingMoreList, listLast, listPage, filter]);

  // Pending campaign ID when a guest taps a campaign card to view full details.
  const pendingCampaignRef = useRef(null);

  const openCampaign = useCallback((c) => {
    const cid = c.campaignId ?? c.id;
    if (!userId) {
      pendingCampaignRef.current = cid;
      setGuestSheetVisible(true);
      return;
    }
    preferredDrawRef.current = null;
    setSelectedCampaignId(cid);
  }, [userId]);

  // Back from details always returns to the campaign list first.
  const handleBack = useCallback(() => {
    if (selectedCampaignId != null) {
      setSelectedCampaignId(null);
      return true;
    }
    navigation.goBack();
    return true;
  }, [selectedCampaignId, navigation]);

  useEffect(() => {
    if (!isFocused || selectedCampaignId == null) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", handleBack);
    return () => sub.remove();
  }, [isFocused, selectedCampaignId, handleBack]);

  // This campaign's draws are watched here while the page is open (the
  // app-wide Live Draw watcher leaves them to this page).
  useEffect(() => {
    if (!isFocused || selectedCampaignId == null) return undefined;
    return claimDrawWatch(`campaign:${selectedCampaignId}`);
  }, [isFocused, selectedCampaignId]);

  // Keeps "Closes in …" on the list cards current.
  useEffect(() => {
    if (!isFocused || selectedCampaignId != null) return undefined;
    setListTick(Date.now());
    const id = setInterval(() => setListTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, [isFocused, selectedCampaignId]);

  // Empty Awaiting tab: if the customer has entries waiting for an upcoming draw
  // of a campaign that is still active, point them to Active → that campaign.
  // Read once each time the empty Awaiting tab is shown (existing my-entries read).
  const [waitingCampaigns, setWaitingCampaigns] = useState([]);
  const awaitingEmpty = filter === "awaiting_results" && selectedCampaignId == null && !loading && !listError && campaigns.length === 0;
  useEffect(() => {
    if (!awaitingEmpty || !userId || !isFocused) {
      setWaitingCampaigns([]);
      return undefined;
    }
    let alive = true;
    fetchMyEntries(0, 50)
      .then((res) => {
        const rows = Array.isArray(res?.content) ? res.content : [];
        const names = [];
        rows.forEach((e) => {
          const waiting = e?.winningRank == null && statusBadge(e?.participationResult || e?.drawStatus).tone === "awaiting";
          const name = e?.campaignName;
          if (waiting && name && !names.includes(name)) names.push(name);
        });
        if (alive) setWaitingCampaigns(names);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [awaitingEmpty, userId, isFocused]);

  const changeFilter = useCallback((value) => {
    userPickedFilterRef.current = true;
    // Tapping the highlighted tab on a campaign's details returns to that tab's list.
    if (value === filter) {
      setSelectedCampaignId(null);
      return;
    }
    setSelectedCampaignId(null);
    setFilter(value);
  }, [filter]);

  // ── Selected campaign: detail, products, my purchases ──
  useEffect(() => {
    const campaignChanged = !sameId(lastDetailCampaignRef.current, selectedCampaignId);
    lastDetailCampaignRef.current = selectedCampaignId;
    if (campaignChanged) {
      // Clear the previous campaign's data at once so it is never shown under the new one.
      setDetail(null);
      setSelectedDrawId(null);
      setEligibleProducts([]);
      setEligibleTotal(0);
      setEligiblePage(0);
      setPurchases([]);
    }
    setLoadMoreError(false);
    setDetailError(false);
    if (!selectedCampaignId) {
      setDetailLoading(false);
      return undefined;
    }
    let alive = true;
    (async () => {
      setDetailLoading(campaignChanged);
      const startedAt = Date.now();
      try {
        const [d, prods] = await Promise.all([
          fetchCampaignDetail(selectedCampaignId),
          fetchCampaignEligibleProducts(selectedCampaignId, 0, PAGE_SIZE).catch(() => ({ content: [] })),
        ]);
        if (!alive) return;
        setDetail(keepIfSame(d));
        setClockOffset(keepOffset(serverOffsetFrom(d?.serverTime, startedAt)));
        setNowTick(Date.now());
        setEligibleProducts(Array.isArray(prods?.content) ? prods.content : []);
        setEligibleTotal(Number(prods?.totalElements ?? prods?.content?.length ?? 0));
        setEligiblePage(0);
        // Keep the chosen draw if it still exists, else the current draw (website rule).
        const schedule = Array.isArray(d?.luckyDrawSchedule) ? d.luckyDrawSchedule : [];
        const preferred = preferredDrawRef.current;
        preferredDrawRef.current = null;
        setSelectedDrawId((prev) => {
          if (preferred != null && schedule.some((row) => sameId(row.drawId, preferred))) return preferred;
          if (prev != null && schedule.some((row) => sameId(row.drawId, prev))) return prev;
          return d?.currentDrawId ?? schedule[0]?.drawId ?? null;
        });
      } catch {
        if (alive) {
          setDetail(null);
          setDetailError(true);
        }
      } finally {
        if (alive) setDetailLoading(false);
      }
    })();

    return () => { alive = false; };
  }, [selectedCampaignId, userId, detailReloadKey]);

  // ── My purchases for the opened campaign (own loader so Retry reloads only this) ──
  const [purchasesReloadKey, setPurchasesReloadKey] = useState(0);
  useEffect(() => {
    if (!userId || !selectedCampaignId) {
      setPurchases([]);
      setPurchasesError(false);
      return undefined;
    }
    let alive = true;
    const cid = selectedCampaignId;
    setPurchasesLoading(true);
    setPurchasesError(false);
    fetchMyPurchases(cid)
      .then((list) => { if (alive) setPurchases(Array.isArray(list) ? list : []); })
      .catch((err) => {
        if (!alive) return;
        // The reason is shown only in development builds, to help diagnose server errors.
        setPurchasesError(__DEV__ ? `${err?.status ?? ""} ${err?.message ?? ""}`.trim() || true : true);
      })
      .finally(() => { if (alive) setPurchasesLoading(false); });
    return () => { alive = false; };
  }, [selectedCampaignId, userId, detailReloadKey, purchasesReloadKey]);
  const retryPurchases = useCallback(() => setPurchasesReloadKey((k) => k + 1), []);

  // The highlighted tab follows the opened campaign's stage (e.g. opened from Home).
  useEffect(() => {
    if (!detail) return;
    const value = String(campaignCustomerStage(detail)).toLowerCase();
    if (CAMPAIGN_FILTERS.some((f) => f.value === value)) setFilter(value);
  }, [detail]);

  // ── Re-check the campaign at each purchase-window boundary (≤30s), like the website ──
  useEffect(() => {
    if (!detail || !isFocused || !appActive) return undefined;
    const delay = nextCampaignRefresh(detail, Date.now() + clockOffset);
    const timer = setTimeout(async () => {
      const cid = selectedRef.current;
      const startedAt = Date.now();
      try {
        const d = await fetchCampaignDetail(cid);
        if (!sameId(selectedRef.current, cid) || !d) return;
        setDetail(keepIfSame(d));
        setClockOffset(keepOffset(serverOffsetFrom(d.serverTime, startedAt)));
      } catch {
        // keep the last known detail; the next tick retries
      } finally {
        setNowTick(Date.now());
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [detail, clockOffset, nowTick, isFocused, appActive]);

  // ── Selected draw: my participation, published results, verified participants (polled) ──
  useEffect(() => {
    // Switching draws: show the last known data for that draw at once (no
    // empty flash / re-layout), then refresh it in the background.
    const cacheKey = `${selectedCampaignId}:${selectedDrawId}`;
    const cached = drawCacheRef.current.get(cacheKey);
    setParticipation(cached?.participation ?? null);
    setDrawResults(cached?.results ?? null);
    setParticipants(cached?.participants ?? []);
    setParticipantsTotal(cached?.total ?? 0);
    setParticipantsPage(0);
    setParticipantsLast(cached?.last ?? true);
    setParticipantsError(false);
    participantPagesRef.current = 0;
    if (!selectedCampaignId || selectedDrawId == null) {
      setDrawLoading(false);
      return undefined;
    }
    let alive = true;
    let timer;
    const cid = selectedCampaignId;
    const drawId = selectedDrawId;
    setDrawLoading(!cached);
    let unchanged = 0; // polls in a row with the same results (server clock ignored)
    let lastSig = null;
    let sideAt = 0; // when participation + participants were last read
    let lastPart = null;
    const refresh = async () => {
      // Results every time; participation + participants on the first check,
      // every 30s, and right after the results change.
      const readSide = () => Promise.all([
        userId ? fetchMyParticipation(cid, drawId).catch(() => null) : Promise.resolve(null),
        fetchPublicParticipants(cid, drawId, 0, PAGE_SIZE).catch(() => null),
      ]);
      const first = sideAt === 0;
      // First check: all three together (no extra wait before the page fills).
      const [res, firstSide] = await Promise.all([
        fetchLuckyDrawResults(cid, drawId).catch(() => null),
        first ? readSide() : Promise.resolve(null),
      ]);
      if (!alive) return;
      const resSig = stableJson(res);
      const withSide = first || Date.now() - sideAt >= SIDE_REFRESH_MS || (resSig !== null && resSig !== lastSig && lastSig !== null);
      let part = null;
      let pub = null;
      if (withSide) {
        sideAt = Date.now();
        [part, pub] = firstSide || (await readSide());
        if (!alive) return;
        if (part) lastPart = part;
      }
      // Accept only responses for this exact campaign + draw.
      if (part && (part.campaignId == null || sameId(part.campaignId, cid)) && (part.drawId == null || sameId(part.drawId, drawId))) {
        setParticipation(keepIfSame(part));
      }
      if (res && sameId(res.campaignId, cid) && sameId(res.luckyDrawId, drawId)) setDrawResults(keepIfSame(res));
      if (!withSide) {
        // participants not re-read this time: keep what is shown
      } else if (pub) {
        const rows = Array.isArray(pub.content) ? pub.content : [];
        if (participantPagesRef.current === 0) {
          setParticipants(keepIfSame(rows));
          setParticipantsLast(pub.last ?? true);
        } else {
          // Keep pages the user already loaded; refresh the first page in place.
          const fresh = new Set(rows.map((r) => String(r.publicParticipantId)));
          setParticipants((prev) => keepIfSame([...rows, ...prev.filter((r) => !fresh.has(String(r.publicParticipantId)))])(prev));
        }
        setParticipantsTotal(Number(pub.totalElements ?? rows.length));
        setParticipantsError(false);
      } else {
        setParticipantsError(true);
      }
      setDrawLoading(false);
      unchanged = resSig !== null && resSig === lastSig ? unchanged + 1 : 0;
      lastSig = resSig;
      {
        const prev = drawCacheRef.current.get(cacheKey) || {};
        const okPart = part && (part.campaignId == null || sameId(part.campaignId, cid)) && (part.drawId == null || sameId(part.drawId, drawId));
        const okRes = res && sameId(res.campaignId, cid) && sameId(res.luckyDrawId, drawId);
        drawCacheRef.current.set(cacheKey, {
          participation: okPart ? part : prev.participation ?? null,
          results: okRes ? res : prev.results ?? null,
          participants: pub && Array.isArray(pub.content) ? pub.content : prev.participants ?? [],
          total: pub ? Number(pub.totalElements ?? pub.content?.length ?? 0) : prev.total ?? 0,
          last: pub ? pub.last ?? true : prev.last ?? true,
        });
      }
      // Website polling rules: stop once the draw is final (blocked, cancelled,
      // or completed with every winner published); poll every 1.5s once the
      // draw is due or running; before that, wake up at the draw time (max 15s).
      const status = String(res?.luckyDrawStatus || "").toUpperCase();
      const terminal = Boolean(res) && (
        status === "BLOCKED"
        || status === "CANCELLED"
        || (status === "COMPLETED" && Number(res?.winnersRemaining ?? 0) === 0)
      );
      if (!terminal && isFocused) {
        const phase = status || String((part ?? lastPart)?.drawPhase || "").toUpperCase();
        const now = Date.now() + clockOffsetRef.current;
        const drawAtMs = Date.parse(drawAtRef.current || "");
        const isDrawDue = Number.isFinite(drawAtMs) && now >= drawAtMs;
        const fast = isDrawDue || ["DRAWING", "DRAW_PENDING", "FINALIZING", "FROZEN", "AWAITING_RESULTS"].includes(phase);
        // Results long overdue (3h+ past the draw time): once a minute, unless the
        // server says the draw is running right now.
        const stale = Number.isFinite(drawAtMs) && now - drawAtMs > STALE_DRAW_MS && phase !== "DRAWING";
        // Fast while waiting; calmer after ~15s with no change (back to fast on any change).
        const delay = stale
          ? STALE_POLL_MS
          : fast
          ? (unchanged >= CALM_AFTER && phase !== "DRAWING" ? CALM_POLL_MS : FAST_POLL_MS)
          : Number.isFinite(drawAtMs) && drawAtMs > now
            ? Math.min(Math.max(250, drawAtMs - now), 15000)
            : 15000;
        if (appActiveRef.current) timer = setTimeout(refresh, delay);
        else resumePollRef.current = refresh; // continue when the app is back in front
      }
    };
    refresh();
    return () => { alive = false; clearTimeout(timer); resumePollRef.current = null; };
  }, [selectedCampaignId, selectedDrawId, userId, detailReloadKey, isFocused]);

  // Back in front: run the paused draw poll once (it reschedules itself).
  useEffect(() => {
    if (!appActive || !resumePollRef.current) return;
    const run = resumePollRef.current;
    resumePollRef.current = null;
    run();
  }, [appActive]);

  // ── Product & prize photos: item's own image, else lookup by productId (as on the website) ──
  const prizeSource = Array.isArray(detail?.rankRewards) ? detail.rankRewards : null;
  useEffect(() => {
    const missing = Array.from(
      new Set(
        [...eligibleProducts, ...(prizeSource || [])]
          .filter((p) => !productImageOf(p))
          .map((p) => p.productId || p.id)
          .filter((pid) => pid != null && !productImageCache.has(pid)),
      ),
    );
    if (missing.length === 0) return undefined;
    let alive = true;
    Promise.all(
      missing.map((pid) =>
        getProductImages(pid)
          .then((imgs) => [pid, imgs ? imgs.frontViewUrl || imgs.topViewUrl || imgs.backViewUrl || null : null])
          .catch(() => [pid, null]),
      ),
    ).then((pairs) => {
      pairs.forEach(([pid, url]) => productImageCache.set(pid, url));
      if (alive) setProductImageMap(Object.fromEntries(productImageCache));
    });
    return () => { alive = false; };
  }, [eligibleProducts, prizeSource]);

  // ── Derived display values ──
  const serverNow = nowTick + clockOffset;
  clockOffsetRef.current = clockOffset;
  const schedule = useMemo(
    () => (Array.isArray(detail?.luckyDrawSchedule) ? detail.luckyDrawSchedule : []),
    [detail],
  );
  const selectedRow = useMemo(
    () => schedule.find((row) => sameId(row.drawId, selectedDrawId)),
    [schedule, selectedDrawId],
  );
  const stage = detail ? selectedDrawStage(detail, selectedRow, serverNow) : "COMPLETED";
  drawAtRef.current = selectedRow?.scheduledDrawAt || detail?.currentScheduledDrawAt || null;
  const purchaseOpenNow = detail ? campaignPurchaseOpen(detail, serverNow) : false;
  const isCurrentDraw = detail != null && sameId(selectedDrawId, detail.currentDrawId);
  const isOpen = purchaseOpenNow && stage === "ACTIVE" && isCurrentDraw;
  const showDrawView = stage === "AWAITING_RESULTS" || stage === "COMPLETED";

  const drawAt = selectedRow?.scheduledDrawAt || detail?.currentScheduledDrawAt;
  const drawType = drawTypeLine(detail?.campaignType, selectedRow?.sequenceNumber);
  const opensAt = selectedRow?.purchaseOpensAt || detail?.purchaseStartsAt;
  const closesAt = selectedRow?.purchaseClosesAt || detail?.purchaseEndsAt;
  const minGrams = detail?.minimumWeightGrams != null ? Number(detail.minimumWeightGrams) : null;
  const configuredWinners = selectedRow?.configuredWinnerCount ?? detail?.configuredWinnerCount ?? null;

  // Rewards belong to one draw; show them only for that draw.
  const rankRewards = useMemo(() => {
    if (!detail) return [];
    if (detail.rewardDrawId != null && !sameId(detail.rewardDrawId, selectedDrawId)) return [];
    return Array.isArray(detail.rankRewards) ? detail.rankRewards : [];
  }, [detail, selectedDrawId]);

  const winners = useMemo(
    () => (detail ? publishedWinners(drawResults, detail.campaignId ?? selectedCampaignId, selectedDrawId) : []),
    [drawResults, detail, selectedCampaignId, selectedDrawId],
  );

  const detailBanners = useMemo(() => {
    const raw = Array.isArray(detail?.banners) && detail.banners.length > 0
      ? [...detail.banners].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
      : detail?.primaryBanner
        ? [detail.primaryBanner]
        : [];
    return raw
      .map((b) => ({ ...b, resolvedUrl: b?.url ? resolveImageUrl(b.url) : null }))
      .filter((b) => Boolean(b.resolvedUrl));
  }, [detail]);

  const cleanedDesc = useMemo(() => cleanDescription(detail?.description), [detail]);
  const termsText = useMemo(() => cleanTerms(detail?.termsAndConditions), [detail]);
  const sortedCampaigns = useMemo(() => sortCampaignsForDisplay(campaigns), [campaigns]);

  const howItWorks = useMemo(() => [
    { icon: "bag-check-outline", text: "Choose from the eligible gold or silver products" },
    {
      icon: "scale-outline",
      text: minGrams != null
        ? `Purchase at least ${minGrams}g within the campaign window`
        : "Complete a qualifying purchase within the campaign window",
    },
    { icon: "card-outline", text: "Complete checkout and payment verification" },
    { icon: "ticket-outline", text: "Receive your verified lucky draw entry code" },
    {
      icon: "trophy-outline",
      text: rankRewards.length > 0
        ? `Watch the draw results and claim your prize — ${rewardHeadline(rankRewards)}`
        : "Watch the draw results and claim your prize",
    },
  ], [minGrams, rankRewards]);

  const prizes = useMemo(() => rankRewards.map((rw, idx) => {
    const pid = rw.productId ?? rw.rewardProductId ?? null;
    return {
      key: String(rw.id || rw.rewardId || `${rw.rank}-${idx}`),
      rank: rw.rank || rw.winningRank || idx + 1,
      name: rewardName(rw),
      specs: rewardSpecs(rw),
      deliveryDate: rw.expectedDeliveryDate || null,
      imageUri: rewardImageOf(rw) || (pid != null ? productImageMap[pid] : null) || null,
      productId: pid,
    };
  }), [rankRewards, productImageMap]);
  // Same rewards with the photo already found for the prize list, so the winner
  // rows and popups show the actual prize image straight away.
  const rewardsWithPhotos = useMemo(() => rankRewards.map((rw) => {
    if (rewardImageOf(rw)) return rw;
    const pid = rw.productId ?? rw.rewardProductId ?? null;
    const url = pid != null ? productImageMap[pid] : null;
    return url ? { ...rw, imageUrl: url } : rw;
  }), [rankRewards, productImageMap]);

  // ── Actions ──
  const handleJoinWithProduct = useCallback(async (prod) => {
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
    if (!isOpen || !prod.purchasable || prod.campaignEligible === false) {
      Alert.alert("Unavailable", "This product is not currently purchasable for this campaign.");
      return;
    }
    const drawAtRequest = drawRef.current;
    setAddingVariantId(variantId);
    try {
      // Re-confirm with the server right before adding to cart (website rule).
      const fresh = await confirmCampaignAvailability(detail.campaignId ?? selectedCampaignId, fetchCampaignDetail);
      if (!sameId(fresh.currentDrawId, drawAtRequest)) {
        throw new Error("The current draw has changed. Please refresh the campaign.");
      }
      await addToCart(userId, productId, variantId, 1);
      const cart = await getCart(userId).catch(() => null);
      if (cart?.itemsInCart) dispatch(setCartCount(cart.itemsInCart.length));
      navigation.navigate("PgCheckout", { campaignId: selectedCampaignId });
    } catch (err) {
      Alert.alert("Action Failed", err?.message || "Unable to add campaign product.");
    } finally {
      setAddingVariantId(null);
    }
  }, [userId, isOpen, detail, dispatch, navigation, selectedCampaignId]);

  // The details screen builds its page from route.params.product when the
  // product endpoint doesn't return one (as Home/Search/Wishlist already pass).
  const handleViewPrizeProduct = useCallback((prize) => {
    if (prize?.productId == null) return;
    navigation.navigate("PgProductDetails", {
      productId: prize.productId,
      product: {
        id: prize.productId,
        productId: prize.productId,
        name: prize.name,
        productName: prize.name,
        imageUrl: prize.imageUri || "",
      },
    });
  }, [navigation]);

  const handleOpenProduct = useCallback((item) => {
    const productId = item.productId || item.id;
    if (!productId) return;
    const variantId = item.variantId || item.productVariantId;
    navigation.navigate("PgProductDetails", {
      productId,
      product: {
        id: productId,
        productId,
        name: item.productName || item.name || "",
        productName: item.productName || item.name || "",
        imageUrl: productImageOf(item) || productImageMap[productId] || "",
        description: item.description || "",
        variants: variantId
          ? [{
            id: variantId,
            price: item.price,
            mrp: item.mrp,
            purity: item.purityCode ?? item.purity,
            weight: item.weightGrams,
          }]
          : [],
      },
    });
  }, [navigation, productImageMap]);

  const handleLoadMoreProducts = async () => {
    if (!selectedCampaignId || loadingMore || eligibleProducts.length >= eligibleTotal) return;
    const campaignAtRequest = selectedCampaignId;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const next = eligiblePage + 1;
      const res = await fetchCampaignEligibleProducts(campaignAtRequest, next, PAGE_SIZE);
      if (selectedRef.current !== campaignAtRequest) return;
      const items = Array.isArray(res?.content) ? res.content : [];
      setEligibleProducts((prev) => [...prev, ...items]);
      setEligiblePage(next);
    } catch {
      if (selectedRef.current === campaignAtRequest) setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadMoreParticipants = useCallback(async () => {
    if (!selectedCampaignId || selectedDrawId == null || loadingMoreParticipants || participantsLast) return;
    const cid = selectedCampaignId;
    const drawId = selectedDrawId;
    setLoadingMoreParticipants(true);
    try {
      const nextPage = participantsPage + 1;
      const pub = await fetchPublicParticipants(cid, drawId, nextPage, PAGE_SIZE);
      if (!sameId(selectedRef.current, cid) || !sameId(drawRef.current, drawId)) return;
      const items = Array.isArray(pub?.content) ? pub.content : [];
      setParticipants((prev) => {
        const seen = new Set(prev.map((r) => String(r.publicParticipantId)));
        return [...prev, ...items.filter((r) => !seen.has(String(r.publicParticipantId)))];
      });
      setParticipantsPage(nextPage);
      participantPagesRef.current = nextPage;
      setParticipantsLast(pub?.last ?? true);
    } catch {
      // the panel keeps its rows; the user can tap again
    } finally {
      setLoadingMoreParticipants(false);
    }
  }, [selectedCampaignId, selectedDrawId, loadingMoreParticipants, participantsLast, participantsPage]);

  // Rewards for any draw of this campaign (for a live draw that isn't the selected
  // chip): only when they belong to that draw, with the prize photos already found.
  const rewardsForDraw = useCallback((did) => {
    if (!detail || (detail.rewardDrawId != null && !sameId(detail.rewardDrawId, did))) return [];
    const list = Array.isArray(detail.rankRewards) ? detail.rankRewards : [];
    return list.map((rw) => {
      if (rewardImageOf(rw)) return rw;
      const pid = rw.productId ?? rw.rewardProductId ?? null;
      const url = pid != null ? productImageMap[pid] : null;
      return url ? { ...rw, imageUrl: url } : rw;
    });
  }, [detail, productImageMap]);
  const viewDraw = useCallback((did) => setSelectedDrawId(did), []);

  const openRewards = useCallback(() => navigation.navigate("PgRewards"), [navigation]);
  const openSignIn = useCallback(() => setGuestSheetVisible(true), []);
  const pendingDrawKeyRef = useRef(null);
  const retryDetail = useCallback(() => setDetailReloadKey((k) => k + 1), []);
  // Hero button: products while buying is open, otherwise the draw results.
  const scrollToTarget = useCallback(() => {
    const y = showDrawView ? resultsYRef.current : productsYRef.current;
    scrollRef.current?.scrollTo({ y: Math.max(0, detailYRef.current + y - 8), animated: true });
  }, [showDrawView]);

  // A new tab or campaign always opens at the top, so its banner and title are visible.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [filter, selectedCampaignId]);

  // ── Campaign list: cards rise in as they first become visible ──
  const [seenCards, setSeenCards] = useState({});
  // Cards that already rose in for this tab: shown at once when the list is
  // rebuilt (coming back from a campaign), no empty flash while they replay.
  const enteredRef = useRef(new Set());
  useEffect(() => { setSeenCards({}); enteredRef.current = new Set(); }, [filter]);
  const onViewableCards = useRef(({ viewableItems }) => {
    viewableItems.forEach(({ key }) => enteredRef.current.add(key));
    setSeenCards((prev) => {
      let next = null;
      viewableItems.forEach(({ key }) => { if (!prev[key]) (next ||= { ...prev })[key] = true; });
      return next || prev;
    });
  }).current;
  const cardViewability = useRef({ itemVisiblePercentThreshold: 10 }).current;

  // Always ends the spinner, and keeps it up briefly: an instant true→false
  // can leave Android's pull-to-refresh circle stuck over the banner.
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const startedAt = Date.now();
    try {
      await loadList();
      setDetailReloadKey((k) => k + 1);
    } finally {
      const wait = Math.max(0, 500 - (Date.now() - startedAt));
      setTimeout(() => setRefreshing(false), wait);
    }
  }, [loadList]);

  useEffect(() => {
    if (!userId || !isFocused) {
      if (!userId) setMyPrizes([]);
      return undefined;
    }
    let alive = true;
    fetchMyPrizes(0, 50)
      .then((res) => { if (alive) setMyPrizes(Array.isArray(res?.content) ? res.content : []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [userId, isFocused, detailReloadKey]);

  const unclaimedPrize = useMemo(() => firstClaimablePrize(myPrizes), [myPrizes]);
  const myWin = useMemo(
    () => myPrizes.find((p) => sameId(p.campaignId, selectedCampaignId) && (selectedDrawId == null || sameId(p.drawId, selectedDrawId))) ?? null,
    [myPrizes, selectedCampaignId, selectedDrawId],
  );
  const openMyPrizes = useCallback(() => navigation.navigate("PgRewards", { tab: "prizes" }), [navigation]);

  // Website: on a finished draw, "View Winners" takes a winner straight to their prize.
  const onHeroCta = useCallback(() => {
    if (stage === "COMPLETED" && myWin) openMyPrizes();
    else scrollToTarget();
  }, [stage, myWin, openMyPrizes, scrollToTarget]);

  // Hero call-to-action, as on the website.
  const cta = useMemo(() => {
    if (stage === "UPCOMING") return { label: "Opens Soon", disabled: true };
    if (stage === "ACTIVE") {
      return isOpen
        ? { label: "Shop Eligible Products", disabled: false }
        : { label: isCurrentDraw ? "Checking Availability…" : "Not Open for This Draw", disabled: true };
    }
    // Website: closed draws point to their results.
    if (stage === "AWAITING_RESULTS") return { label: "View Draw Details", disabled: false, icon: "time-outline" };
    if (stage === "COMPLETED") return { label: "View Winners", disabled: false, icon: "trophy-outline" };
    return null;
  }, [stage, isOpen, isCurrentDraw]);

  // ── Render helpers ──
  const renderFilterBar = () => (
    <View style={styles.filterBar}>
      <UnderlineTabs
        style={styles.tabsFlex}
        items={TAB_ITEMS}
        value={filter}
        onChange={changeFilter}
      />
      {userId && (
        <TouchableOpacity
          style={styles.rewardsBtn}
          onPress={openRewards}
          activeOpacity={0.7}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={unclaimedPrize ? "My prizes, unclaimed prize waiting" : "My entries and prizes"}
        >
          <Text style={styles.rewardsText}>My prizes</Text>
          {unclaimedPrize ? <View style={styles.prizeDot} /> : null}
        </TouchableOpacity>
      )}
    </View>
  );

  const renderDrawSelector = () => {
    if (schedule.length <= 1) return null;
    return (
      <View style={styles.section}>
        <SectionHeader eyebrow="Choose a draw" title="Lucky draws" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.drawChips}>
          {schedule.map((row) => {
            const active = sameId(row.drawId, selectedDrawId);
            const rowStage = selectedDrawStage(detail, row, serverNow);
            const tc = toneColors(STAGE_PRESENTATION[rowStage].tone);
            return (
              <PressableScale
                key={String(row.drawId)}
                style={[styles.drawChip, active && styles.chipActive]}
                onPress={() => setSelectedDrawId(row.drawId)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.drawChipTitle, active && styles.chipTitleActive]}>
                  Draw {row.sequenceNumber ?? ""} · {formatShortDate(row.businessDate || row.scheduledDrawAt)}
                </Text>
                <Text style={[styles.chipStatus, { color: tc.fg }]}>{STAGE_PRESENTATION[rowStage].label}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // readOnly: the list without Buy & Enter (Awaiting tab — entries are closed).
  const renderProducts = ({ readOnly = false } = {}) => (
    <View style={styles.section}>
      <SectionHeader
        eyebrow={readOnly ? "Entries closed for this draw" : "Buy any to enter"}
        title="Eligible products"
        right={(
          <Text style={styles.sectionCount}>
            {eligibleTotal || eligibleProducts.length} {(eligibleTotal || eligibleProducts.length) === 1 ? "item" : "items"}
          </Text>
        )}
      />
      {eligibleProducts.length === 0 ? (
        <View style={styles.inlineEmpty}>
          <Text style={styles.mutedText}>No eligible products available for this campaign.</Text>
        </View>
      ) : (
        <View style={styles.productList}>
          {eligibleProducts.map((item, i) => {
            const pid = item.productId || item.id;
            const vid = item.variantId || item.productVariantId;
            return (
              <EligibleProductCard
                key={String(vid || pid || i)}
                item={item}
                imageUri={productImageOf(item) || productImageMap[pid] || null}
                isOpen={isOpen}
                busy={addingVariantId != null && addingVariantId === vid}
                anyBusy={addingVariantId != null}
                onOpen={handleOpenProduct}
                onBuy={handleJoinWithProduct}
                divider={i > 0}
                hideAction={readOnly}
              />
            );
          })}
        </View>
      )}
      {eligibleProducts.length < eligibleTotal && (
        <TouchableOpacity style={styles.outlineBtn} onPress={handleLoadMoreProducts} disabled={loadingMore}>
          {loadingMore ? (
            <ActivityIndicator size="small" color={UI.brown} />
          ) : (
            <Text style={styles.outlineBtnText}>
              {loadMoreError
                ? "Couldn't load more — Tap to retry"
                : `Load more (${eligibleTotal - eligibleProducts.length} remaining)`}
            </Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );

  // Qualified in another draw of this campaign (the selected draw may show "Not
  // started"): say so, so the customer knows they did take part. Display only.
  const otherQualified = !participation?.entryCode
    ? purchases.filter((p) => p?.drawId != null && !sameId(p.drawId, selectedDrawId)
      && String(p.eligibilityContribution || "").toUpperCase() === "QUALIFYING")
    : [];
  const otherDates = [...new Set(otherQualified.map((p) => (p.drawBusinessDate ? formatShortDate(p.drawBusinessDate) : null)).filter(Boolean))];
  const otherDrawNote = otherQualified.length
    ? `You qualified for the ${otherDates.length ? otherDates.join(", ") : "earlier"} draw${otherDates.length > 1 ? "s" : ""} of this campaign. See My Entries & Prizes for your entry code.`
    : null;

  const renderParticipation = () => (
    <ParticipationCard
      signedIn={Boolean(userId)}
      participation={participation}
      minimum={minGrams}
      loading={drawLoading}
      purchaseWindowClosed={stage !== "ACTIVE"}
      onOpenPrizes={openRewards}
      onSignIn={openSignIn}
      otherDrawNote={otherDrawNote}
      drawAt={drawAt}
      drawType={drawType}
    />
  );

  // Live draw stage (website draw page): shown while the draw is pending, and for
  // the wheel reveal when a winner is published while the customer is watching.
  // Keep the stage mounted for a draw that was pending on screen, so a winner
  // published at the very end still gets its wheel reveal after the stage flips.
  const stageDrawKey = `${selectedCampaignId}:${selectedDrawId}`;
  if (stage === "AWAITING_RESULTS") pendingDrawKeyRef.current = stageDrawKey;
  const showDrawStage = stage === "AWAITING_RESULTS" || pendingDrawKeyRef.current === stageDrawKey;
  const renderDrawStage = () => (showDrawStage ? (
    <DrawStagePanel
      drawKey={`${selectedCampaignId}:${selectedDrawId}`}
      stage={stage}
      drawAt={drawAt}
      offset={clockOffset}
      drawRowStatus={selectedRow?.drawStatus}
      results={drawResults}
      winners={winners}
      participants={participants}
      participantsTotal={participantsTotal}
      loading={drawLoading}
      onRefresh={retryDetail}
      rewards={rewardsWithPhotos}
      campaignName={detail?.campaignName || detail?.name}
      myWin={myWin}
      autoOpen={isFocused && !guestSheetVisible}
      participated={enteredSelected}
      onWinnerRevealed={retryDetail}
      onClaimPrize={openMyPrizes}
      onViewWinners={scrollToTarget}
    />
  ) : null);

  const renderDrawResults = () => (
    <DrawResultsPanel
      drawKey={`${selectedCampaignId}:${selectedDrawId}`}
      drawAt={drawAt}
      configuredWinners={configuredWinners}
      results={drawResults}
      winners={winners}
      participants={participants}
      participantsTotal={participantsTotal}
      participantsLoading={drawLoading}
      participantsError={participantsError}
      canLoadMore={!participantsLast}
      loadingMore={loadingMoreParticipants}
      onLoadMore={handleLoadMoreParticipants}
      rewards={rewardsWithPhotos}
      campaignName={detail?.campaignName || detail?.name}
      myWin={myWin}
      onClaimPrize={openMyPrizes}
      participated={enteredSelected}
      active={isFocused && appActive && !guestSheetVisible}
      ready={!drawLoading}
    />
  );

  const renderDetail = () => {
    if (detailLoading) {
      return (
        <View style={styles.stateBox}>
          <ActivityIndicator size="small" color={UI.brown} />
          <Text style={styles.mutedText}>Loading campaign…</Text>
        </View>
      );
    }
    if (detailError) {
      return (
        <View style={styles.stateBox}>
          <Ionicons name="cloud-offline-outline" size={26} color={UI.muted} />
          <Text style={styles.stateTitle}>Couldn't load this campaign</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={retryDetail} activeOpacity={0.8}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!detail) return null;

    return (
      <View style={styles.detailWrap} onLayout={(e) => { detailYRef.current = e.nativeEvent.layout.y; }}>
        <CampaignOverviewCard
          detail={detail}
          banners={detailBanners}
          stage={stage}
          opensAt={opensAt}
          closesAt={closesAt}
          offset={clockOffset}
          selfPickup={Boolean(detail.prizeCollectionMethods?.selfPickup)}
          cta={cta}
          onCta={onHeroCta}
        />

        {/* Another draw of this campaign published its result: Live Draw for participants */}
        <OtherDrawLiveWatcher
          campaignId={detail.campaignId ?? selectedCampaignId}
          campaignName={detail.campaignName || detail.name}
          schedule={schedule}
          selectedDrawId={selectedDrawId}
          active={isFocused && appActive}
          autoOpen={!guestSheetVisible}
          rewardsForDraw={rewardsForDraw}
          onClaimPrize={openMyPrizes}
          onViewDraw={viewDraw}
        />

        {(() => {
          const facts = (
            <CampaignFactsCard
              opensAt={opensAt}
              closesAt={closesAt}
              minGrams={minGrams}
              eligibilityMode={detail.eligibilityMode}
              winners={configuredWinners}
              drawAt={drawAt}
              drawType={drawType}
              availabilityMessage={stage === "ACTIVE" ? detail.availabilityMessage : null}
              sponsorName={detail.sponsorName}
              sponsorDetails={detail.sponsorDetails}
            />
          );
          const prizeList = <PrizeList prizes={prizes} onViewProduct={handleViewPrizeProduct} />;
          // Verified participants of the selected draw (already loaded above).
          const strip = participants.length ? (
            <ParticipantsMarquee participants={participants} total={participantsTotal} active={isFocused && appActive} />
          ) : null;
          // Once the customer has entered (entry code, a verified qualifying
          // purchase, or a payment awaiting verification), "Your entry" moves
          // to the top, right under the campaign card.
          const hasEntry = Boolean(userId && participation && (
            participation.entryCode
            || Number(participation.verifiedQualifyingWeight) > 0
            || Number(participation.qualifyingPurchaseCount) > 0
            || participation.paymentVerificationPending
          ));
          const sections = [
            ...(hasEntry ? [["progress", renderParticipation()]] : []),
            ["draws", renderDrawSelector()],
            ["facts", facts],
            ...(showDrawView
              ? [
                ["stage", renderDrawStage()],
                ["strip", strip],
                ["results", renderDrawResults()],
                // Awaiting: eligible products stay visible (read-only); Completed keeps them under "Good to know".
                ...(stage === "AWAITING_RESULTS" ? [["products", renderProducts({ readOnly: true })]] : []),
                ["prizes", prizeList],
                ["progress", userId && !hasEntry ? renderParticipation() : null],
              ]
              : [["strip", strip], ["products", renderProducts()], ["progress", hasEntry ? null : renderParticipation()], ["prizes", prizeList]]),
            // My purchases only after a successful response: a failed request hides the section.
            ["purchases", userId && !purchasesError && !purchasesLoading ? <MyPurchasesPanel purchases={purchases} loading={false} error={false} onRetry={retryPurchases} selectedDrawId={selectedDrawId} schedule={schedule} /> : null],
          ].filter(([, node]) => node);
          // Sections show at once (no fade/slide while scrolling — testers saw it as blur/jumping).
          return sections.map(([key, node]) => (
            <View
              key={key}
              onLayout={(e) => {
                const y = e.nativeEvent.layout.y;
                if (key === "products") productsYRef.current = y;
                if (key === "results") resultsYRef.current = y;
              }}
            >
              {node}
            </View>
          ));
        })()}

        <View style={styles.collapsibles}>
          <Text style={styles.groupLabel}>Good to know</Text>
          <HowToParticipateVideo />
          <View style={styles.groupBox}><View style={styles.groupInner}>
          {stage === "COMPLETED" && (
            <CollapsibleSection icon="bag-handle-outline" title="Eligible products" summary={`${eligibleTotal || eligibleProducts.length} items in this campaign`}>
              {renderProducts()}
            </CollapsibleSection>
          )}

          <CollapsibleSection icon="help-circle-outline" title="How to participate" summary={`${howItWorks.length} simple steps to enter`}>
            <View style={styles.steps}>
              {howItWorks.map((step, i) => (
                <View key={step.icon} style={styles.step}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step.text}</Text>
                  <Ionicons name={step.icon} size={17} color={UI.gold} />
                </View>
              ))}
            </View>
          </CollapsibleSection>

          {cleanedDesc ? (
            <CollapsibleSection
              icon="information-circle-outline"
              title="About this campaign"
              summary={cleanedDesc.split("\n")[0]}
            >
              <Text style={styles.rulesText}>{cleanedDesc}</Text>
            </CollapsibleSection>
          ) : null}

          {termsText ? (
            <CollapsibleSection
              icon="document-text-outline"
              title="Terms & Conditions"
              summary="Eligibility, draw rules and prize delivery"
            >
              <Text style={styles.rulesText}>{termsText}</Text>
            </CollapsibleSection>
          ) : null}
          </View></View>
        </View>
      </View>
    );
  };

  const renderBody = () => {
    const unclaimedBanner = (
      <UnclaimedPrizeBanner prize={unclaimedPrize} onPress={openMyPrizes} style={styles.unclaimedWrap} />
    );

    // ── Details of the chosen campaign ──
    if (selectedCampaignId != null && !userId) {
      return (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIcon}>
            <Ionicons name="trophy-outline" size={26} color={UI.gold} />
          </View>
          <Text style={styles.stateTitle}>Sign in to view campaign details</Text>
          <Text style={styles.emptyDesc}>
            Login or register to see full campaign details, eligible products, and lucky draw rules.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={openSignIn} activeOpacity={0.8} accessibilityRole="button">
            <Text style={styles.retryText}>Login / Register</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (selectedCampaignId != null) {
      return (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={UI.brown} colors={[UI.brown]} />}
        >
          {renderDetail()}
        </ScrollView>
      );
    }

    // ── Campaign list ──
    if (loading && !refreshing) {
      return <PgLoader label="Loading campaigns..." fullscreen={false} />;
    }
    if (listError) {
      return (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIcon}>
            <Ionicons name="cloud-offline-outline" size={26} color={UI.gold} />
          </View>
          <Text style={styles.stateTitle}>Couldn't load campaigns</Text>
          <Text style={styles.emptyDesc}>Campaigns are unavailable right now. Please try again in a moment.</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadList} activeOpacity={0.8}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (campaigns.length === 0 && !fallbackFilter) {
      return (
        <ScrollView
          contentContainerStyle={styles.comingSoonWrap}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={UI.brown} colors={[UI.brown]} />}
        >
          <ComingSoonBanner />
          <Text style={styles.stateTitle}>Campaigns are coming soon</Text>
          <Text style={styles.emptyDesc}>
            There are no active, upcoming, or completed campaigns right now. Check back soon for gold & silver lucky draws.
          </Text>
        </ScrollView>
      );
    }
    if (campaigns.length === 0 && filter === "active") {
      const nextLabel = CAMPAIGN_FILTERS.find((f) => f.value === fallbackFilter)?.label || "Upcoming";
      return (
        <ScrollView
          contentContainerStyle={styles.comingSoonWrap}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={UI.brown} colors={[UI.brown]} />}
        >
          <ComingSoonBanner />
          <Text style={styles.stateTitle}>New lucky draw coming soon</Text>
          <Text style={styles.emptyDesc}>
            There's no active campaign right now. See what's available under {nextLabel}.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => changeFilter(fallbackFilter)} activeOpacity={0.8} accessibilityRole="button">
            <Text style={styles.retryText}>View {nextLabel}</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }
    if (campaigns.length === 0) {
      const nextLabel = CAMPAIGN_FILTERS.find((f) => f.value === fallbackFilter)?.label;
      return (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIcon}>
            <Ionicons name="sparkles-outline" size={26} color={UI.gold} />
          </View>
          <Text style={styles.stateTitle}>No campaigns here right now</Text>
          {waitingCampaigns.length > 0 ? (
            <>
              <Text style={styles.emptyDesc}>
                Your {waitingCampaigns.length === 1 ? "entry is" : "entries are"} waiting for an upcoming draw. Find {waitingCampaigns.length === 1 ? "it" : "them"} under{" "}
                <Text style={styles.emptyStrong}>Active → {waitingCampaigns.join(", ")}</Text>.
              </Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => changeFilter("active")} activeOpacity={0.8} accessibilityRole="button">
                <Text style={styles.retryText}>Go to Active</Text>
              </TouchableOpacity>
            </>
          ) : nextLabel ? (
            <>
              <Text style={styles.emptyDesc}>
                No campaigns in this tab right now. Check {nextLabel} for available campaigns.
              </Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => changeFilter(fallbackFilter)} activeOpacity={0.8} accessibilityRole="button">
                <Text style={styles.retryText}>View {nextLabel}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.emptyDesc}>
              Try another tab or check back soon for upcoming gold & silver lucky draws.
            </Text>
          )}
        </View>
      );
    }
    const listNow = listTick + listOffset;
    return (
      <FlatList
        data={sortedCampaigns}
        keyExtractor={(c) => String(c.campaignId ?? c.id)}
        renderItem={({ item, index }) => (
          <FadeInView
            replayKey={filter}
            play={Boolean(seenCards[String(item.campaignId ?? item.id)])}
            skip={enteredRef.current.has(String(item.campaignId ?? item.id))}
            delay={index < 6 ? index * 60 : 0}
            distance={18}
          >
            <CampaignListCard campaign={item} now={listNow} onOpen={openCampaign} />
          </FadeInView>
        )}
        extraData={`${listNow}:${Object.keys(seenCards).length}`}
        onViewableItemsChanged={onViewableCards}
        viewabilityConfig={cardViewability}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={ListGap}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        ListHeaderComponent={(
          <>
            {unclaimedBanner}
            <Text style={styles.listCaption}>
              {campaigns.length} {campaigns.length === 1 ? "campaign" : "campaigns"} · All times in IST
            </Text>
          </>
        )}
        ListFooterComponent={!listLast ? (
          <TouchableOpacity style={styles.outlineBtn} onPress={loadMoreList} disabled={loadingMoreList}>
            {loadingMoreList
              ? <ActivityIndicator size="small" color={UI.brown} />
              : <Text style={styles.outlineBtnText}>Load more campaigns</Text>}
          </TouchableOpacity>
        ) : null}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={UI.brown} colors={[UI.brown]} />}
      />
    );
  };

  return (
    <PgLayout title="Campaigns & Lucky Draw" showBack onBack={handleBack} headerBg={BRAND.deep}>
      <View style={styles.root}>
        {selectedCampaignId == null && renderFilterBar()}
        {renderBody()}
      </View>

      <GuestLoginSheet
        visible={guestSheetVisible}
        onClose={() => {
          pendingCampaignRef.current = null;
          setGuestSheetVisible(false);
        }}
        onSuccess={() => {
          setGuestSheetVisible(false);
          if (pendingCampaignRef.current != null) {
            const cid = pendingCampaignRef.current;
            pendingCampaignRef.current = null;
            preferredDrawRef.current = null;
            setSelectedCampaignId(cid);
          }
        }}
      />
    </PgLayout>
  );
}

const ListGap = () => <View style={{ height: 10 }} />;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" }, // cream paper page (from PgLayout)
  scroll: { paddingBottom: pgTheme.space.xxl + 8 },
  prizeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: UI.danger },
  unclaimedWrap: { paddingHorizontal: pgTheme.space.lg, paddingTop: 12 },

  // Stage tabs: compact underline tabs on white (same as Home)
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: pgTheme.space.lg,
    backgroundColor: "#FFFFFF",
  },
  tabsFlex: { flex: 1 },
  rewardsBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10, marginLeft: 2, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: UI.line, alignSelf: "center", minHeight: 28 },
  rewardsText: { fontSize: 13, fontWeight: "600", color: UI.green },

  // Campaign list
  listContent: { paddingHorizontal: pgTheme.space.lg, paddingBottom: pgTheme.space.xxl + 8 },
  listCaption: { fontSize: 12, color: UI.muted, paddingTop: 14, paddingBottom: 10 },

  // Draw selector
  chipActive: { borderColor: UI.goldBright, backgroundColor: UI.goldSoft },
  chipStatus: { fontSize: 11, fontWeight: "600" },
  chipTitleActive: { color: UI.ink, fontWeight: "600" },
  drawChips: { gap: 8 },
  drawChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    backgroundColor: "#FFFFFF",
    gap: 3,
  },
  drawChipTitle: { fontSize: 12, fontWeight: "600", color: UI.body },

  // Detail
  detailWrap: { paddingHorizontal: pgTheme.space.lg, paddingTop: 14, gap: 24 },
  section: { gap: 12 },
  sectionCount: { fontSize: 12, color: UI.muted },
  productList: { borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, borderRadius: 12, paddingHorizontal: 12, backgroundColor: "#FFFFFF" },
  inlineEmpty: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: UI.line,
    alignItems: "center",
  },
  // Secondary button: flat champagne, 40dp (design standards).
  outlineBtn: {
    height: pgTheme.button.height.md,
    borderRadius: pgTheme.button.radius,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.actionSecondaryBg,
  },
  outlineBtnText: { fontSize: pgTheme.button.fontSize.md, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionSecondary },

  collapsibles: { gap: 10 },
  // Good to know: one light container whose rows are split by hairlines.
  groupBox: { borderWidth: StyleSheet.hairlineWidth, borderColor: UI.line, borderRadius: 12, paddingHorizontal: 14, overflow: "hidden" },
  groupInner: { marginTop: -1 },
  groupLabel: { ...TEXT.title, marginBottom: 2 },
  steps: { gap: 10 },
  step: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: UI.goldSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { fontSize: 12, fontWeight: "600", color: UI.gold },
  stepText: { flex: 1, fontSize: pgTheme.font.body, lineHeight: 20, color: UI.body },
  rulesText: { fontSize: pgTheme.font.body, lineHeight: 21, color: UI.body },

  // States
  stateBox: { alignItems: "center", gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  stateTitle: { fontSize: 16, fontWeight: "600", color: UI.ink, textAlign: "center" },
  mutedText: { fontSize: 13, color: UI.muted, textAlign: "center" },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: pgTheme.button.paddingX.md,
    height: pgTheme.button.height.md,
    borderRadius: pgTheme.button.radius,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.actionPrimary, // Retry: primary (maroon)
  },
  retryText: { fontSize: pgTheme.button.fontSize.md, fontWeight: pgTheme.button.fontWeight, color: pgTheme.colors.onActionPrimary },
  emptyBox: { alignItems: "center", padding: 40, gap: 8, marginTop: 30 },
  comingSoonWrap: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 14,
    paddingBottom: pgTheme.space.xxl + 8,
  },
  comingSoonCard: {
    marginBottom: 10,
    borderRadius: pgTheme.radius.card,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.dividerLine,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: UI.goldSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyDesc: { fontSize: 13, color: UI.muted, textAlign: "center", lineHeight: 19 },
  emptyStrong: { fontWeight: "600", color: UI.ink },
});
