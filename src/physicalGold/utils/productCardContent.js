import { withPrice } from "./productPrice";

const WEIGHT = /\b(\d+(?:\.\d+)?)\s*(?:grams?|gms?|g)(?![a-z])/i;
const PURITY = /\b(?:\d{1,2}\s*(?:karats?|carats?|kt|k)\b(?:\s+\d{3}(?:\.\d+)?)?|(?:999(?:\.\d+)?|995|925|916|750)\s*(?=(?:fine|pure|purity)\b|[)\]]|$))/i;
const OUT_OF_STOCK =/^(?:out[\s_-]*of[\s_-]*stock|sold[\s_-]*out|unavailable|inactive|disabled)$/i;

// API sends "22k" for some products and "22K" for others — show one form.
export function formatPurity(purity) {
  const text = String(purity || "").trim();
  return text
    ? text.replace(/\b(\d{1,2})\s*(kt|k)\b/gi, (_, n, unit) => `${n}${unit.toUpperCase()}`)
    : undefined;
}

// Catalogue names glue the brand to the next word ("OXYGOLD.AIJewellers").
// Display-only fix: add the missing space after the brand.
export function formatProductName(name) {
  return String(name || "").trim()
    .replace(/(OXYGOLD\.AI|ASKOXY\.AI)(?=[A-Za-z])/g, "$1 ")
    .replace(/\s{2,}/g, " "); // collapse doubled spaces from the catalogue
}

export function getHomeSearchProducts(serverProducts, loadedProducts, query) {
  const words = formatProductName(query).toLowerCase().split(/\s+/);
  const localMatches = loadedProducts.filter((product) => {
    const name = formatProductName(product?.productName || product?.name || product?.title);
    const text = `${name} ${product?.description || ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });

  const byId = new Map();
  for (const product of withPrice([...serverProducts, ...localMatches])) {
    if (product?.id == null) continue;
    const id = String(product.id);
    if (!byId.has(id)) byId.set(id, product);
  }
  return [...byId.values()];
}

export function getProductCardCopy(name, weight, purity) {
  const cleanName = formatProductName(name) || "Gold Product";
  const namedWeight = cleanName.match(WEIGHT);
  const namedPurity = cleanName.match(PURITY);
  const weightLabel = weight
    ? (/^\d+(?:\.\d+)?$/.test(String(weight).trim()) ? `${weight} g` : String(weight))
    : namedWeight && `${namedWeight[1]} g`;
  const purityLabel = formatPurity(purity || namedPurity?.[0]?.trim());
  // Show the product name in full, as the API / website has it (only the
  // brand spacing is fixed; nothing is stripped).
  return { title: cleanName, metadata: [weightLabel, purityLabel].filter(Boolean).join(" · ") };
}

function amount(value) {
  if (value == null || value === "") return NaN;
  return Number(String(value).replace(/₹|,/g, "").trim());
}

export function formatCardPrice(value) {
  const number = amount(value);
  if (Number.isFinite(number)) return number > 0 ? `₹${number.toLocaleString("en-IN")}` : null;
  if (typeof value !== "string") return null;
  const range = value.trim().match(/^(₹?\s*[\d,.]+)\s*(?:-|–|—|to)\s*(₹?\s*[\d,.]+)$/i);
  if (!range) return null;
  const start = formatCardPrice(range[1]);
  const end = formatCardPrice(range[2]);
  if (!start || !end) return null;
  // "855 - 855" is one price, not a range.
  return start === end ? start : `${start}–${end}`;
}

export function getCardOffer(price, mrp) {
  const current = amount(price);
  const original = amount(mrp);
  if (!Number.isFinite(current) || !Number.isFinite(original) || current <= 0 || original <= current) return null;
  const percent = Math.round(((original - current) / original) * 100);
  return percent ? { percent, original: formatCardPrice(original) } : null;
}

export function isCardOutOfStock(status, stockQuantity) {
  return OUT_OF_STOCK.test(String(status || "").trim())
    || (stockQuantity != null && String(stockQuantity).trim() !== "" && Number(stockQuantity) === 0);
}

// ── Home filters (metal + weight) ────────────────────────────────────────────

const GRAMS = /(\d+(?:\.\d+)?)\s*(?:grams?|gms?|gm|g)?\b/i;

/**
 * Weight in grams from real product data: the variant's weight first, then
 * the product's own weight, then the weight written in the product name.
 * Returns null when no weight is known (such products only show under "Any").
 */
export function getWeightGrams(product) {
  const variant = product?.variants?.[0];
  const candidates = [variant?.weight, variant?.weightInGrams, product?.weight, product?.weightInGrams];
  for (const value of candidates) {
    if (value == null || value === "") continue;
    const m = String(value).match(GRAMS);
    const n = m && Number(m[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const named = String(product?.productName || product?.name || "").match(WEIGHT);
  const n = named && Number(named[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const formatGrams = (g) => `${Number.isInteger(g) ? g : Number(g.toFixed(2))} g`;

/** Distinct weights (ascending) present in `items` ({ product }[]). */
export function getWeightOptions(items) {
  const set = new Set();
  items.forEach(({ product }) => {
    const g = getWeightGrams(product);
    if (g != null) set.add(g);
  });
  return [...set].sort((a, b) => a - b);
}

/** items: { product, metal }[]; metal: "all"|"gold"|"silver"; grams: number|null */
export function filterProducts(items, metal, grams) {
  return items.filter((it) =>
    (metal === "all" || it.metal === metal)
    && (grams == null || getWeightGrams(it.product) === grams));
}
