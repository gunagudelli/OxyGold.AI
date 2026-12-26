// Campaign checkout + post-payment entry helpers (ported from the website:
// campaignCheckoutContext.analyzeCampaignCart, campaignCartProgress, campaignEntryNotice).
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import store from "../../../store";
import { selectUserId } from "../../../store/authSlice";
import { participatedInDraw } from "./campaignUi";

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

export const cartVariantId = (item) => item?.productVariantId ?? item?.variantId ?? item?.variant?.id;
const cartWeight = (item) => num(item?.weight ?? item?.variant?.weight);
const cartQty = (item) => (num(item?.quantity) > 0 ? num(item.quantity) : 1);
const cartMetal = (item) => item?.metal ?? item?.metalCode ?? item?.product?.metal ?? item?.categoryName ?? "";

// Which cart items count for the campaign, and whether a campaign checkout is allowed.
// `eligible` is the campaign's eligible-products list ({ variantId | productVariantId, metalCode | metalType }).
export function analyzeCampaignCart(cartItems, eligible) {
  const metalByVariant = new Map();
  (eligible || []).forEach((ep) => {
    const vid = ep?.variantId ?? ep?.productVariantId;
    if (vid != null) metalByVariant.set(String(vid), ep.metalCode ?? ep.metalType ?? "");
  });
  const eligibleItems = [];
  const ineligibleItems = [];
  const metals = new Set();
  (cartItems || []).forEach((item) => {
    const vid = cartVariantId(item);
    if (vid != null && metalByVariant.has(String(vid))) {
      eligibleItems.push(item);
      const metal = String(metalByVariant.get(String(vid)) || cartMetal(item) || "").trim().toUpperCase();
      if (metal) metals.add(metal);
    } else {
      ineligibleItems.push(item);
    }
  });
  const eligibleMetals = Array.from(metals);
  let blockingReason = null;
  if (eligibleItems.length === 0) {
    blockingReason = "Your cart does not contain any eligible products for this campaign.";
  } else if (eligibleMetals.length > 1) {
    blockingReason = `Campaign orders cannot mix different metals (${eligibleMetals.join(" + ")}). Remove one metal type or continue as a standard order.`;
  }
  const cartGrams = eligibleItems.reduce((sum, item) => {
    const w = cartWeight(item);
    return sum + (Number.isFinite(w) ? w : 0) * cartQty(item);
  }, 0);
  return { eligibleItems, ineligibleItems, eligibleMetals, cartGrams, blockingReason, canCheckout: blockingReason === null };
}

// Verified grams in this draw (cumulative mode only) + eligible grams in the cart.
export function campaignCartProgress(participation, cartGrams) {
  if (!participation) return null;
  const cumulative = participation.eligibilityMode === "CUMULATIVE";
  const verified = cumulative ? num(participation.verifiedQualifyingWeight) : 0;
  const minimum = num(participation.minimumWeightGrams);
  if (!Number.isFinite(verified) || verified < 0 || !Number.isFinite(minimum) || minimum <= 0) return null;
  const total = Number((verified + cartGrams).toFixed(6));
  const remaining = Math.max(0, Number((minimum - total).toFixed(6)));
  return { cumulative, verified, minimum, total, remaining };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Payment confirmation and campaign attribution finish in separate backend
// transactions, so re-read the order a few times until the entry status settles.
// Read-only: a failed read never triggers another checkout or payment.
export async function confirmedCampaign(orderId, readOrder, cancelled = () => false) {
  let latest = null;
  for (const delay of [0, 400, 800, 1600, 3200]) {
    if (delay) await wait(delay);
    if (cancelled()) return null;
    try {
      const response = await readOrder(orderId);
      const order = response?.data ?? response;
      if (cancelled()) return null;
      if (String(order?.orderId ?? order?.id) !== String(orderId)) return null;
      const entry = order?.campaignEligibility;
      if (!entry || typeof entry.status !== "string") return null;
      latest = entry;
      if (entry.status !== "PENDING_PAYMENT") return entry;
    } catch {
      // keep trying with the remaining delays
    }
  }
  return latest;
}

const shown = new Set();

// True only the first time a confirmed (ELIGIBLE) entry is seen for this order,
// so the "entry confirmed" popup is shown once per qualifying order.
export async function claimEntryNotice(orderId, entry) {
  if (entry?.status !== "ELIGIBLE" || !entry.campaignId || !entry.drawId) return false;
  const key = `oxygold:entry:${entry.campaignId}:${entry.drawId}:${orderId}`;
  if (shown.has(key)) return false;
  shown.add(key);
  try {
    if (await AsyncStorage.getItem(key)) return false;
    await AsyncStorage.setItem(key, "1");
  } catch {
    // storage unavailable: the in-memory guard still applies for this session
  }
  return true;
}

// Draw reveals are tracked per signed-in user + campaign + draw (drawKey is
// "campaignId:drawId"), so each new draw gets its own reveal, and another
// account on the same phone is never blocked by this one.
const currentUser = () => {
  try {
    return String(selectUserId(store.getState()) ?? "guest");
  } catch {
    return "guest";
  }
};

// Results celebration (fireworks + winner popup): once per user and draw on this phone.
const celebrated = new Set();
const celebrationKey = (drawKey) => `oxygold:celebrated:${currentUser()}:${drawKey}`;

// True only the first time it is asked for this draw; marks it as shown.
export async function claimCelebration(drawKey) {
  if (!drawKey) return false;
  const key = celebrationKey(drawKey);
  if (celebrated.has(key)) return false;
  celebrated.add(key);
  try {
    if (await AsyncStorage.getItem(key)) return false;
    await AsyncStorage.setItem(key, "1");
  } catch {
    // storage unavailable: the in-memory guard still applies for this session
  }
  return true;
}

// Live reveal (countdown → wheel → winner) of one published winner of one draw:
// plays once per app session for this user, whichever screen gets it first
// (Home or the campaign page). Other draws are never affected.
const liveShown = new Set();
export function claimLiveReveal(drawKey, winner) {
  if (!drawKey || !winner) return false;
  const key = `${currentUser()}:${drawKey}:${winner.rank}:${winner.publicWinnerId}`;
  if (liveShown.has(key)) return false;
  liveShown.add(key);
  return true;
}

// The customer already saw this draw's reveal live (wheel + popup).
export function markCelebrated(drawKey) {
  if (!drawKey) return;
  const key = celebrationKey(drawKey);
  celebrated.add(key);
  AsyncStorage.setItem(key, "1").catch(() => {});
}

// Draws this user entered, remembered from the moment the server first shows
// the entry (entry code / qualified status). Once a draw is decided the server
// reports a non-winning entry as "processing" with no entry code, so checking
// only after the winner is published would treat a real participant as a
// non-participant and skip their automatic live draw. Per user, on this phone.
const entered = new Set();
const enteredSubs = new Set();
const enteredKey = (drawKey) => `oxygold:entered:${currentUser()}:${drawKey}`;

export function rememberDrawEntry(drawKey) {
  if (!drawKey) return;
  const key = enteredKey(drawKey);
  if (entered.has(key)) return;
  entered.add(key);
  AsyncStorage.setItem(key, "1").catch(() => {});
  enteredSubs.forEach((fn) => fn());
}

export async function wasDrawEntered(drawKey) {
  if (!drawKey) return false;
  const key = enteredKey(drawKey);
  if (entered.has(key)) return true;
  try {
    if (await AsyncStorage.getItem(key)) {
      entered.add(key);
      return true;
    }
  } catch {
    // storage unavailable: memory only
  }
  return false;
}

// A my-participation answer for this draw: remembered when it shows an entry;
// true when this draw was entered (now or earlier).
export async function joinedDraw(part, campaignId, drawId) {
  const drawKey = `${campaignId}:${drawId}`;
  if (participatedInDraw(part, campaignId, drawId)) {
    rememberDrawEntry(drawKey);
    return true;
  }
  return wasDrawEntered(drawKey);
}

// Screen helper: `confirmedNow` is what the server says right now; stays true
// for a draw the user entered even after the server stops showing the entry.
export function useDrawEntered(drawKey, confirmedNow) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (confirmedNow && drawKey) rememberDrawEntry(drawKey);
  }, [drawKey, confirmedNow]);
  useEffect(() => {
    if (!drawKey) return undefined;
    let alive = true;
    const bump = () => {
      if (alive) setTick((t) => t + 1);
    };
    enteredSubs.add(bump);
    wasDrawEntered(drawKey).then((v) => v && bump());
    return () => {
      alive = false;
      enteredSubs.delete(bump);
    };
  }, [drawKey]);
  return Boolean(confirmedNow) || (drawKey ? entered.has(enteredKey(drawKey)) : false);
}
