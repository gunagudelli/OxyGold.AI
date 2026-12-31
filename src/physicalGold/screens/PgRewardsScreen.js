import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSelector } from "react-redux";
import { useFocusEffect } from "@react-navigation/native";
import { selectUserId } from "../../store/authSlice";
import { fetchMyPrizes, fetchMyEntries } from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import PgEmptyState from "../components/PgEmptyState";
import GuestLoginSheet from "../components/GuestLoginSheet";
import PrizeClaimSheet from "../components/campaigns/PrizeClaimSheet";
import { EntryCard, PrizeCard } from "../components/campaigns/RewardCards";
import { FadeInView, PressableScale } from "../components/campaigns/motion";
import { BRAND, UI, entryDrawTime, statusBadge } from "../components/campaigns/campaignUi";
import { loadCampaignDetail } from "../hooks/useHomeCampaigns";
import * as pgTheme from "../theme";

const PAGE_SIZE = 20;

// An entry whose draw has not concluded yet (no winning rank, and its status is
// still qualified / entered / awaiting results — not won, not won-lost, not ended).
const isAwaitingResult = (e) =>
  e?.winningRank == null && ["awaiting", "live", "upcoming"].includes(statusBadge(e?.participationResult || e?.drawStatus).tone);
const TABS = [
  { key: "entries", label: "My Entries" },
  { key: "prizes", label: "My Prizes" },
];

// One paged list (entries or prizes) with load-more and stale-response protection.
function usePagedList(fetchPage, enabled) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const requestRef = useRef(0);

  // silent: refresh in place (screen shown again) — no loader, the list stays on screen.
  const load = useCallback(async (silent = false) => {
    if (!enabled) return;
    const id = ++requestRef.current;
    if (!silent) setLoading(true);
    setError(false);
    try {
      const res = await fetchPage(0, PAGE_SIZE);
      if (id !== requestRef.current) return;
      const rows = Array.isArray(res?.content) ? res.content : [];
      setItems(rows);
      setTotal(Number(res?.totalElements ?? rows.length));
      setPage(0);
      setLast(res?.last ?? rows.length < PAGE_SIZE);
    } catch {
      if (id === requestRef.current && !silent) setError(true);
    } finally {
      if (id === requestRef.current) setLoading(false);
    }
  }, [fetchPage, enabled]);

  const loadMore = useCallback(async () => {
    if (!enabled || last || loadingMore || loading) return;
    const id = requestRef.current;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await fetchPage(next, PAGE_SIZE);
      if (id !== requestRef.current) return;
      const rows = Array.isArray(res?.content) ? res.content : [];
      setItems((prev) => [...prev, ...rows]);
      setPage(next);
      setLast(res?.last ?? rows.length < PAGE_SIZE);
    } catch {
      // keep what we have; the footer button lets the user retry
    } finally {
      setLoadingMore(false);
    }
  }, [enabled, last, loadingMore, loading, page, fetchPage]);

  return { items, total, last, loading, loadingMore, error, load, loadMore };
}

export default function PgRewardsScreen({ navigation, route }) {
  const userId = useSelector(selectUserId);
  // Open on the tab the caller asked for; otherwise My Entries, switching to
  // My Prizes once we know the user actually has a prize.
  const requestedTab = route?.params?.tab === "prizes" || route?.params?.tab === "entries" ? route.params.tab : null;
  const initialTab = requestedTab || "entries";
  const [tab, setTab] = useState(initialTab);
  const [claimPrizeItem, setClaimPrizeItem] = useState(null);
  const [guestSheetVisible, setGuestSheetVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const entries = usePagedList(fetchMyEntries, Boolean(userId));
  const prizes = usePagedList(fetchMyPrizes, Boolean(userId));
  const { load: loadEntries } = entries;

  // Each entry's scheduled draw time comes from its campaign's schedule
  // (my-entries only carries the draw date). One cached detail read per campaign.
  const [schedules, setSchedules] = useState({}); // campaignId → luckyDrawSchedule
  const [stages, setStages] = useState({}); // campaignId → customerStage (same cached detail read)
  const entryCampaignIds = useMemo(
    () => [...new Set(entries.items.map((e) => e?.campaignId).filter((id) => id != null).map(String))],
    [entries.items],
  );
  useEffect(() => {
    let alive = true;
    entryCampaignIds.forEach((cid) => {
      loadCampaignDetail(cid).then((d) => {
        const rows = d?.luckyDrawSchedule;
        if (alive && Array.isArray(rows)) setSchedules((s) => (s[cid] === rows ? s : { ...s, [cid]: rows }));
        const stage = d?.customerStage;
        if (alive && stage) setStages((s) => (s[cid] === stage ? s : { ...s, [cid]: stage }));
      }).catch(() => {});
    });
    return () => { alive = false; };
  }, [entryCampaignIds]);
  const { load: loadPrizes } = prizes;

  const loadedAtRef = useRef(0);
  useEffect(() => {
    loadedAtRef.current = Date.now();
    loadEntries();
    loadPrizes();
  }, [loadEntries, loadPrizes]);

  // Shown again (back from a draw, a claim, a Live Draw): refresh in place so a
  // result or claim published meanwhile shows up. At most every 15s.
  useFocusEffect(
    useCallback(() => {
      if (Date.now() - loadedAtRef.current < 15000) return;
      loadedAtRef.current = Date.now();
      loadEntries(true);
      loadPrizes(true);
    }, [loadEntries, loadPrizes]),
  );

  // Opened again with a tab asked for (e.g. "Claim prize" → My Prizes): show it.
  const routeParams = route?.params;
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeParams]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadEntries(), loadPrizes()]);
    setRefreshing(false);
  }, [loadEntries, loadPrizes]);


  // A tap on a tab/summary is the user's choice; never override it.
  const userPickedTabRef = useRef(false);
  const selectTab = useCallback((key) => {
    userPickedTabRef.current = true;
    setTab(key);
  }, []);
  useEffect(() => {
    if (requestedTab || userPickedTabRef.current) return;
    if (!prizes.loading && prizes.total > 0) setTab("prizes");
  }, [requestedTab, prizes.loading, prizes.total]);

  const viewDraw = useCallback((e) => {
    navigation.navigate("PgCampaigns", { campaignId: e.campaignId, drawId: e.drawId });
  }, [navigation]);

  // Entries awaiting results first (display order only; the server's order is kept within each group).
  const sortedEntries = useMemo(() => {
    const rows = entries.items.map((e, i) => ({ e, i, w: isAwaitingResult(e) ? 0 : 1 }));
    return rows.sort((a, b) => a.w - b.w || a.i - b.i).map((r) => r.e);
  }, [entries.items]);
  const pendingCount = useMemo(() => entries.items.filter(isAwaitingResult).length, [entries.items]);

  const list = tab === "entries" ? entries : prizes;
  const listItems = tab === "entries" ? sortedEntries : prizes.items;

  const renderEmpty = () => {
    if (list.loading) return <PgLoader label={tab === "entries" ? "Loading your entries…" : "Loading your prizes…"} fullscreen={false} />;
    if (list.error) {
      return (
        <PgEmptyState
          icon="cloud-offline-outline"
          tone="error"
          title={`Couldn't load ${tab === "entries" ? "your entries" : "your prizes"}`}
          text="Check your connection and try again."
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={list.load}
        />
      );
    }
    // Simple empty states driven by the real entries data.
    const isEntries = tab === "entries";
    const waiting = !isEntries && pendingCount > 0;
    const title = isEntries ? "No entries yet" : "No prizes yet";
    const desc = isEntries
      ? "Buy an eligible product during an active campaign to get your entry code."
      : waiting
        ? `You have ${pendingCount} ${pendingCount === 1 ? "entry" : "entries"} awaiting results.`
        : entries.total > 0
          ? "Your entries didn't win this time. Join an active campaign for another chance."
          : "Join a lucky draw campaign for a chance to win.";
    return (
      <FadeInView>
        <PgEmptyState
          icon={waiting ? "hourglass-outline" : isEntries ? "ticket-outline" : "gift-outline"}
          title={title}
          text={desc}
          actionLabel={waiting ? "View my entries" : "Explore campaigns"}
          onAction={waiting ? () => selectTab("entries") : () => navigation.navigate("PgCampaigns")}
        />
      </FadeInView>
    );
  };

  const renderFooter = () => {
    if (list.items.length === 0) return null;
    return (
      <View style={styles.footer}>
        {!list.last ? (
          <TouchableOpacity style={styles.moreBtn} onPress={list.loadMore} disabled={list.loadingMore} activeOpacity={0.8}>
            {list.loadingMore
              ? <ActivityIndicator size="small" color={UI.brown} />
              : <Text style={styles.moreText}>Load more {tab === "entries" ? "entries" : "prizes"}</Text>}
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <PgLayout title="My Entries & Prizes" showBack onBack={() => navigation.goBack()} headerBg={BRAND.deep}>
      <View style={styles.root}>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = tab === t.key;
            const count = t.key === "entries" ? entries.total : prizes.total;
            return (
              <PressableScale
                key={t.key}
                containerStyle={{ flex: 1 }}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => selectTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{t.label}</Text>
                {userId && count > 0 ? (
                  <View style={[styles.count, active && styles.countActive]}>
                    <Text style={[styles.countText, active && styles.countTextActive]}>{count}</Text>
                  </View>
                ) : null}
              </PressableScale>
            );
          })}
        </View>

        {!userId ? (
          <PgEmptyState
            icon="lock-closed-outline"
            title="Sign in to see your entries & prizes"
            text="Your lucky draw entries and prizes are linked to your account."
            actionLabel="Sign in"
            onAction={() => setGuestSheetVisible(true)}
          />
        ) : (
          <FlatList
            key={tab}
            data={list.loading && !refreshing ? [] : listItems}
            keyExtractor={(item, i) =>
              tab === "entries"
                ? `${item.campaignId}-${item.drawId}-${item.entryCode || i}`
                : String(item.winnerId ?? i)}
            renderItem={({ item, index }) => (
              <FadeInView delay={Math.min(index, 6) * 60}>
                {tab === "entries"
                  ? (
                    <EntryCard
                      entry={item}
                      drawAt={entryDrawTime(item, schedules[String(item.campaignId)])}
                      campaignActive={stages[String(item.campaignId)] === "ACTIVE"}
                      onViewDraw={viewDraw}
                      onViewPrize={() => selectTab("prizes")}
                    />
                  )
                  : <PrizeCard prize={item} onOpen={setClaimPrizeItem} />}
              </FadeInView>
            )}
            ListHeaderComponent={(
              <View style={list.items.length > 0 && tab !== "entries" ? styles.header : null}>
                {list.items.length > 0 && tab !== "entries" ? (
                  <View style={styles.listHead}>
                    <Text style={styles.listTitle} numberOfLines={1} accessibilityRole="header">
                      {tab === "entries" ? "Your Entries" : "Your Prizes"}
                    </Text>
                    <View style={styles.listPill}>
                      <Text style={styles.listPillText}>{list.total}</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            )}
            ListEmptyComponent={renderEmpty}
            ListFooterComponent={renderFooter}
            contentContainerStyle={[styles.list, tab === "entries" && styles.listTight]}
            ItemSeparatorComponent={tab === "entries" ? Divider : Separator}
            initialNumToRender={6}
            windowSize={7}
            removeClippedSubviews
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={UI.brown} colors={[UI.brown]} />}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>

      {claimPrizeItem ? (
        <PrizeClaimSheet
          prize={claimPrizeItem}
          userId={userId}
          onClose={() => setClaimPrizeItem(null)}
          onClaimed={loadPrizes}
          onAddAddress={() => {
            setClaimPrizeItem(null);
            navigation.navigate("PgAddress", { userId });
          }}
        />
      ) : null}

      <GuestLoginSheet
        visible={guestSheetVisible}
        onClose={() => setGuestSheetVisible(false)}
        onSuccess={() => setGuestSheetVisible(false)}
      />
    </PgLayout>
  );
}

const Separator = () => <View style={styles.separator} />;
const Divider = () => <View style={styles.divider} />;

const styles = StyleSheet.create({
  header: { gap: 12, marginBottom: 10 },
  listHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  listTitle: { flexShrink: 1, fontSize: 18, fontWeight: "700", letterSpacing: -0.2, color: UI.ink },
  listPill: { minWidth: 22, alignItems: "center", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: pgTheme.colors.pillBg },
  listPillText: { fontSize: 11, fontWeight: "700", color: pgTheme.colors.pillInk, fontVariant: ["tabular-nums"] },
  separator: { height: 8 },
  listTight: { paddingTop: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: UI.line, marginLeft: 76 },
  tabBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 2,
    paddingBottom: 10,
    backgroundColor: BRAND.deep,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  tabActive: { backgroundColor: "#EBCB86", borderColor: "#EBCB86" },
  tabText: { fontSize: 13, fontWeight: "600", color: BRAND.onDarkMuted, flexShrink: 1 },
  list: { paddingHorizontal: pgTheme.space.lg, paddingTop: 14, paddingBottom: pgTheme.space.xxl + 8, flexGrow: 1 },
  root: { flex: 1, backgroundColor: "transparent" },
  tabTextActive: { color: BRAND.deep },
  count: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  countActive: { backgroundColor: BRAND.deep },
  countText: { fontSize: 10, fontWeight: "700", color: BRAND.onDarkMuted },
  countTextActive: { color: "#EBCB86" },
  footer: { paddingTop: 14 },
  moreBtn: { height: 46, borderRadius: 12, borderWidth: 1, borderColor: UI.creamLine, alignItems: "center", justifyContent: "center", backgroundColor: UI.cream },
  moreText: { fontSize: 13, fontWeight: "600", color: UI.brown },
});
