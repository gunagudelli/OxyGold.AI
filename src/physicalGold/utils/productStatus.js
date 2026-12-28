import { getProductRecommendations, getProducts } from "../api/physicalGoldApi";

// A product's own status (ACTIVE / INACTIVE). The product-details and
// wishlist endpoints don't return it, and a variant can still say ACTIVE with
// stock while its product is switched off. The category product list
// (/products/getAllProduct) does carry it — the same data the Similar
// Products cards show — so it is read from there.
//
// Category lists are shared for a minute, so several cards from one
// category make one request.

const CACHE_MS = 60 * 1000;
const categoryCache = new Map(); // categoryId -> { at, request: Promise<Map<id, status>> }

function categoryStatuses(categoryId) {
  const key = String(categoryId);
  const hit = categoryCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.request;
  const request = getProducts(Number(categoryId), 1, 100)
    .then(({ items }) => new Map((items || []).map((p) => [String(p.id), p.status || null])))
    .catch(() => {
      categoryCache.delete(key);
      return new Map();
    });
  categoryCache.set(key, { at: Date.now(), request });
  return request;
}

const uniqueIds = (list) =>
  [...new Set(list.filter((c) => c != null && c !== "").map(String))];

/**
 * @param {number|string} productId
 * @param {Array<number|string>} categoryHints category ids that may hold the
 *   product (its own category, or its similar products'); when none are given
 *   they are taken from the product's recommendations.
 * @returns {Promise<string|null>} the status, or null when it can't be found
 */
export async function lookupProductStatus(productId, categoryHints = []) {
  if (productId == null || productId === "") return null;
  let categories = uniqueIds(categoryHints);
  if (!categories.length) {
    try {
      const rec = await getProductRecommendations(productId);
      categories = uniqueIds((rec?.similarProducts || []).map((p) => p.subCategoryId));
    } catch {
      return null;
    }
  }
  for (const categoryId of categories.slice(0, 2)) {
    const statuses = await categoryStatuses(categoryId);
    if (statuses.has(String(productId))) return statuses.get(String(productId));
  }
  return null;
}
