import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import {
  fetchCampaignDetail,
  fetchLuckyDrawResults,
  fetchMyEntries,
  fetchMyPrizes,
  fetchPublicParticipants,
} from "../../api/physicalGoldApi";
import { selectUserId } from "../../../store/authSlice";
import useAppActive from "../../hooks/useAppActive";
import LiveDrawModal from "./LiveDrawModal";
import { claimCelebration, claimLiveReveal, markCelebrated, rememberDrawEntry } from "./campaignEntry";
import {
  WATCH_BACK_MS,
  WATCH_LEAD_MS,
  isDrawFinal,
  nextWatchDelay,
  watchDelay,
  publishedWinners,
  recentlyPublished,
  sameId,
  statusBadge,
  watchSignature,
} from "./campaignUi";
import { isDrawWatched, useCurrentRoute, useLiveDrawBusy } from "./liveDrawRegistry";

// App-wide automatic Live Draw for draws the signed-in customer entered.
// Whatever screen is open (Profile, Wishlist, Orders, Cart, a product...), when
// the official winner of one of their draws is published, its Live Draw
// (countdown → wheel → official winner → celebration) opens by itself.
// - Which draws: the customer's own entries (my-entries), timed by the
//   campaign's official draw schedule. Nothing is decided on the phone.
// - Never during checkout or payment: it waits and opens once they leave.
// - A draw that Home or its campaign page is already watching is skipped
//   here (no double polling); each winner plays once per user and draw.
// Existing endpoints only: my-entries, campaign detail, results, public
// participants, my prizes.

const LEAD_MS = WATCH_LEAD_MS; // start watching 30s before the scheduled time
const BACK_MS = WATCH_BACK_MS; // ...and keep watching up to 24h after it (late results)
const MAX_DRAWS = 6;
const ENTRIES_MIN_GAP_MS = 15 * 1000; // my-entries at most every 15s (screen changes)
const TICK_MS = 60 * 1000; // re-check entries/schedule once a minute when a draw is near...
const TICK_FAR_MS = 5 * 60 * 1000; // ...every 5 minutes when the next one is far off
const NEAR_MS = 15 * 60 * 1000;
const DETAIL_TTL_MS = 2 * 60 * 1000;
// Screens where nothing may pop up (it waits until they are left).
const HOLD_ROUTES = new Set([
  "Splash",
  "PgCheckout",
  "PgPaymentMethod",
  "PgPaymentHandler",
  "PgPaymentStatus",
  "PgAddress",
  "PgInvoiceViewer",
]);

// Leaving these means a purchase may have just created an entry.
const PAYMENT_ROUTES = new Set(["PgCheckout", "PgPaymentHandler", "PgPaymentStatus"]);

const winnerKey = (w) => `${w.rank}:${w.publicWinnerId}`;
const ENDED = new Set(["CANCELLED", "BLOCKED"]);
// Entry still waiting for its result (same rule as My Entries' "Awaiting").
const awaiting = (e) =>
  e?.winningRank == null && ["awaiting", "live", "upcoming"].includes(statusBadge(e?.participationResult || e?.drawStatus).tone);

function AppLiveDrawWatcher({ navigationRef }) {
  const userId = useSelector(selectUserId);
  const appActive = useAppActive();
  const route = useCurrentRoute();
  const busy = useLiveDrawBusy();
  const enabled = Boolean(userId) && appActive && route != null && route !== "Splash";

  const [entries, setEntries] = useState([]); // the customer's draws still to be decided (or just decided)
  const [details, setDetails] = useState({}); // campaignId → { at, detail }
  const [clock, setClock] = useState(() => Date.now());
  const [queue, setQueue] = useState([]);
  const [showing, setShowing] = useState(null);

  const seenRef = useRef(new Set()); // `${drawKey}:${rank}:${id}` already known
  const hydratedRef = useRef(new Set()); // draws whose existing winners were recorded as history
  const finishedRef = useRef(new Set()); // draws whose results are final
  const stickyRef = useRef(new Map()); // drawKey → entry, kept while its result comes in
  const entriesAtRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  // Another account (or signed out): forget everything.
  const userRef = useRef(userId);
  useEffect(() => {
    if (userRef.current === userId) return;
    userRef.current = userId;
    seenRef.current = new Set();
    hydratedRef.current = new Set();
    finishedRef.current = new Set();
    stickyRef.current = new Map();
    entriesAtRef.current = 0;
    setEntries([]);
    setDetails({});
    setQueue([]);
    setShowing(null);
  }, [userId]);

  // The customer's entries: on sign-in, on return to the app, after leaving
  // payment (a new purchase lands here), and on the timer below.
  const loadEntries = useCallback(async (force = false) => {
    if (!force && Date.now() - entriesAtRef.current < ENTRIES_MIN_GAP_MS) return;
    entriesAtRef.current = Date.now();
    const forUser = userRef.current;
    const res = await fetchMyEntries(0, 50).catch(() => null);
    if (!mountedRef.current || forUser !== userRef.current || !res) return;
    const rows = (Array.isArray(res?.content) ? res.content : []).filter(
      (e) => e?.campaignId != null && e?.drawId != null && String(e.entryCode ?? "").trim(),
    );
    const now = Date.now();
    rows.forEach((e) => {
      rememberDrawEntry(`${e.campaignId}:${e.drawId}`); // has an entry code: entered
      const at = Date.parse(e.drawDate || "");
      // A draw decided in the last few hours stays watched until its last winner is in.
      if (awaiting(e) || (Number.isFinite(at) && at > now - BACK_MS && at < now + 36 * 3600 * 1000)) {
        const key = `${e.campaignId}:${e.drawId}`;
        if (!finishedRef.current.has(key)) stickyRef.current.set(key, e);
      }
    });
    setEntries([...stickyRef.current.values()]);
  }, []);
  useEffect(() => {
    if (enabled) loadEntries();
  }, [enabled, loadEntries]);
  const prevRouteRef = useRef(route);
  useEffect(() => {
    const prev = prevRouteRef.current;
    prevRouteRef.current = route;
    if (enabled && prev !== route && PAYMENT_ROUTES.has(prev)) loadEntries(true);
  }, [enabled, route, loadEntries]);

  // Official schedule (draw time) and prizes of those campaigns, cached briefly.
  const campaignIds = useMemo(() => [...new Set(entries.map((e) => String(e.campaignId)))].slice(0, MAX_DRAWS), [entries]);
  const campaignKey = campaignIds.join(",");
  useEffect(() => {
    if (!enabled || !campaignKey) return undefined;
    let alive = true;
    const now = Date.now();
    campaignKey.split(",").forEach((cid) => {
      const have = details[cid];
      // Fresh enough, unless one of the customer's draws is missing from its
      // schedule (a draw added after it was read: read it again now).
      const rows = Array.isArray(have?.detail?.luckyDrawSchedule) ? have.detail.luckyDrawSchedule : [];
      const missing = entries.some((e) => String(e.campaignId) === cid && !rows.some((r) => sameId(r?.drawId, e.drawId)));
      if (have && now - have.at < (missing ? 15 * 1000 : DETAIL_TTL_MS)) return;
      fetchCampaignDetail(cid)
        .then((detail) => {
          if (alive && detail) setDetails((d) => ({ ...d, [cid]: { at: Date.now(), detail } }));
        })
        .catch(() => {});
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, campaignKey, clock, entries]);

  // Draws due now: scheduled within [now - 3h, now + 30s], not cancelled, not final.
  const scheduleOf = useCallback(
    (e) => {
      const rows = details[String(e.campaignId)]?.detail?.luckyDrawSchedule;
      const row = Array.isArray(rows) ? rows.find((r) => sameId(r?.drawId, e.drawId)) : null;
      const at = Date.parse(row?.scheduledDrawAt || "");
      // Entry's drawDate only when it carries a time (a plain date is not a draw time).
      const own = /\d{1,2}:\d{2}/.test(String(e.drawDate || "")) ? Date.parse(e.drawDate) : NaN;
      return { at: Number.isFinite(at) ? at : own, status: String(row?.drawStatus || "").toUpperCase() };
    },
    [details],
  );
  const due = useMemo(() => {
    const out = [];
    entries.forEach((e) => {
      const key = `${e.campaignId}:${e.drawId}`;
      if (finishedRef.current.has(key)) return;
      const { at, status } = scheduleOf(e);
      if (ENDED.has(status) || !Number.isFinite(at)) return;
      if (at > clock + LEAD_MS || at < clock - BACK_MS) return;
      out.push({ key, at });
    });
    // Newest first: an overdue draw never crowds out one happening now.
    return out.sort((a, b) => b.at - a.at).slice(0, MAX_DRAWS).map((d) => d.key);
  }, [entries, scheduleOf, clock]);

  // Wake up exactly when the next draw comes due; meanwhile re-check entries and
  // schedule (rescheduled draws, new entries) every minute when a draw is near,
  // every 5 minutes when it is far off.
  const pending = entries.some((e) => !finishedRef.current.has(`${e.campaignId}:${e.drawId}`));
  useEffect(() => {
    if (!enabled || !pending) return undefined;
    const next = entries
      .map((e) => scheduleOf(e).at - LEAD_MS)
      .filter((t) => Number.isFinite(t) && t > Date.now());
    const soonest = next.length ? Math.min(...next) - Date.now() : Infinity;
    // Every minute when a draw is near, running, or its time is not known yet.
    const unknown = entries.some((e) => !finishedRef.current.has(`${e.campaignId}:${e.drawId}`) && !Number.isFinite(scheduleOf(e).at));
    const tick = soonest < NEAR_MS || due.length || unknown ? TICK_MS : TICK_FAR_MS;
    const wait = Math.min(tick, Math.max(500, soonest + 500));
    const id = setTimeout(() => {
      setClock(Date.now());
      loadEntries();
    }, wait);
    return () => clearTimeout(id);
  }, [enabled, pending, entries, scheduleOf, clock, due.length, loadEntries]);

  // New winner(s) of a draw the customer entered → that draw's participants
  // (wheel names) and the customer's prizes ("You won"), then queued.
  const onFresh = useCallback(async (drawKey, fresh, catchUp) => {
    const forUser = userRef.current;
    if (catchUp && !(await claimCelebration(drawKey))) return; // already shown on this phone
    const [cid, did] = drawKey.split(":");
    const [pub, prizes] = await Promise.all([
      fetchPublicParticipants(cid, did, 0, 20).catch(() => null),
      fetchMyPrizes(0, 20).catch(() => null),
    ]);
    if (!mountedRef.current || forUser !== userRef.current) return;
    const rows = Array.isArray(pub?.content) ? pub.content : [];
    const list = Array.isArray(prizes?.content) ? prizes.content : [];
    const myWin = list.find((p) => sameId(p.campaignId, cid) && sameId(p.drawId, did)) || null;
    const total = Number(pub?.totalElements ?? rows.length) || 0;
    setQueue((q) => [...q, ...fresh.map((winner) => ({ drawKey, campaignId: cid, drawId: did, winner, participants: rows, total, myWin }))]);
  }, []);

  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const scheduleRef = useRef(scheduleOf);
  scheduleRef.current = scheduleOf;
  // Results check of each due draw, skipping draws another screen is watching.
  const dueKey = due.join(",");
  useEffect(() => {
    if (!enabled || !dueKey) return undefined;
    let alive = true;
    const timers = new Map(); // one pending timer per draw
    dueKey.split(",").forEach((drawKey) => {
      const [cid, did] = drawKey.split(":");
      let lastSig = null;
      let unchanged = 0;
      const poll = async () => {
        if (isDrawWatched(cid, did)) {
          // Home / its campaign page has it; look again later.
          timers.set(drawKey, setTimeout(poll, nextWatchDelay(0)));
          return;
        }
        const res = await fetchLuckyDrawResults(cid, did).catch(() => null);
        if (!alive) return;
        if (res && sameId(res.campaignId, cid) && sameId(res.luckyDrawId, did)) {
          const list = publishedWinners(res, cid, did);
          if (!hydratedRef.current.has(drawKey)) {
            // First look: existing winners are history, except ones published a few minutes ago.
            hydratedRef.current.add(drawKey);
            list.forEach((w) => seenRef.current.add(`${drawKey}:${winnerKey(w)}`));
            const recent = recentlyPublished(list);
            if (recent.length) onFresh(drawKey, recent, true);
          } else {
            const fresh = list
              .filter((w) => !seenRef.current.has(`${drawKey}:${winnerKey(w)}`))
              .sort((a, b) => Number(a.rank) - Number(b.rank));
            fresh.forEach((w) => seenRef.current.add(`${drawKey}:${winnerKey(w)}`));
            if (fresh.length) onFresh(drawKey, fresh, false);
          }
        }
        if (isDrawFinal(res)) {
          finishedRef.current.add(drawKey);
          stickyRef.current.delete(drawKey);
          return;
        }
        const sigNow = watchSignature(res);
        unchanged = sigNow === lastSig ? unchanged + 1 : 0;
        lastSig = sigNow;
        const entry = entriesRef.current.find((e) => `${e.campaignId}:${e.drawId}` === drawKey);
        timers.set(drawKey, setTimeout(poll, watchDelay(unchanged, entry ? scheduleRef.current(entry).at : NaN)));
      };
      poll();
    });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [enabled, dueKey, onFresh]);

  // Open the next winner when nothing important is on screen: no checkout or
  // payment, no other Live Draw already playing (e.g. Home's own).
  const hold = !appActive || HOLD_ROUTES.has(route);
  useEffect(() => {
    if (showing || !queue.length || hold || busy) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    if (!claimLiveReveal(next.drawKey, next.winner)) return; // already played elsewhere
    setShowing(next);
  }, [queue, showing, hold, busy]);

  const close = useCallback(() => setShowing(null), []);
  // Recorded as seen only once the winner is on screen (an interrupted reveal can play again).
  const revealed = useCallback(() => {
    if (showing) markCelebrated(showing.drawKey);
  }, [showing]);
  // Going to the background keeps it mounted: the Live Draw pauses and restarts on return.
  if (!showing || HOLD_ROUTES.has(route)) return null;
  const detail = details[showing.campaignId]?.detail;
  const rewards = Array.isArray(detail?.rankRewards) ? detail.rankRewards : [];
  const isMe = Boolean(showing.myWin) && Number(showing.myWin.winningRank) === Number(showing.winner.rank);
  const go = (name, params) => {
    setShowing(null);
    setQueue([]);
    navigationRef?.current?.navigate?.(name, params);
  };
  return (
    <LiveDrawModal
      key={`${showing.drawKey}:${winnerKey(showing.winner)}`}
      visible
      campaignName={detail?.campaignName || detail?.name || showing.myWin?.campaignName}
      winner={showing.winner}
      participants={showing.participants}
      participantsTotal={showing.total}
      drawKey={showing.drawKey}
      rewards={rewards}
      isCurrentUserWinner={isMe}
      claimAvailable={Boolean(showing.myWin?.claimAvailable)}
      onClaimPrize={() => go("PgRewards", { tab: "prizes" })}
      onViewDetails={() => go("PgCampaigns", { campaignId: showing.campaignId, drawId: showing.drawId, openAt: Date.now() })}
      onRevealed={revealed}
      onClose={close}
    />
  );
}

export default memo(AppLiveDrawWatcher);
