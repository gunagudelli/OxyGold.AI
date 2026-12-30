import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchLuckyDrawResults,
  fetchMyParticipation,
  fetchMyPrizes,
  fetchPublicParticipants,
} from "../../api/physicalGoldApi";
import LiveDrawModal from "./LiveDrawModal";
import { claimCelebration, claimLiveReveal, joinedDraw, markCelebrated } from "./campaignEntry";
import { WATCH_BACK_MS as BACK_MS, WATCH_LEAD_MS as LEAD_MS, isDrawFinal, publishedWinners, recentlyPublished, sameId, watchDelay, watchSignature } from "./campaignUi";

// Campaign page: the other draws of this campaign (not the selected chip).
// A campaign can run several draws a day; when the official result of a due
// draw the customer took part in is published, its Live Draw (countdown →
// wheel → winner) opens here by itself, with that draw's own participants and
// winner. The selected draw keeps its own live stage (DrawStagePanel).
// Existing endpoints only (results, my-participation, public participants,
// my prizes); nothing is decided on the phone. Each winner plays once.

const MAX_DRAWS = 6;
const winnerKey = (w) => `${w.rank}:${w.publicWinnerId}`;

function OtherDrawLiveWatcher({
  campaignId,
  campaignName,
  schedule = [],
  selectedDrawId,
  active, // screen in front and app active
  autoOpen, // nothing else open (e.g. sign-in sheet)
  rewardsForDraw, // (drawId) => rewards valid for that draw (or [])
  onClaimPrize,
  onViewDraw, // (drawId) => show that draw on the page
}) {
  // Re-evaluate which draws are due when the next one comes due.
  const [clock, setClock] = useState(() => Date.now());
  const due = useMemo(() => {
    const rows = [];
    (Array.isArray(schedule) ? schedule : []).forEach((r) => {
      const at = Date.parse(r?.scheduledDrawAt);
      const st = String(r?.drawStatus || "").toUpperCase();
      if (r?.drawId == null || sameId(r.drawId, selectedDrawId)) return;
      if (!Number.isFinite(at) || at > clock + LEAD_MS || at < clock - BACK_MS) return;
      if (st === "CANCELLED" || st === "BLOCKED") return;
      rows.push({ id: String(r.drawId), at });
    });
    // Newest first: an overdue draw never crowds out one happening now.
    return rows.sort((a, b) => b.at - a.at).slice(0, MAX_DRAWS).map((r) => r.id);
  }, [schedule, selectedDrawId, clock]);
  useEffect(() => {
    const next = (Array.isArray(schedule) ? schedule : [])
      .map((r) => Date.parse(r?.scheduledDrawAt) - LEAD_MS)
      .filter((t) => Number.isFinite(t) && t > clock);
    if (!next.length) return undefined;
    const id = setTimeout(() => setClock(Date.now()), Math.min(Math.min(...next) - clock + 500, 2147483000));
    return () => clearTimeout(id);
  }, [schedule, clock]);

  const seenRef = useRef(new Set()); // `${draw}:${rank}:${id}` already known
  const hydratedRef = useRef(new Set()); // draws whose existing winners were recorded as history
  const joinedRef = useRef(new Map()); // drawId → participated (true only once confirmed)
  const [queue, setQueue] = useState([]); // { drawId, winner, participants, total, myWin }

  // Late answers for a campaign that is no longer open are dropped.
  const campaignRef = useRef(campaignId);
  campaignRef.current = campaignId;
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  // New campaign: start clean.
  useEffect(() => {
    seenRef.current = new Set();
    hydratedRef.current = new Set();
    joinedRef.current = new Map();
    setQueue([]);
  }, [campaignId]);

  const onFresh = useCallback(async (drawId, fresh, catchUp = false) => {
    let joined = joinedRef.current.get(drawId) === true;
    if (!joined) {
      const part = await fetchMyParticipation(campaignId, drawId).catch(() => null);
      joined = await joinedDraw(part, campaignId, drawId); // also an entry seen before the draw
      if (joined) joinedRef.current.set(drawId, true);
    }
    if (!joined || !mountedRef.current || !sameId(campaignRef.current, campaignId)) return; // not a participant (or page moved on)
    const drawKey = `${campaignId}:${drawId}`;
    // Catch-up (published a few minutes before this page looked): only if this draw was never shown.
    if (catchUp && !(await claimCelebration(drawKey))) return;
    const toPlay = fresh.filter((w) => claimLiveReveal(drawKey, w)); // never twice (Home / selected draw)
    if (!toPlay.length) return;
    // That draw's own participants (wheel names) and the customer's prizes ("You won").
    const [pub, prizes] = await Promise.all([
      fetchPublicParticipants(campaignId, drawId, 0, 20).catch(() => null),
      fetchMyPrizes(0, 20).catch(() => null),
    ]);
    if (!mountedRef.current || !sameId(campaignRef.current, campaignId)) return;
    const rows = Array.isArray(pub?.content) ? pub.content : [];
    const list = Array.isArray(prizes?.content) ? prizes.content : [];
    const myWin = list.find((p) => sameId(p.campaignId, campaignId) && sameId(p.drawId, drawId)) || null;
    setQueue((q) => [
      ...q,
      ...toPlay.map((winner) => ({ drawId, winner, participants: rows, total: Number(pub?.totalElements ?? rows.length) || 0, myWin })),
    ]);
  }, [campaignId]);

  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;
  // Results check for each due draw while the screen is in front.
  const dueKey = due.join(",");
  useEffect(() => {
    if (!dueKey || !active || campaignId == null) return undefined;
    let alive = true;
    const timers = new Map(); // one pending timer per draw
    dueKey.split(",").forEach((drawId) => {
      let lastSig = null;
      let unchanged = 0;
      const poll = async () => {
        const res = await fetchLuckyDrawResults(campaignId, drawId).catch(() => null);
        if (!alive) return;
        if (res && sameId(res.campaignId, campaignId) && sameId(res.luckyDrawId, drawId)) {
          const list = publishedWinners(res, campaignId, drawId);
          if (!hydratedRef.current.has(drawId)) {
            hydratedRef.current.add(drawId); // first look: existing winners are history...
            list.forEach((w) => seenRef.current.add(`${drawId}:${winnerKey(w)}`));
            // ...except ones published in the last few minutes (customer wasn't watching then).
            const recent = recentlyPublished(list);
            if (recent.length) onFresh(drawId, recent, true);
          } else {
            const fresh = list
              .filter((w) => !seenRef.current.has(`${drawId}:${winnerKey(w)}`))
              .sort((a, b) => Number(a.rank) - Number(b.rank));
            fresh.forEach((w) => seenRef.current.add(`${drawId}:${winnerKey(w)}`));
            if (fresh.length) onFresh(drawId, fresh);
          }
        }
        if (isDrawFinal(res)) return;
        const sigNow = watchSignature(res);
        unchanged = sigNow === lastSig ? unchanged + 1 : 0;
        lastSig = sigNow;
        const row = (Array.isArray(scheduleRef.current) ? scheduleRef.current : []).find((r) => sameId(r?.drawId, drawId));
        timers.set(drawId, setTimeout(poll, watchDelay(unchanged, Date.parse(row?.scheduledDrawAt || ""))));
      };
      poll();
    });
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [dueKey, active, campaignId, onFresh]);

  const live = queue[0];
  if (!live || !autoOpen || !active) return null;
  const isMe = Boolean(live.myWin) && Number(live.myWin.winningRank) === Number(live.winner.rank);
  const close = () => setQueue((q) => q.slice(1));
  return (
    <LiveDrawModal
      key={`${live.drawId}:${winnerKey(live.winner)}`}
      visible
      onRevealed={() => markCelebrated(`${campaignId}:${live.drawId}`)}
      campaignName={campaignName}
      winner={live.winner}
      participants={live.participants}
      participantsTotal={live.total}
      drawKey={`${campaignId}:${live.drawId}`}
      rewards={rewardsForDraw ? rewardsForDraw(live.drawId) : []}
      isCurrentUserWinner={isMe}
      claimAvailable={Boolean(live.myWin?.claimAvailable)}
      onClaimPrize={() => {
        setQueue([]);
        onClaimPrize?.();
      }}
      onViewDetails={() => {
        const { drawId } = live;
        setQueue([]);
        onViewDraw?.(drawId);
      }}
      onClose={close}
    />
  );
}

export default memo(OtherDrawLiveWatcher);
