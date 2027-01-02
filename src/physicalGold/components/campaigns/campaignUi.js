// Shared, display-only helpers for the Campaigns & Lucky Draw screen.
// Nothing here talks to the API or changes data — formatting and styling only.
import { colors as themeColors, radius as themeRadius, shadow as themeShadow, font as themeFont, weight as themeWeight } from "../../theme";
import { resolveImageUrl } from "../../utils/resolveImageUrl";

// Lucky-draw palette: the app's brown only for the header/tab bar and solid
// buttons; content surfaces stay light (cream + brown text, gold accents).
export const BRAND = {
  deep: themeColors.chromeSoft, // same brown as the app header
  light: [themeColors.ivory, themeColors.champagne], // warm ivory panels (ticket, countdown, draw stats)
  lightBorder: themeColors.ivoryBorder,
  onDarkMuted: themeColors.onChromeMuted,
};

// Each stage/status has its own colour so they are easy to tell apart:
// live = green, upcoming = blue, awaiting = amber, won = gold, ended = grey, danger = red.
export const UI = {
  page: themeColors.cardBg, // white page (design standards); cards carry a hairline outline
  card: themeColors.cardInfoBg,
  cream: themeColors.ivory,
  creamLine: themeColors.ivoryBorder,
  line: "#ECE3D3", // warm hairline (cream family, not grey)
  soft: "#F7F0E4", // warm cream panels / photo tiles (was neutral grey-white)
  ink: themeColors.text, // level 1: titles, names, prices, key values
  body: themeColors.textSecondary, // level 2: body text, descriptions, labels
  muted: themeColors.textMuted, // level 3: captions, dates, entry numbers
  gold: themeColors.goldInk,
  goldBright: themeColors.brandGold,
  goldSoft: themeColors.champagne,
  brown: themeColors.primary,
  buy: themeColors.buyNow, // same as the product page Buy Now button (Buy & Enter)
  green: themeColors.actionGreen, // Lucky Draw join / enter actions (owner's choice), same as Join now
  maroon: themeColors.checkoutCta, // entry codes (the app's one maroon)
  live: "#17653D",
  liveSoft: "#E8F6EC",
  upcoming: themeColors.primaryLight, // warm brown (no blue in the palette)
  upcomingSoft: themeColors.primaryTint,
  awaiting: themeColors.warning,
  awaitingSoft: themeColors.warningTint,
  won: themeColors.goldInk,
  wonSoft: themeColors.champagne,
  ended: themeColors.textMuted,
  endedSoft: "#F3ECE1",
  danger: themeColors.danger,
};

// Text styles on the app's type scale (system font, same weights as the rest of the app).
export const TEXT = {
  eyebrow: { fontSize: 11, fontWeight: "600", letterSpacing: 0.8, color: themeColors.goldInk, textTransform: "uppercase" },
  title: { fontSize: 16, fontWeight: "600", color: themeColors.text },
  heroTitle: { fontSize: 18, fontWeight: "700", lineHeight: 24, color: themeColors.text },
  number: { fontSize: themeFont.section, fontWeight: themeWeight.bold, color: themeColors.textTitle },
};

// One card surface for every section: flat white with a hairline outline (no shadow).
export const CARD = {
  borderRadius: themeRadius.card,
  backgroundColor: themeColors.cardBg,
  borderWidth: 0.5,
  borderColor: themeColors.dividerLine,
};

export function formatShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export function formatLongDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function toneColors(tone) {
  if (tone === "live") return { fg: UI.live, bg: UI.liveSoft };
  if (tone === "upcoming") return { fg: UI.upcoming, bg: UI.upcomingSoft };
  if (tone === "awaiting") return { fg: UI.awaiting, bg: UI.awaitingSoft };
  if (tone === "won") return { fg: UI.won, bg: UI.wonSoft };
  if (tone === "danger") return { fg: UI.danger, bg: themeColors.dangerTint };
  return { fg: UI.ended, bg: UI.endedSoft };
}

// ── Customer stages (same contract and fallbacks as the website) ──────────
// Filter values are sent to GET /campaigns?filter=… exactly as the website sends them.
export const CAMPAIGN_FILTERS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "active", label: "Active" },
  { value: "awaiting_results", label: "Awaiting Results" },
  { value: "completed", label: "Completed" },
];

export const STAGE_PRESENTATION = {
  // Same names as the stage tabs (CAMPAIGN_FILTERS) so badge and tab always match.
  ACTIVE: { label: "Active", tone: "live" },
  UPCOMING: { label: "Upcoming", tone: "upcoming" },
  AWAITING_RESULTS: { label: "Awaiting Results", tone: "awaiting" },
  COMPLETED: { label: "Completed", tone: "ended" },
};

const STAGES = ["ACTIVE", "UPCOMING", "AWAITING_RESULTS", "COMPLETED"];

// customerStage is the server's customer-facing contract; legacy fields are only a fallback.
export function campaignCustomerStage(c) {
  const stage = String(c?.customerStage || "").toUpperCase();
  if (STAGES.includes(stage)) return stage;
  const display = String(c?.displayStatus || "").toUpperCase();
  const avail = String(c?.participationAvailability || "").toUpperCase();
  if (display === "COMPLETED" || display === "CANCELLED") return "COMPLETED";
  if (display === "UPCOMING") return "UPCOMING";
  if (display === "CLOSED" || display === "AWAITING_RESULTS" || avail === "CLOSED") return "AWAITING_RESULTS";
  if (display === "ACTIVE" || avail === "OPEN") return "ACTIVE";
  return "AWAITING_RESULTS";
}

// Stage of one selected draw inside a campaign.
export function selectedDrawStage(detail, row, now) {
  const base = campaignCustomerStage(detail);
  if (!row) return base;
  const drawStatus = String(row.drawStatus || "").toUpperCase();
  const phase = String(row.drawPhase || "").toUpperCase();
  if (["COMPLETED", "CANCELLED"].includes(drawStatus) || ["COMPLETED", "RESULTS_PUBLISHED"].includes(phase)) return "COMPLETED";
  if (["DRAWING", "DRAW_PENDING"].includes(drawStatus) || ["DRAW_PENDING", "DRAWING", "AWAITING_RESULTS"].includes(phase)) return "AWAITING_RESULTS";
  const starts = Date.parse(row.purchaseOpensAt);
  const closes = Date.parse(row.purchaseClosesAt);
  if (Number.isFinite(closes) && now > closes) return base === "COMPLETED" ? "COMPLETED" : "AWAITING_RESULTS";
  if (Number.isFinite(starts) && now < starts) return "UPCOMING";
  if (base === "COMPLETED") return base;
  if (row.participationAvailable && drawStatus === "PURCHASE_OPEN") return "ACTIVE";
  return base;
}

const within = (now, opens, closes) =>
  Number.isFinite(now) && now >= Date.parse(opens) && now <= Date.parse(closes);

// Server values grant availability; the (server-corrected) clock can only take it away.
export function campaignPurchaseOpen(detail, now) {
  if (!detail) return false;
  const draw = (detail.luckyDrawSchedule || []).find((row) => sameId(row.drawId, detail.currentDrawId));
  return detail.displayStatus === "ACTIVE"
    && detail.participationAvailability === "OPEN"
    && detail.currentDrawStatus === "PURCHASE_OPEN"
    && Boolean(draw)
    && within(now, detail.purchaseStartsAt, detail.purchaseEndsAt)
    && within(now, draw.purchaseOpensAt, draw.purchaseClosesAt);
}

// Milliseconds until the next window boundary (capped at 30s) — when to re-check the campaign.
export function nextCampaignRefresh(detail, now) {
  const boundaries = [
    Date.parse(detail?.purchaseStartsAt),
    Date.parse(detail?.purchaseEndsAt) + 1,
    ...(detail?.luckyDrawSchedule || []).flatMap((row) => [Date.parse(row.purchaseOpensAt), Date.parse(row.purchaseClosesAt) + 1]),
  ].filter((t) => Number.isFinite(t) && t > now);
  return Math.max(1000, Math.min(30000, ...boundaries.map((t) => t - now)));
}

// Server clock offset, so countdowns and windows follow server time, not the phone's clock.
export function serverOffsetFrom(serverTime, requestStartedAt = Date.now()) {
  const server = Date.parse(serverTime);
  if (!Number.isFinite(server)) return 0;
  return server - requestStartedAt;
}

// Ids may arrive as numbers or strings (route params); compare by value.
export const sameId = (a, b) => a != null && b != null && String(a) === String(b);

export function publishedWinners(results, campaignId, drawId) {
  if (!results || !sameId(results.campaignId, campaignId) || !sameId(results.luckyDrawId, drawId) || !Array.isArray(results.winners)) return [];
  return results.winners
    .filter((w) => w.rank > 0 && w.publicWinnerId && w.maskedWinnerName && w.publishedAt)
    .sort((a, b) => a.rank - b.rank);
}

// Generic status → { label, tone } for badges (eligibility, purchase contribution, draw status).
// Every backend status → customer wording + colour (display only; values are never sent back).
// Colours: live = green (good/active), upcoming = blue (on its way), awaiting = amber
// (waiting / needs time), won = gold, ended = grey, danger = red.
const STATUS_COPY = {
  // campaign / draw
  OPEN: ["Open", "live"], ACTIVE: ["Active", "live"], PURCHASE_OPEN: ["Open", "live"],
  UPCOMING: ["Upcoming", "upcoming"], DRAW_PENDING: ["Draw soon", "awaiting"], DRAWING: ["Drawing now", "awaiting"],
  AWAITING_RESULTS: ["Awaiting results", "awaiting"], AWAITING_DRAW: ["Awaiting results", "awaiting"],
  PENDING_DRAW: ["Awaiting results", "awaiting"], RESULTS_PENDING: ["Results pending", "awaiting"], FINALIZING: ["Results pending", "awaiting"], COMPLETED: ["Completed", "ended"],
  CLOSED: ["Closed", "ended"], CANCELLED: ["Cancelled", "danger"], BLOCKED: ["On hold", "danger"],
  // eligibility
  QUALIFIED: ["Qualified", "live"], QUALIFYING: ["Qualified", "live"], ALREADY_QUALIFIED: ["Qualified", "live"],
  WEIGHT_VERIFIED: ["Qualified", "live"], MINIMUM_WEIGHT_PENDING: ["More grams needed", "awaiting"],
  COUNTED_TOWARDS_QUALIFICATION: ["In progress", "awaiting"], IN_PROGRESS: ["In progress", "awaiting"],
  NON_QUALIFYING: ["Not qualified", "danger"], INELIGIBLE: ["Not eligible", "danger"],
  PENDING_PAYMENT: ["Payment pending", "awaiting"], PAID: ["Paid", "live"], VERIFIED: ["Verified", "live"],
  // entry result
  ENTERED: ["Entered", "live"], PARTICIPATED: ["Entered", "live"],
  WON: ["You won!", "won"], WINNER: ["You won!", "won"], REWARD_WON: ["You won!", "won"],
  NOT_WON: ["Not won", "ended"], LOST: ["Not won", "ended"], NOT_SELECTED: ["Not won", "ended"],
  // prize
  CLAIM_PENDING: ["Ready to claim", "won"], CLAIMED: ["Claimed", "live"],
  PENDING: ["Processing", "awaiting"], PROCESSING: ["Processing", "awaiting"],
  READY_FOR_PICKUP: ["Ready for pickup", "upcoming"], DISPATCHED: ["Shipped", "upcoming"], SHIPPED: ["Shipped", "upcoming"],
  IN_TRANSIT: ["On the way", "upcoming"], OUT_FOR_DELIVERY: ["Out for delivery", "upcoming"],
  DELIVERED: ["Delivered", "live"], PICKED_UP: ["Collected", "live"], COLLECTED: ["Collected", "live"],
  EXPIRED: ["Expired", "danger"], FAILED: ["Failed", "danger"], REJECTED: ["Rejected", "danger"],
};
export function statusBadge(raw) {
  const s = String(raw || "").trim().toUpperCase();
  const known = STATUS_COPY[s];
  if (known) return { label: known[0], tone: known[1] };
  const label = s ? s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "Unknown";
  return { label, tone: "ended" };
}

const codeLabel = (value, fallback) => {
  const v = String(value ?? "").trim().toUpperCase();
  if (!v) return fallback;
  return v.toLowerCase().split("_").filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
};

const ELIGIBILITY_MODE_LABELS = { SINGLE_ORDER: "Single Order", CUMULATIVE: "Cumulative" };
// Eligibility wording comes from the shared status table above.
// Campaign type for the chip ("Weekly", "Monthly"…); generic/custom types are hidden.
export function campaignTypeLabel(type) {
  const t = String(type ?? "").trim().toUpperCase();
  if (!t || ["CUSTOM", "GENERAL", "DEFAULT", "STANDARD"].includes(t)) return "";
  return codeLabel(t, "");
}

export function eligibilityModeLabel(mode) {
  const m = String(mode ?? "").trim().toUpperCase();
  return ELIGIBILITY_MODE_LABELS[m] ?? codeLabel(m, "");
}

export function eligibilityStatusLabel(status) {
  const s = String(status ?? "").trim().toUpperCase();
  return STATUS_COPY[s]?.[0] ?? codeLabel(s, "Unknown");
}

export function isQualificationComplete(status, entryCode) {
  const s = String(status ?? "").trim().toUpperCase();
  return Boolean(String(entryCode ?? "").trim()) || ["QUALIFYING", "ALREADY_QUALIFIED", "QUALIFIED", "WEIGHT_VERIFIED"].includes(s);
}

// Draw watchers: check every 4s while results may arrive; after a minute with
// no change (a delayed draw), every 10s; back to 4s as soon as anything changes.
export const WATCH_FAST_MS = 4000;
export const WATCH_CALM_MS = 10000;
const WATCH_CALM_AFTER = 15;
export function watchSignature(res) {
  if (!res) return "none";
  const w = Array.isArray(res.winners) ? res.winners.map((x) => `${x.rank}:${x.publicWinnerId}`).join("|") : "";
  return `${res.luckyDrawStatus}|${res.winnersAnnounced}|${res.winnersRemaining}|${w}`;
}
export function nextWatchDelay(unchanged) {
  return unchanged >= WATCH_CALM_AFTER ? WATCH_CALM_MS : WATCH_FAST_MS;
}
// Draws are watched for a published winner from 30s before their draw time
// until 24h after it (a result published very late still opens the Live Draw).
// A draw 3h+ past its draw time is checked once a minute (a late result still
// opens the Live Draw, within a minute).
export const WATCH_LEAD_MS = 30 * 1000;
export const WATCH_BACK_MS = 24 * 60 * 60 * 1000;
export const STALE_DRAW_MS = 3 * 60 * 60 * 1000;
export const WATCH_STALE_MS = 60 * 1000;
export function watchDelay(unchanged, drawAtMs, now = Date.now()) {
  if (Number.isFinite(drawAtMs) && now - drawAtMs > STALE_DRAW_MS) return WATCH_STALE_MS;
  return nextWatchDelay(unchanged);
}
export function isDrawFinal(res) {
  const st = String(res?.luckyDrawStatus || "").toUpperCase();
  return Boolean(res) && (st === "BLOCKED" || st === "CANCELLED" || (st === "COMPLETED" && Number(res.winnersRemaining ?? 0) === 0));
}

// Winners published in the last 15 minutes. A participant who opens the app (or
// comes back to it) just after the result came out still gets the live reveal
// once; anything older is history and never replayed.
export const LIVE_CATCH_UP_MS = 15 * 60 * 1000;
export function recentlyPublished(list, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .filter((w) => {
      const at = Date.parse(w?.publishedAt || "");
      return Number.isFinite(at) && now - at <= LIVE_CATCH_UP_MS && at - now < 5 * 60 * 1000;
    })
    .sort((a, b) => Number(a.rank) - Number(b.rank));
}

// The customer took part in this exact draw: my-participation for this campaign
// + draw shows an entry code or a qualified status (same rule as "You are
// qualified"). Used to open the Live Draw screen automatically only for them.
export function participatedInDraw(part, campaignId, drawId) {
  if (!part) return false;
  if (part.campaignId != null && !sameId(part.campaignId, campaignId)) return false;
  if (drawId != null && part.drawId != null && !sameId(part.drawId, drawId)) return false;
  return isQualificationComplete(part.eligibilityStatus, part.entryCode);
}

// Re-reads the campaign right before adding to cart; fails closed if the window has shut.
export async function confirmCampaignAvailability(campaignId, fetchDetail) {
  const started = Date.now();
  const fresh = await fetchDetail(campaignId);
  const parsed = Date.parse(fresh?.serverTime);
  const serverNow = Number.isFinite(parsed) ? parsed + Math.max(0, Date.now() - started) : Date.now();
  if (!fresh || !sameId(fresh.campaignId, campaignId) || !campaignPurchaseOpen(fresh, serverNow)) {
    throw new Error("The campaign purchase window is closed or availability could not be confirmed. Please refresh the campaign.");
  }
  return fresh;
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// A draw's scheduled time, written the same way everywhere ("At a glance",
// My Entries): "28 Dec 2026, 06:30 pm IST". null when there is no time.
export function formatDrawTime(iso) {
  const text = formatDateTime(iso);
  return text === "—" ? null : `${text} IST`;
}

// One label for a draw's time everywhere, in plain words.
export const DRAW_TIME_LABEL = "Lucky draw on";

// "Daily draw · Draw 4" — the campaign's draw type and the draw's number
// (backend campaignType + schedule sequenceNumber); "" when neither is known.
export function drawTypeLine(campaignType, sequenceNumber) {
  const type = campaignTypeLabel(campaignType);
  return [type ? `${type} draw` : null, sequenceNumber != null && sequenceNumber !== "" ? `Draw ${sequenceNumber}` : null]
    .filter(Boolean)
    .join(" · ");
}

// The scheduled time of one entry's draw: the campaign's luckyDrawSchedule row
// for that drawId, else the entry's own drawDate when it carries a time.
export function entryDrawTime(entry, schedule) {
  const row = Array.isArray(schedule)
    ? schedule.find((r) => r?.drawId != null && String(r.drawId) === String(entry?.drawId))
    : null;
  if (row?.scheduledDrawAt) return row.scheduledDrawAt;
  return /\d{1,2}:\d{2}/.test(String(entry?.drawDate || "")) ? entry.drawDate : null;
}

// Active first, then upcoming, awaiting results, completed — stable within each group.
const STAGE_RANK = { ACTIVE: 0, UPCOMING: 1, AWAITING_RESULTS: 2, COMPLETED: 3 };

export function sortCampaignsForDisplay(list) {
  return list
    .map((c, i) => ({ c, i, r: STAGE_RANK[campaignCustomerStage(c)] ?? 9 }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
}

export function cleanDescription(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/\r\n/g, "\n")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/^ +| +$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Image fields the eligible-products response may carry (same order the website uses).
export function productImageOf(item) {
  const fromList = (list) =>
    Array.isArray(list)
      ? list.map((x) => (typeof x === "string" ? x : x?.url)).find((x) => typeof x === "string" && x.trim())
      : null;
  const raw =
    fromList(item?.imageUrls) ||
    fromList(item?.productImages) ||
    item?.imageUrl ||
    item?.primaryImageUrl ||
    item?.thumbnailUrl ||
    item?.productImageUrl ||
    (Array.isArray(item?.images) ? item.images[0]?.url || item.images[0] : null);
  return typeof raw === "string" && raw ? resolveImageUrl(raw) : null;
}

function metalOf(...values) {
  const text = values.filter(Boolean).join(" ").toUpperCase();
  if (text.includes("SILVER")) return "Silver";
  if (text.includes("GOLD")) return "Gold";
  return null;
}

// Reward (rankRewards item) fields, read the same way the website reads them.
export function rewardName(rw) {
  return rw?.productName || rw?.productNameSnapshot || rw?.rewardProductName || rw?.prizeName || "Reward";
}

export function rewardWeight(rw) {
  const w = rw?.weightGrams ?? rw?.unitWeightGrams ?? rw?.rewardWeightGrams;
  return w != null && w !== "" ? Number(w) : null;
}

// e.g. "SILVER · 999 · 1g · Qty 12"
export function rewardSpecs(rw) {
  const w = rewardWeight(rw);
  return [
    rw?.metal ?? rw?.metalCode,
    rw?.purity ?? rw?.purityCode,
    w != null ? `${w}g` : null,
    rw?.quantity != null ? `Qty ${rw.quantity}` : null,
  ].filter(Boolean).join(" · ");
}

export function rewardImageOf(rw) {
  return productImageOf(rw);
}

// Short headline for the top reward, built only from the campaign's own data,
// e.g. "Win 1g Silver", "Win Lord Krishna Silver Coin", or "Win Rewards".
export function rewardHeadline(rankRewards) {
  const top = Array.isArray(rankRewards) ? rankRewards[0] : null;
  if (!top) return "Win Rewards";
  const name = rewardName(top) === "Reward" ? "" : rewardName(top);
  const metal = metalOf(top.metal, top.metalCode, top.rewardMetalType, top.metalType, name);
  const weight = rewardWeight(top);
  if (weight && metal) return `Win ${weight}g ${metal}`;
  if (name) return `Win ${name}`;
  if (metal) return `Win ${metal}`;
  return "Win Rewards";
}

// Terms text as the website shows it: markdown emphasis markers removed.
export function cleanTerms(raw) {
  return String(raw || "").replace(/\*\*/g, "").replace(/__/g, "").trim();
}

// Winner name to show once a result is revealed: the full name the backend
// publishes with the result (winnerName), else the official masked name. The
// app never unmasks names itself — it only shows what the results API sends.
// (The spinning wheel's slices stay masked; the full name appears on reveal.)
export function winnerDisplayName(winner) {
  const fullName = String(winner?.winnerName || "").trim();
  if (fullName) return { name: fullName, isPublic: true };
  const publicName = String(winner?.publicDisplayName || "").trim();
  if (publicName && winner?.publicNameDisclosure === true) return { name: publicName, isPublic: true };
  return { name: winner?.maskedWinnerName || "Official Winner", isPublic: false };
}

/** Mask an email address only when the backend has not already masked it. */
export function maskEmail(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (s.includes("*")) return s;
  const at = s.indexOf("@");
  if (at <= 0) return s;
  const local = s.slice(0, at);
  const domain = s.slice(at);
  return `${local.slice(0, 1)}***${domain}`;
}

/** Mask a mobile number only when the backend has not already masked it. */
export function maskMobileNumber(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (s.includes("*")) return s;
  if (s.length <= 2) return "*".repeat(s.length);
  if (s.length <= 4) return `${s.slice(0, 1)}${"*".repeat(s.length - 2)}${s.slice(-1)}`;
  return `${s.slice(0, 2)}${"*".repeat(Math.max(3, s.length - 4))}${s.slice(-2)}`;
}

/** Masked contact details for a published draw winner (null when absent). */
export function winnerContact(winner) {
  return {
    email: maskEmail(winner?.email),
    mobileNumber: maskMobileNumber(winner?.mobileNumber),
  };
}
