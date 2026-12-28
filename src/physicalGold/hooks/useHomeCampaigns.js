import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import useAppActive from "./useAppActive";
import { fetchCampaignDetail, fetchCampaigns } from "../api/physicalGoldApi";
import { campaignCustomerStage } from "../components/campaigns/campaignUi";
import { sameDataStillValid } from "../utils/stableData";

// Home "Lucky Draw" hub data, grouped the same way as the web storefront hub
// (CampaignDashboardHero): Active · Live Draw · Winners · Upcoming. Uses the
// existing campaign list + detail endpoints; nothing about the requests changes.

const PER_GROUP = 5; // cards shown per tab
const LIST_TTL_MS = 60 * 1000; // list re-used for a minute (focus refreshes inside that are free)
// After a failed load, focus changes wait this long before asking again (pull-to-refresh
// and the live timer still retry at once) — a backend outage isn't re-requested on every tab switch.
const FAIL_BACKOFF_MS = 30 * 1000;
const DETAIL_TTL_MS = 60 * 1000; // draw ids / status move during a live draw, so keep this short
// While Home is on screen with active / live campaigns, re-read them this often
// so draws added to a campaign later (several draws a day) are watched too.
const LIVE_REFRESH_MS = 45 * 1000;
// The live refresh re-reads the four tab lists at most this often (new
// campaigns appear rarely), and only the campaigns whose draws can move:
// active ones, and live ones within 3h of a draw time.
const PAGES_TTL_MS = 3 * 60 * 1000;
const HOT_BACK_MS = 3 * 60 * 60 * 1000;
const HOT_AHEAD_MS = 60 * 60 * 1000;
const pagesCache = { key: null, at: 0, pages: null };
// Same data apart from the server clock / re-signed image links → keep the
// old object (no re-render, no image reload); see utils/stableData.

export const HUB_TABS = ["active", "live", "winners", "upcoming"]; // web order

// Module-level cache shared by every Home instance; `inflight` de-duplicates
// concurrent requests (focus + mount, double pull-to-refresh, …). `key` is the
// signed-in user, so a different login never sees another account's data.
export const EMPTY_GROUPS = { active: [], live: [], winners: [], upcoming: [] };
const EMPTY = {
  groups: EMPTY_GROUPS,
  counts: { active: 0, live: 0, winners: 0, upcoming: 0 },
};
const listCache = {
  key: null,
  value: null,
  at: 0,
  inflight: null,
  inflightKey: null,
  failedKey: null,
  failedAt: 0,
};
const detailCache = new Map(); // id → { detail, at, inflight }

const idOf = (c) => c?.campaignId ?? c?.id;
const endsAtMs = (c) => Date.parse(c?.purchaseEndsAt);

// Same rules as the web hub's classifyCampaign; an ACTIVE campaign whose purchase
// window has already closed on this device counts as waiting for its draw.
export function hubTabOf(c, now = Date.now()) {
  const stage = campaignCustomerStage(c);
  const drawStatus = String(c?.currentDrawStatus || "").toUpperCase();
  if (
    drawStatus === "DRAWING" ||
    drawStatus === "DRAW_PENDING" ||
    stage === "AWAITING_RESULTS"
  )
    return "live";
  if (
    stage === "ACTIVE" ||
    String(c?.participationAvailability || "").toUpperCase() === "OPEN"
  ) {
    const end = endsAtMs(c);
    return Number.isFinite(end) && end <= now ? "live" : "active";
  }
  if (stage === "UPCOMING") return "upcoming";
  return "winners";
}

// Detail adds what the cards need: rewards, current draw id, minimum grams, winner count.
// `keep`: use any cached detail, however old (live refresh of a campaign whose draws can't move now).
function withDetail(campaign, fresh = false, keep = false) {
  const id = idOf(campaign);
  if (id == null) return Promise.resolve(campaign);
  const merge = (d) => (d ? { ...campaign, ...d, campaignId: id } : campaign);
  const hit = detailCache.get(id);
  if (!fresh && hit?.detail && (keep || Date.now() - hit.at < DETAIL_TTL_MS))
    return Promise.resolve(merge(hit.detail));
  if (hit?.inflight) return hit.inflight.then((d) => merge(d || hit.detail));
  const inflight = fetchCampaignDetail(id).catch(() => null);
  detailCache.set(id, { ...hit, inflight });
  return inflight.then((d) => {
    detailCache.set(
      id,
      d
        ? { detail: d, at: Date.now() }
        : { detail: hit?.detail, at: hit?.at || 0 },
    );
    return merge(d || hit?.detail);
  });
}

// A campaign's detail (incl. luckyDrawSchedule) from the same short-lived cache.
export const loadCampaignDetail = (campaignId) => withDetail({ campaignId });

// One request per tab with the Campaigns screen's own filters. (A single mixed
// first page fills up with finished campaigns and can miss the active ones.)
const TAB_FILTER = {
  active: "active",
  live: "awaiting_results",
  winners: "completed",
  upcoming: "upcoming",
};

// Between full refreshes, an active / live campaign is re-read only near one of
// its draw times (a customer's own draws are also watched app-wide from My Entries).
function isHot(c, tab, now) {
  if (tab !== "active" && tab !== "live") return false;
  const rows = detailCache.get(idOf(c))?.detail?.luckyDrawSchedule ?? c?.luckyDrawSchedule;
  if (!Array.isArray(rows) || !rows.length) return true; // schedule not known yet
  return rows.some((r) => {
    const at = Date.parse(r?.scheduledDrawAt);
    return Number.isFinite(at) && at > now - HOT_BACK_MS && at < now + HOT_AHEAD_MS;
  });
}

async function loadHubCampaigns(freshLive = false, key = null) {
  // Throws on a failed request, so a network/server error is never cached or shown
  // as "no campaigns": the hub keeps its last good data and retries next time.
  const reuse = freshLive && pagesCache.key === key && pagesCache.pages && Date.now() - pagesCache.at < PAGES_TTL_MS;
  const pages = reuse
    ? pagesCache.pages
    : await Promise.all(HUB_TABS.map((tab) => fetchCampaigns(0, PER_GROUP, TAB_FILTER[tab])));
  if (!reuse) Object.assign(pagesCache, { key, at: Date.now(), pages });
  const full = freshLive && !reuse; // every 3 min: all active / live details too
  const now = Date.now();
  const groups = { active: [], live: [], winners: [], upcoming: [] };
  const counts = { active: 0, live: 0, winners: 0, upcoming: 0 };
  HUB_TABS.forEach((tab, i) => {
    const content = Array.isArray(pages[i]?.content) ? pages[i].content : [];
    counts[tab] = Number(pages[i]?.totalElements) || content.length;
    for (const c of content) {
      // An "active" one whose purchase window just closed waits for its draw.
      const t = tab === "active" && hubTabOf(c, now) === "live" ? "live" : tab;
      if (t !== tab) {
        counts.active -= 1;
        counts.live += 1;
      }
      if (!groups[t].some((x) => idOf(x) === idOf(c))) groups[t].push(c);
    }
  });
  const entries = await Promise.all(
    HUB_TABS.map(async (tab) => [
      tab,
      // Live refresh: re-read active / live campaigns (their draw schedules move).
      await Promise.all(groups[tab].map((c) => {
        const hot = freshLive && (full ? tab === "active" || tab === "live" : isHot(c, tab, now));
        return withDetail(c, hot, freshLive && !hot);
      })),
    ]),
  );
  return { groups: Object.fromEntries(entries), counts };
}

function getHubCampaigns(force, key, freshLive = false) {
  if (
    !force &&
    listCache.value &&
    listCache.key === key &&
    Date.now() - listCache.at < LIST_TTL_MS
  ) {
    return Promise.resolve(listCache.value);
  }
  if (listCache.inflight && listCache.inflightKey === key)
    return listCache.inflight;
  if (!force && !freshLive && listCache.failedKey === key && Date.now() - listCache.failedAt < FAIL_BACKOFF_MS)
    return Promise.reject(new Error("campaigns recently failed"));
  const inflight = loadHubCampaigns(freshLive, key)
    .then((loaded) => {
      listCache.failedKey = null;
      // Unchanged (apart from clock fields) → reuse the old object so Home doesn't re-render.
      const value =
        listCache.value && listCache.key === key && sameDataStillValid(listCache.value, loaded)
          ? listCache.value
          : loaded;
      if (listCache.inflight === inflight) {
        listCache.key = key;
        listCache.value = value;
        listCache.at = Date.now();
      }
      return value;
    })
    .catch((error) => {
      listCache.failedKey = key;
      listCache.failedAt = Date.now();
      throw error;
    })
    .finally(() => {
      if (listCache.inflight === inflight) listCache.inflight = null;
    });
  listCache.inflight = inflight;
  listCache.inflightKey = key;
  return inflight;
}

// `userKey`: the signed-in user id. Campaign endpoints need a login (they answer
// 401 to the guest key), so nothing is requested while signed out.
export default function useHomeCampaigns(enabled, userKey) {
  const [data, setData] = useState(() =>
    enabled && listCache.key === userKey && listCache.value
      ? listCache.value
      : EMPTY,
  );
  const { groups, counts } = data;
  // First answer received for this user (success or failure): until then Home
  // keeps a placeholder of the hub's size instead of a different card.
  const [loaded, setLoaded] = useState(() => !enabled || (listCache.key === userKey && Boolean(listCache.value)));
  const requestRef = useRef(0); // only the latest request may update state
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const refresh = useCallback(
    (force = false, freshLive = false) => {
      const req = ++requestRef.current;
      if (!enabled) {
        setData(EMPTY); // signed out: no campaigns shown
        setLoaded(true);
        return Promise.resolve();
      }
      return getHubCampaigns(force, userKey, freshLive)
        .then((value) => {
          if (mountedRef.current && req === requestRef.current) {
            // Same object from cache → no state change, no re-render.
            setData((prev) => (prev === value ? prev : value));
          }
        })
        .catch(() => {
          // Failed: keep what is shown; the next focus / pull-to-refresh retries.
        })
        .finally(() => {
          if (mountedRef.current && req === requestRef.current) setLoaded(true);
        });
    },
    [enabled, userKey],
  );

  // Login / logout / account switch: load for the new user straight away.
  useEffect(() => {
    if (enabled && !(listCache.key === userKey && listCache.value)) setLoaded(false);
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  // Every time Home comes into focus (cached inside LIST_TTL_MS, so cheap).
  useFocusEffect(
    useCallback(() => {
      refresh(false);
    }, [refresh]),
  );

  // When the earliest open campaign closes or an upcoming one opens, fetch again so
  // it moves to the right tab (one timer, no per-second re-render of Home).
  useEffect(() => {
    if (!enabled) return undefined;
    const now = Date.now();
    const boundaries = [
      ...groups.active.map(endsAtMs),
      ...groups.upcoming.map((c) => Date.parse(c?.purchaseStartsAt)),
    ].filter((t) => Number.isFinite(t) && t > now);
    if (!boundaries.length) return undefined;
    const next = Math.min(...boundaries);
    const id = setTimeout(
      () => refresh(true),
      Math.min(next - now + 1000, 2147483000),
    );
    return () => clearTimeout(id);
  }, [enabled, groups, refresh]);

  // Live refresh while Home is on screen and the app is open, only when there
  // are active / live campaigns (their draws can be added or rescheduled).
  const isFocused = useIsFocused();
  const appActive = useAppActive();
  const hasLive = groups.active.length > 0 || groups.live.length > 0;
  useEffect(() => {
    if (!enabled || !isFocused || !appActive || !hasLive) return undefined;
    const id = setInterval(() => refresh(true, true), LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [enabled, isFocused, appActive, hasLive, refresh]);

  return { groups, counts, loaded, refreshCampaigns: refresh };
}
