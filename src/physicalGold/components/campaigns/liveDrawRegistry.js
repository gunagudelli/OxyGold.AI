import { useEffect, useState } from "react";

// Small shared state for the automatic Live Draw, so the app-wide watcher,
// the Home hub and the campaign page never poll the same draw twice or open
// two Live Draw screens on top of each other. No API calls here.

// ── Current screen (set by the navigator) ────────────────────────────────────
let routeName = null;
const routeSubs = new Set();
export function setCurrentRoute(name) {
  if (name === routeName) return;
  routeName = name ?? null;
  routeSubs.forEach((fn) => fn(routeName));
}
export function useCurrentRoute() {
  const [name, setName] = useState(routeName);
  useEffect(() => {
    setName(routeName);
    routeSubs.add(setName);
    return () => routeSubs.delete(setName);
  }, []);
  return name;
}

// ── Draws a screen is already watching ───────────────────────────────────────
// Keys are `${campaignId}:${drawId}`, or `campaign:${campaignId}` for a whole
// campaign (its campaign page is open and watches every draw itself).
const watched = new Map();
export function claimDrawWatch(key) {
  if (key == null) return () => {};
  const k = String(key);
  watched.set(k, (watched.get(k) || 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const n = (watched.get(k) || 1) - 1;
    if (n > 0) watched.set(k, n);
    else watched.delete(k);
  };
}
export function isDrawWatched(campaignId, drawId) {
  return watched.has(`campaign:${campaignId}`) || watched.has(`${campaignId}:${drawId}`);
}

// ── A Live Draw screen is showing somewhere ──────────────────────────────────
let showing = 0;
const busySubs = new Set();
const emitBusy = () => busySubs.forEach((fn) => fn(showing > 0));
export function liveDrawShown() {
  showing += 1;
  emitBusy();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    showing = Math.max(0, showing - 1);
    emitBusy();
  };
}
export function useLiveDrawBusy() {
  const [busy, setBusy] = useState(showing > 0);
  useEffect(() => {
    setBusy(showing > 0);
    busySubs.add(setBusy);
    return () => busySubs.delete(setBusy);
  }, []);
  return busy;
}
