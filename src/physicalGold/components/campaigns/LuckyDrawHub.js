import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import useAppActive from "../../hooks/useAppActive";
import { Ionicons } from "@expo/vector-icons";
import { fetchLuckyDrawResults, fetchMyParticipation, fetchMyPrizes, fetchPublicParticipants } from "../../api/physicalGoldApi";
import * as pgTheme from "../../theme";
import CampaignSpotlightCard, { CampaignSpotlightCarousel } from "../CampaignSpotlightCard";
import { HUB_TABS } from "../../hooks/useHomeCampaigns";
import { WATCH_BACK_MS, WATCH_LEAD_MS, isDrawFinal, publishedWinners, recentlyPublished, sameId, watchDelay, watchSignature, winnerDisplayName } from "./campaignUi";
import LiveDrawModal from "./LiveDrawModal";
import { useReduceMotion } from "./luckyFx";
import { claimCelebration, claimLiveReveal, joinedDraw, markCelebrated } from "./campaignEntry";
import UnderlineTabs from "./UnderlineTabs";
import HowToParticipateVideo from "./HowToParticipateVideo";
import { claimDrawWatch, useLiveDrawBusy } from "./liveDrawRegistry";

// Home Lucky Draw hub, same behaviour as the web storefront hub:
// tabs Active · Live Draw · Winners · Upcoming (only the ones with campaigns),
// shortcuts to My Entries / My Prizes, and for the Live Draw tab a results check
// that opens the spinning-wheel popup the moment the admin publishes a winner.
// Existing endpoints only: lucky-draw results, public participants, my prizes.

// Maroon pill version of the title (gold ring + letters unchanged). The
// original dark-brown one is kept at assets/lucky-draw-title.png.
const LUCKY_DRAW_TITLE = require("../../../../assets/lucky-draw-title-maroon.png");
const TAB_LABEL = { active: "Active", live: "Live Draw", winners: "Winners", upcoming: "Upcoming" };
const SIDE_REFRESH_MS = 30 * 1000; // participant list re-read while a draw is pending
const WINNER_FLIP_MS = 3000;
const PARTICIPANTS_PAGE = 20;
const WATCH_MAX = 6; // due draws watched for a published winner while Home is in front

const idOf = (c) => c?.campaignId ?? c?.id;
const drawIdOf = (c) => c?.currentDrawId ?? c?.luckyDrawSchedule?.[0]?.drawId ?? null;
const winnerKey = (w) => `${w.rank}:${w.publicWinnerId}`;
// Cheap change check for poll results, so an unchanged response doesn't re-render Home.
const sig = (v) => {
  try { return JSON.stringify(v); } catch { return String(Math.random()); }
};

// Winners strip: cycles through the published winners on its own, so the
// rotation re-renders only this line (not the hub and its banner carousel).
const WinnerStrip = memo(function WinnerStrip({ winners, active, onPress }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [winners]);
  useEffect(() => {
    if (winners.length < 2 || !active) return undefined;
    const id = setInterval(() => setIdx((i) => (i + 1) % winners.length), WINNER_FLIP_MS);
    return () => clearInterval(id);
  }, [winners.length, active]);
  const flip = winners.length ? winners[idx % winners.length] : null;
  if (!flip) return null;
  return (
    <TouchableOpacity
      style={styles.strip}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Winner rank ${flip.rank}: ${winnerDisplayName(flip).name}`}
    >
      <View style={styles.rankBadge}>
        <Text style={styles.rankText}>#{flip.rank}</Text>
      </View>
      <Text style={styles.stripText} numberOfLines={1}>
        <Text style={styles.stripStrong}>{winnerDisplayName(flip).name}</Text>
        {flip.rewardProductName ? ` won ${flip.rewardProductName}` : " won"}
      </Text>
      <Ionicons name="chevron-forward" size={15} color={MUTED} />
    </TouchableOpacity>
  );
});

// "Lucky Draw" title art (600×127): 36 tall on normal phones, smaller on narrow
// ones so it and "My Entries | My Prizes" always fit on one row.
const TITLE_RATIO = 600 / 127;
const LINKS_W = 175; // "My Entries | My Prizes" + gap
function titleSize(screenW) {
  const h = Math.max(24, Math.min(36, Math.floor((screenW - pgTheme.space.lg * 2 - LINKS_W) / TITLE_RATIO)));
  return { height: h, width: Math.round(h * TITLE_RATIO) };
}

function LuckyDrawHub({ groups, counts, active, autoOpen = active, userId, onOpenCampaign, onOpenEntries, onOpenPrizes }) {
  const { width: screenW } = useWindowDimensions();
  const titleStyle = useMemo(() => titleSize(screenW), [screenW]);
  const tabs = useMemo(() => HUB_TABS.filter((t) => groups[t]?.length > 0), [groups]);
  const [tab, setTab] = useState(null);
  const [page, setPage] = useState(0);
  const [results, setResults] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [participantsTotal, setParticipantsTotal] = useState(0);
  const [myPrizes, setMyPrizes] = useState([]);
  const [modal, setModal] = useState({ open: false, winner: undefined, campaign: null, drawId: undefined });
  const drawCacheRef = useRef(new Map()); // `${campaign}:${draw}` → { results, participants, total, checkedAt, sideAt }
  const appActive = useAppActive();
  const reduced = useReduceMotion();
  const fade = useRef(new Animated.Value(1)).current;
  const seenRef = useRef(new Set()); // winners already shown, per draw: never replay old draws
  const hydratedRef = useRef(new Set()); // draws whose existing winners were recorded as history
  // Newly published winners waiting for the Live Draw screen (one at a time).
  const [queue, setQueue] = useState([]);
  const lastSigRef = useRef({ results: null, participants: null });
  const liveBusy = useLiveDrawBusy(); // another Live Draw (app-wide) already on screen

  // Keep the selected tab valid; purchase-ready campaigns first (web order).
  useEffect(() => {
    if (tabs.length && !tabs.includes(tab)) {
      setTab(tabs[0]);
      setPage(0);
    }
  }, [tabs, tab]);

  const changeTab = useCallback(
    (t) => {
      if (t === tab) return;
      setTab(t);
      setPage(0);
      if (reduced) return;
      fade.setValue(0.35);
      Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    },
    [tab, reduced, fade],
  );

  const loadMyPrizes = useCallback(() => {
    if (!userId) return;
    fetchMyPrizes(0, 20)
      .then((res) => setMyPrizes(Array.isArray(res?.content) ? res.content : []))
      .catch(() => {});
  }, [userId]);
  useEffect(() => {
    loadMyPrizes();
  }, [loadMyPrizes]);

  const list = tab ? groups[tab] || [] : [];
  const onScreen = list[Math.min(page, Math.max(list.length - 1, 0))] || null;
  // While the popup is open it stays on the campaign that was tapped.
  const current = modal.open && modal.campaign ? modal.campaign : onScreen;
  const campaignId = idOf(current);
  // The draw being played (a campaign can have several draws a day), else its current draw.
  const drawId = modal.open && modal.drawId != null ? modal.drawId : drawIdOf(current);
  const needsResults = (tab === "live" || tab === "winners" || modal.open) && campaignId != null && drawId != null;
  // The campaign the main poll below keeps checking (the watcher skips it).
  const mainPollKey = needsResults && (tab === "live" || modal.open) ? `${campaignId}:${drawId}` : null;

  // A draw's winners: the first time, record them as history (never replayed);
  // afterwards return the ones published since, lowest rank first.
  // First look at a draw: existing winners are history, except ones published in
  // the last few minutes (`catchUp`: played once for a participant who wasn't
  // watching at that moment, e.g. the app was closed or in the background).
  const takeFresh = useCallback((drawKey, list) => {
    if (!hydratedRef.current.has(drawKey)) {
      hydratedRef.current.add(drawKey);
      list.forEach((w) => seenRef.current.add(`${drawKey}:${winnerKey(w)}`));
      return { fresh: recentlyPublished(list), catchUp: true };
    }
    const fresh = list.filter((w) => !seenRef.current.has(`${drawKey}:${winnerKey(w)}`));
    fresh.forEach((w) => seenRef.current.add(`${drawKey}:${winnerKey(w)}`));
    return { fresh: fresh.sort((a, b) => Number(a.rank) - Number(b.rank)), catchUp: false };
  }, []);

  // Official winner published: the live draw (countdown → wheel → winner) opens
  // by itself only for customers who took part in this draw (my-participation
  // for this campaign + draw). Others can still watch it: tapping the Live Draw
  // card, or a waiting room they opened, plays it.
  const participatedRef = useRef(new Map()); // drawKey → true once confirmed
  const [, setJoinedTick] = useState(0); // re-render once a draw's participation is confirmed
  // Another account signed in: its draws start fresh (nothing carried over).
  const userRef = useRef(userId);
  if (userRef.current !== userId) {
    userRef.current = userId;
    seenRef.current = new Set();
    hydratedRef.current = new Set();
    participatedRef.current = new Map();
  }
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);
  // Before the winner is out, read (and remember) whether the customer entered:
  // once a draw is decided the server stops showing a non-winning entry.
  const primedRef = useRef(new Map()); // drawKey → last check time
  const primeJoined = useCallback((drawKey) => {
    if (!userId || participatedRef.current.get(drawKey) === true) return;
    const last = primedRef.current.get(drawKey) || 0;
    if (Date.now() - last < 60 * 1000) return;
    primedRef.current.set(drawKey, Date.now());
    const [cid, did] = drawKey.split(":");
    fetchMyParticipation(cid, did)
      .catch(() => null)
      .then((part) => joinedDraw(part, cid, did))
      .then((ok) => {
        if (ok) participatedRef.current.set(drawKey, true);
      })
      .catch(() => {});
  }, [userId]);
  const announce = useCallback(async (drawKey, { fresh, catchUp }, campaign) => {
    if (!fresh.length) return;
    if (!catchUp) loadMyPrizes();
    let joined = participatedRef.current.get(drawKey) === true;
    if (!joined) {
      const [cid, did] = drawKey.split(":");
      const part = await fetchMyParticipation(cid, did).catch(() => null);
      joined = await joinedDraw(part, cid, did); // also an entry seen before the draw
      if (joined) participatedRef.current.set(drawKey, true);
    }
    if (!mountedRef.current) return;
    if (joined) setJoinedTick((t) => t + 1);
    if (catchUp) {
      // Catch-up only for participants, and only if this draw was never shown here or on the campaign page.
      if (!joined || !(await claimCelebration(drawKey)) || !mountedRef.current) return;
      loadMyPrizes();
    }
    setQueue((q) => [...q, ...fresh.map((winner) => ({ winner, campaign, drawKey, auto: joined }))]);
  }, [loadMyPrizes]);

  // Results + participants for the campaign on screen. Live Draw: checked every
  // few seconds until the draw finishes; Winners: loaded once.
  useEffect(() => {
    // Last known numbers for this draw (no flash of "0" while the carousel moves).
    const cached = drawCacheRef.current.get(`${campaignId}:${drawId}`);
    setResults(cached?.results ?? null);
    setParticipants(cached?.participants ?? []);
    lastSigRef.current = { results: sig(cached?.results ?? null), participants: sig(cached?.participants ?? []) };
    setParticipantsTotal(cached?.total ?? 0);
    if (!needsResults || !active || !appActive) return undefined;
    let alive = true;
    let timer;
    const drawKey = `${campaignId}:${drawId}`;
    const release = mainPollKey ? claimDrawWatch(mainPollKey) : null; // app-wide watcher leaves it to Home
    const row = (current?.luckyDrawSchedule || []).find((r) => sameId(r?.drawId, drawId));
    const drawAtMs = Date.parse(row?.scheduledDrawAt || "");
    let unchanged = 0;
    let lastRes = null;
    let sideAt = cached?.sideAt || 0;
    // Carousel came back to a draw checked moments ago: wait out the rest of the
    // usual delay instead of asking again at once (overdue draws: once a minute).
    const age = cached?.checkedAt ? Date.now() - cached.checkedAt : Infinity;
    const firstWait = Math.max(0, watchDelay(0, drawAtMs) - age);
    const poll = async () => {
      // Results every check; the participant list on the first check, every
      // 30s, and right after the results change (wheel names stay current).
      const first = sideAt === 0;
      const [res, firstPub] = await Promise.all([
        fetchLuckyDrawResults(campaignId, drawId).catch(() => null),
        first ? fetchPublicParticipants(campaignId, drawId, 0, PARTICIPANTS_PAGE).catch(() => null) : Promise.resolve(null),
      ]);
      if (!alive) return;
      const resNow = sig(res);
      const changed = lastRes !== null && resNow !== lastRes;
      unchanged = resNow === lastRes ? unchanged + 1 : 0;
      lastRes = resNow;
      let pub = firstPub;
      if (!first && (changed || Date.now() - sideAt >= SIDE_REFRESH_MS)) {
        pub = await fetchPublicParticipants(campaignId, drawId, 0, PARTICIPANTS_PAGE).catch(() => null);
        if (!alive) return;
      }
      if (first || pub) sideAt = Date.now();
      if (res && sameId(res.campaignId, campaignId) && sameId(res.luckyDrawId, drawId)) {
        const resSig = sig(res);
        if (resSig !== lastSigRef.current.results) {
          lastSigRef.current.results = resSig;
          setResults(res);
        }
        const published = publishedWinners(res, campaignId, drawId);
        if (!published.length) primeJoined(drawKey);
        announce(drawKey, takeFresh(drawKey, published), current);
      }
      const prev = drawCacheRef.current.get(drawKey) || {};
      const okRes = res && sameId(res.campaignId, campaignId) && sameId(res.luckyDrawId, drawId) ? res : null;
      const rows = pub && Array.isArray(pub.content) ? pub.content : prev.participants || [];
      // Same number the website shows: verified (eligible) entries, else the participant total.
      const total = Number(okRes?.totalEligibleEntries ?? pub?.totalElements ?? prev.total ?? rows.length) || 0;
      drawCacheRef.current.set(drawKey, { results: okRes ?? prev.results ?? null, participants: rows, total, checkedAt: Date.now(), sideAt });
      const rowsSig = sig(rows);
      if (rowsSig !== lastSigRef.current.participants) {
        lastSigRef.current.participants = rowsSig;
        setParticipants(rows);
      }
      setParticipantsTotal(total);
      const status = String(res?.luckyDrawStatus || "").toUpperCase();
      const finished = Boolean(res) && (status === "BLOCKED" || status === "CANCELLED" || (status === "COMPLETED" && res.winnersRemaining === 0));
      if (mainPollKey && !finished) timer = setTimeout(poll, watchDelay(unchanged, drawAtMs));
    };
    if (firstWait > 0 && mainPollKey) timer = setTimeout(poll, firstWait);
    else if (firstWait === 0) poll();
    return () => {
      alive = false;
      clearTimeout(timer);
      release?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsResults, active, appActive, campaignId, drawId, mainPollKey, announce, takeFresh, primeJoined]);

  // Watch every draw that is due (results only), whichever tab is showing, so the
  // Live Draw screen opens by itself when an official winner is published. A
  // campaign can run several draws a day: the one being drawn may not be its
  // "current" draw, and the campaign may still sit in Active (next draw open).
  const [clock, setClock] = useState(() => Date.now());
  const watchList = useMemo(() => {
    const out = [];
    const keys = new Set();
    const add = (c, did, at = NaN) => {
      const key = `${idOf(c)}:${did}`;
      if (idOf(c) == null || did == null || keys.has(key)) return;
      keys.add(key);
      out.push({ key, campaign: c, drawId: did, at });
    };
    for (const c of [...(groups.live || []), ...(groups.active || [])]) {
      const rows = Array.isArray(c?.luckyDrawSchedule) ? c.luckyDrawSchedule : [];
      let found = false;
      rows.forEach((r) => {
        const at = Date.parse(r?.scheduledDrawAt);
        const st = String(r?.drawStatus || "").toUpperCase();
        if (!Number.isFinite(at) || at > clock + WATCH_LEAD_MS || at < clock - WATCH_BACK_MS) return;
        if (st === "CANCELLED" || st === "BLOCKED") return;
        add(c, r.drawId, at);
        found = true;
      });
      // Live campaign with no schedule at all: its current draw. (One whose draws
      // are all outside the window is not watched: they are days old.)
      if (!found && !rows.length && (groups.live || []).includes(c)) add(c, drawIdOf(c));
    }
    // Newest draws first, so long-overdue ones never crowd out a draw happening now.
    out.sort((a, b) => (Number.isFinite(b.at) ? b.at : Infinity) - (Number.isFinite(a.at) ? a.at : Infinity));
    return out.slice(0, WATCH_MAX);
  }, [groups, clock]);
  // Re-check when the next scheduled draw comes due.
  useEffect(() => {
    const next = [...(groups.live || []), ...(groups.active || [])]
      .flatMap((c) => (Array.isArray(c?.luckyDrawSchedule) ? c.luckyDrawSchedule : []))
      .map((r) => Date.parse(r?.scheduledDrawAt) - WATCH_LEAD_MS)
      .filter((t) => Number.isFinite(t) && t > clock);
    if (!next.length) return undefined;
    const id = setTimeout(() => setClock(Date.now()), Math.min(Math.min(...next) - clock + 500, 2147483000));
    return () => clearTimeout(id);
  }, [groups, clock]);
  const watchKey = watchList.map((w) => w.key).filter((k) => k !== mainPollKey).join(",");
  const liveListRef = useRef(watchList);
  liveListRef.current = watchList;
  useEffect(() => {
    if (!watchKey || !active || !appActive) return undefined;
    let alive = true;
    const timers = new Map(); // one pending timer per draw
    const releases = watchKey.split(",").map((key) => claimDrawWatch(key));
    watchKey.split(",").forEach((key) => {
      const [cid, did] = key.split(":");
      let lastSig = null;
      let unchanged = 0;
      const watch = async () => {
        const res = await fetchLuckyDrawResults(cid, did).catch(() => null);
        if (!alive) return;
        if (res && sameId(res.campaignId, cid) && sameId(res.luckyDrawId, did)) {
          const entry = liveListRef.current.find((w) => w.key === key);
          const published = publishedWinners(res, cid, did);
          if (!published.length) primeJoined(key);
          if (entry) announce(key, takeFresh(key, published), entry.campaign);
        }
        if (isDrawFinal(res)) return;
        const sigNow = watchSignature(res);
        unchanged = sigNow === lastSig ? unchanged + 1 : 0;
        lastSig = sigNow;
        const at = liveListRef.current.find((w) => w.key === key)?.at;
        timers.set(key, setTimeout(watch, watchDelay(unchanged, at)));
      };
      watch();
    });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      releases.forEach((r) => r());
    };
  }, [watchKey, active, appActive, announce, takeFresh, primeJoined]);

  // Open the next queued winner when nothing important is on screen: Home in
  // front, no sheet open, and no other draw playing. Participants get it
  // automatically; for anyone else it plays only in a waiting room they opened
  // for that campaign (it upgrades in place), otherwise it is skipped.
  useEffect(() => {
    if (!queue.length || !appActive) return;
    const [next, ...rest] = queue;
    const waitingSame = modal.open && !modal.winner && sameId(idOf(modal.campaign), idOf(next.campaign));
    if (!next.auto && !waitingSame) {
      setQueue(rest); // not a participant: no automatic popup
      return;
    }
    if (!autoOpen || (modal.open && !waitingSame) || (!modal.open && liveBusy)) return;
    setQueue(rest);
    // Already played on the campaign page: never show the same winner twice.
    if (!waitingSame && !claimLiveReveal(next.drawKey, next.winner)) return;
    setModal({
      open: true,
      winner: next.winner,
      campaign: modal.campaign || next.campaign,
      drawId: waitingSame ? modal.drawId : next.drawKey.split(":")[1],
    });
  }, [queue, autoOpen, appActive, modal, liveBusy]);

  const winners = useMemo(
    () => (current ? publishedWinners(results, campaignId, drawId) : []),
    [results, current, campaignId, drawId],
  );

  const myWin = useMemo(
    () => myPrizes.find((p) => sameId(p.campaignId, campaignId) && (drawId == null || sameId(p.drawId, drawId))) || null,
    [myPrizes, campaignId, drawId],
  );

  const openCard = useCallback(
    (c) => {
      const t = tab;
      if (t === "live" && sameId(idOf(c), campaignId)) {
        // Stay on Home: the honest waiting room (or the published winner's spin).
        setModal({ open: true, winner: winners[0], campaign: c });
        // Opened by hand: fireworks at the end only if this customer took part.
        const key = `${campaignId}:${drawId}`;
        if (userId && drawId != null && participatedRef.current.get(key) !== true) {
          fetchMyParticipation(campaignId, drawId)
            .catch(() => null)
            .then((part) => joinedDraw(part, campaignId, drawId))
            .then((ok) => {
              if (!mountedRef.current || !ok) return;
              participatedRef.current.set(key, true);
              setJoinedTick((t) => t + 1);
            })
            .catch(() => {});
        }
        return;
      }
      onOpenCampaign(c, t === "live" || t === "winners" ? drawIdOf(c) : undefined);
    },
    [tab, campaignId, drawId, userId, winners, onOpenCampaign],
  );

  const openCurrent = useCallback(() => openCard(current), [openCard, current]);
  const openCurrentResults = useCallback(() => onOpenCampaign(current, drawId), [onOpenCampaign, current, drawId]);

  const closeModal = useCallback(() => setModal({ open: false, winner: undefined, campaign: null, drawId: undefined }), []);

  if (!tabs.length || !tab) return null;

  const rewards = Array.isArray(current?.rankRewards) ? current.rankRewards : [];
  const isMeWinner = Boolean(myWin) && (!modal.winner || Number(modal.winner.rank) === Number(myWin.winningRank));
  // Winner fireworks only for customers who took part in this draw.
  // Named celebrateWin (not joinedDraw) so it doesn't shadow the imported
  // joinedDraw() helper that the callbacks above call.
  const celebrateWin = participatedRef.current.get(`${campaignId}:${drawId}`) === true || Boolean(myWin);

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <Image
          source={LUCKY_DRAW_TITLE}
          style={titleStyle}
          resizeMode="contain"
          accessible
          accessibilityRole="header"
          accessibilityLabel="Lucky Draw"
        />
        <View style={styles.headLinks}>
          <TouchableOpacity onPress={onOpenEntries} hitSlop={8} accessibilityRole="button" accessibilityLabel="My entries">
            <Text style={styles.linkText} numberOfLines={1} maxFontSizeMultiplier={1.25}>My Entries</Text>
          </TouchableOpacity>
          <View style={styles.linkSep} />
          <TouchableOpacity onPress={onOpenPrizes} hitSlop={8} accessibilityRole="button" accessibilityLabel="My prizes">
            <Text style={styles.linkText} numberOfLines={1} maxFontSizeMultiplier={1.25}>My Prizes</Text>
          </TouchableOpacity>
        </View>
      </View>

      {tabs.length > 1 ? (
        <UnderlineTabs
          style={styles.tabBar}
          items={tabs.map((t) => ({ key: t, label: TAB_LABEL[t], count: counts?.[t] || groups[t].length, dot: t === "live" ? LIVE : null }))}
          value={tab}
          onChange={changeTab}
          lineColor={GOLD}
          countChips
        />
      ) : null}

      <Animated.View style={[styles.body, { opacity: fade }]}>
      {list.length > 1 ? (
        <CampaignSpotlightCarousel key={tab} campaigns={list} onOpen={openCard} onPageChange={setPage} paused={modal.open || !active} style={styles.carousel} />
      ) : (
        <CampaignSpotlightCard campaign={current} onPress={openCurrent} style={styles.single} />
      )}

      {tab === "live" && current ? (
        <TouchableOpacity style={styles.strip} onPress={openCurrent} accessibilityRole="button">
          <View style={styles.stripDot} />
          <Text style={styles.stripText} numberOfLines={1}>
            {winners.length
              ? `${winners.length} of ${results?.totalWinners || winners.length} winners announced · Watch`
              : "Results pending · winners appear here live"}
          </Text>
          {participantsTotal > 0 ? (
            <View style={styles.people}>
              <Ionicons name="people-outline" size={13} color={MUTED} />
              <Text style={styles.peopleText}>{participantsTotal}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}

      {tab === "winners" ? <WinnerStrip winners={winners} active={active} onPress={openCurrentResults} /> : null}

      </Animated.View>

      <HowToParticipateVideo variant="badge" style={styles.howTo} />

      {modal.open && current ? (
        <LiveDrawModal
          key={modal.winner ? winnerKey(modal.winner) : "waiting"}
          visible
          onRevealed={() => markCelebrated(`${campaignId}:${drawId}`)} // seen to the end: never replayed
          campaignName={current.campaignName || current.name}
          winner={modal.winner}
          participants={participants}
          participantsTotal={participantsTotal}
          drawKey={`${campaignId}:${drawId}`}
          rewards={rewards}
          isCurrentUserWinner={isMeWinner}
          celebrate={celebrateWin}
          claimAvailable={Boolean(myWin?.claimAvailable)}
          onClaimPrize={() => {
            closeModal();
            onOpenPrizes();
          }}
          onViewDetails={() => {
            closeModal();
            onOpenCampaign(current, drawId);
          }}
          onClose={closeModal}
        />
      ) : null}
    </View>
  );
}

export default memo(LuckyDrawHub);

const TITLE = "#30271D";
const MUTED = "#786A58"; // level 3 captions
const BODY = "#5C4A3A"; // level 2 body text
const LIVE = "#17653D";
const GOLD = "#B8860B"; // selected tab line
const GOLD_INK = "#76520C";
const styles = StyleSheet.create({
  // 6 + the title row's own air ≈ the same 12 gap as the cards above.
  wrap: { marginTop: 6, gap: 10 },
  body: { gap: 10 },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: pgTheme.space.lg },
  headLinks: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  linkText: { fontSize: 13, fontWeight: "600", color: GOLD_INK },
  linkSep: { width: 1, height: 12, backgroundColor: "#E3D3B5" },
  tabBar: { marginHorizontal: pgTheme.space.lg },
  howTo: { marginHorizontal: pgTheme.space.lg },
  carousel: { marginTop: 0, marginBottom: 0 },
  single: { marginTop: 0, marginBottom: 0 },
  // Info line under the banner (no box)
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: pgTheme.space.lg,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  stripDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#B45309" },
  stripText: { flex: 1, fontSize: 13, fontWeight: "600", color: BODY },
  stripStrong: { fontWeight: "700", color: TITLE },
  people: { flexDirection: "row", alignItems: "center", gap: 3 },
  peopleText: { fontSize: 12, fontWeight: "700", color: MUTED, fontVariant: ["tabular-nums"] },
  rankBadge: { paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: "#F5E3B3" },
  rankText: { fontSize: 12, fontWeight: "700", color: TITLE },
});
