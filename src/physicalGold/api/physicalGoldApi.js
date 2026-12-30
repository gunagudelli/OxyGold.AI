/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHYSICAL GOLD API SERVICE - PRODUCTION READY
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Features:
 * ✅ No manual token passing
 * ✅ Auto token injection via apiClient
 * ✅ Response normalization
 * ✅ Input validation
 * ✅ Comprehensive error handling
 * ✅ JSDoc documentation
 *
 * Usage:
 * const categories = await getMainCategories();
 * const products = await getProducts(categoryId);
 * const orders = await getUserOrders(userId);
 * ═══════════════════════════════════════════════════════════════════════════
 */

import {
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
  extractData,
  ApiError,
  getUserId,
} from "../../services/apiClient";
import { SESSION_EXPIRED } from "../../constants/authConstants";
import { PHYSICAL_GOLD_BASE_URL, BASE_URL } from "../../constants/api";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import { logger } from "../../utils/logger";

// ─────────────────────────────────────────────────────────────────────────
// VALIDATION HELPERS
// ─────────────────────────────────────────────────────────────────────────

const validateId = (id, fieldName = "ID") => {
  if (!id) throw new Error(`${fieldName} is required`);
  if (typeof id !== "number" && typeof id !== "string") {
    throw new Error(`${fieldName} must be a number or string`);
  }
};

const validateUserId = (userId) => {
  if (!userId) throw new Error("User ID is required");
};

/**
 * apiClient resolves (instead of throwing) with { success:false,
 * sessionExpired:true } when the token can't be refreshed. For order and
 * payment calls that object must never be mistaken for a real response
 * (e.g. an "order" with no orderId), so turn it into an error here.
 * `data.sessionExpired` tells callers the global session-expired handler
 * has already run (cleared tokens, notified the user).
 */
const ensureSession = (response) => {
  if (response?.sessionExpired) {
    throw new ApiError(SESSION_EXPIRED, 401, { sessionExpired: true });
  }
  return response;
};

const validatePagination = (page, limit) => {
  if (page && (typeof page !== "number" || page < 1)) {
    throw new Error("Page must be a positive number");
  }
  if (limit && (typeof limit !== "number" || limit < 1 || limit > 100)) {
    throw new Error("Limit must be between 1 and 100");
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 1. CATEGORIES
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get main product categories
 * @param {number} userId - User ID (required by backend)
 * @returns {Promise<Array>} List of main categories
 */
export const getMainCategories = async (userId) => {
  // Signed-out visitors can still browse categories — apiClient attaches
  // the guest read key automatically whenever there's no logged-in token,
  // so this just needs to skip the userId param rather than send it empty.
  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/parents`,
      {
        params: userId ? { userId } : {},
      },
    );
    return extractData(response) || [];
  } catch (error) {
    logger.error("[PhysicalGoldApi] getMainCategories failed:", error.message);
    throw error;
  }
};

/**
 * Get subcategories for a parent category
 * @param {number|string} parentId - Parent category ID
 * @returns {Promise<Array>} List of subcategories
 */
export const getSubCategories = async (parentId) => {
  validateId(parentId, "Parent ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/${parentId}/subcategories`,
    );
    return extractData(response) || [];
  } catch (error) {
    logger.error("[PhysicalGoldApi] getSubCategories failed:", error.message);
    throw error;
  }
};

/**
 * Get category images (all types)
 * @param {number|string} categoryId - Category ID
 * @returns {Promise<Object|null>} Image URLs object { frontViewurl, topViewUrl, leftViewUrl, rightViewUrl, backViewUrl, bottomViewUrl, expriesIn } or null
 */
export const getCategoryImages = async (categoryId) => {
  validateId(categoryId, "Category ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/getImageForProduct`,
      { params: { categoryId } },
    );

    const data = extractData(response);
    if (!data) return null;

    return {
      frontViewUrl: resolveImageUrl(data?.frontViewurl),
      topViewUrl: resolveImageUrl(data?.topViewUrl),
      leftViewUrl: resolveImageUrl(data?.leftViewUrl),
      rightViewUrl: resolveImageUrl(data?.rightViewUrl),
      backViewUrl: resolveImageUrl(data?.backViewUrl),
      bottomViewUrl: resolveImageUrl(data?.bottomViewUrl),
      expiresIn: data?.expriesIn || 3600,
    };
  } catch (error) {
    logger.warn(
      `[PhysicalGoldApi] Category images not found for ID: ${categoryId}`,
    );
    return null;
  }
};

/**
 * Get category image (legacy - returns first available image)
 * @param {number|string} categoryId - Category ID
 * @returns {Promise<string|null>} Image URL or null
 */
export const getCategoryImage = async (categoryId) => {
  const images = await getCategoryImages(categoryId);
  if (!images) return null;
  return images.frontViewUrl || images.topViewUrl || images.backViewUrl || null;
};

// ═════════════════════════════════════════════════════════════════════════
// 2. PRODUCTS
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get products for a subcategory with pagination
 * @param {number|string} subCategoryId - Subcategory ID
 * @param {number} page - Page number (default: 1)
 * @param {number} limit - Items per page (default: 20)
 * @returns {Promise<Object>} { items, total, page, limit }
 */
export const getProducts = async (subCategoryId, page = 1, limit = 20) => {
  validateId(subCategoryId, "Subcategory ID");
  validatePagination(page, limit);

  try {
    // ✅ CORRECT: Use /api/oxygold-api/products/getAllProduct with categoryId query param
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/products/getAllProduct`,
      {
        params: {
          categoryId: subCategoryId,
          page,
          limit,
        },
      },
    );

    const data = extractData(response);

    return {
      items: Array.isArray(data) ? data : data?.items || [],
      total: data?.total || data?.length || 0,
      page,
      limit,
    };
  } catch (error) {
    logger.error("[PhysicalGoldApi] getProducts failed:", error.message);
    throw error;
  }
};

/**
 * Get product details
 * @param {number|string} productId - Product ID
 * @returns {Promise<Object>} Product details
 */
export const getProductDetails = async (productId) => {
  validateId(productId, "Product ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/products/${productId}`,
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] getProductDetails failed:", error.message);
    throw error;
  }
};

/**
 * Get a product with its variants in one call — confirmed to work for both
 * guests (via the X-API-KEY apiClient attaches automatically) and logged-in
 * users, unlike /productvariants/getVariantByProduct which currently errors
 * ("Invalid number format") regardless of auth state.
 * @param {number|string} productId - Product ID
 * @returns {Promise<{id, name, description, image, variants: Array<{variantId, size, weight, purity, price}>}|null>}
 */
export const getProductWithVariants = async (productId) => {
  validateId(productId, "Product ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/products/${productId}`,
    );
    return extractData(response) || null;
  } catch (error) {
    logger.error(
      "[PhysicalGoldApi] getProductWithVariants failed:",
      error.message,
    );
    throw error;
  }
};

/**
 * Get "Similar Products" / "Explore More" recommendations for a product.
 * Matches web's fetchProductRecommendations() in physicalGoldService.ts.
 * @param {number|string} productId - Product ID
 * @returns {Promise<{ similarProducts: Array, exploreMoreProducts: Array }>}
 */
export const getProductRecommendations = async (productId) => {
  validateId(productId, "Product ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/products/${productId}/recommendations`,
    );
    const data = extractData(response) || {};
    const mapItem = (item) => ({
      id: item.id,
      productName: item.name || item.productName,
      imageUrl: resolveImageUrl(item.frontViewurl || item.imageUrl) || "",
      priceRange:
        item.priceRange ||
        (item.price ? `₹${Number(item.price).toLocaleString("en-IN")}` : ""),
      description: item.description,
      subCategoryId: item.categoryId,
      categoryName: item.categoryName,
      status: item.status,
      weight: item.weight || item.weightInGrams || item.grams || null,
    });
    return {
      similarProducts: (data.similarProducts || []).map(mapItem),
      exploreMoreProducts: (data.exploreMoreProducts || []).map(mapItem),
    };
  } catch (error) {
    logger.error(
      "[PhysicalGoldApi] getProductRecommendations failed:",
      error.message,
    );
    return { similarProducts: [], exploreMoreProducts: [] };
  }
};

/**
 * Get product images (all types)
 * @param {number|string} productId - Product ID
 * @returns {Promise<Object|null>} Image URLs object { frontViewurl, topViewUrl, leftViewUrl, rightViewUrl, backViewUrl, bottomViewUrl, expriesIn } or null
 */
export const getProductImages = async (productId) => {
  validateId(productId, "Product ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/getImageForProduct`,
      { params: { productId } },
    );

    const data = extractData(response);
    if (!data) return null;

    return {
      frontViewUrl: resolveImageUrl(data?.frontViewurl),
      topViewUrl: resolveImageUrl(data?.topViewUrl),
      leftViewUrl: resolveImageUrl(data?.leftViewUrl),
      rightViewUrl: resolveImageUrl(data?.rightViewUrl),
      backViewUrl: resolveImageUrl(data?.backViewUrl),
      bottomViewUrl: resolveImageUrl(data?.bottomViewUrl),
      expiresIn: data?.expriesIn || 3600,
    };
  } catch (error) {
    logger.warn(
      `[PhysicalGoldApi] Product images not found for ID: ${productId}`,
    );
    return null;
  }
};

/**
 * Get product image (legacy - returns first available image)
 * @param {number|string} productId - Product ID
 * @returns {Promise<string|null>} Image URL or null
 */
export const getProductImage = async (productId) => {
  const images = await getProductImages(productId);
  if (!images) return null;
  return images.frontViewUrl || images.topViewUrl || images.backViewUrl || null;
};

// ═════════════════════════════════════════════════════════════════════════
// 3. PRODUCT VARIANTS
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get product variants
 * @param {number|string} productId - Product ID
 * @returns {Promise<Array>} List of variants
 */
export const getProductVariants = async (productId) => {
  validateId(productId, "Product ID");

  // /productvariants/getVariantByProduct errors ("Invalid number format")
  // for every caller regardless of auth or URL variant tried — confirmed
  // broken server-side. Routed through /admin/categories/products/{id}
  // instead (confirmed working directly against production), which has
  // price/stock but not mrp — backfilled below from /search/products,
  // the only endpoint confirmed to actually return mrp.
  try {
    const data = await getProductWithVariants(productId);
    const variants = data?.variants || [];

    let mrpByVariantId = {};
    // This endpoint has no stock / status; search has the real values.
    let searchVariantById = {};
    if (data?.name) {
      try {
        const searchRes = await searchAllProducts({
          q: data.name,
          productType: "PHYSICAL",
          pageSize: 5,
        });
        const match = (searchRes?.results || []).find(
          (r) => String(r.id) === String(productId),
        );
        (match?.variants || []).forEach((v) => {
          if (v?.id != null && v?.mrp) mrpByVariantId[String(v.id)] = v.mrp;
          if (v?.id != null) searchVariantById[String(v.id)] = v;
        });
      } catch (_) {}
    }

    return variants.map((v) => ({
      id: v.variantId,
      weight: v.weight,
      purity: v.purity,
      price: v.price,
      mrp: mrpByVariantId[String(v.variantId)] || 0,
      size: v.size,
      status: v.status ?? searchVariantById[String(v.variantId)]?.status,
      stockQuantity:
        v.stockQuantity ??
        searchVariantById[String(v.variantId)]?.stockQuantity ??
        1,
    }));
  } catch (error) {
    logger.error("[PhysicalGoldApi] getProductVariants failed:", error.message);
    throw error;
  }
};

/**
 * Get a variant's price breakup — base price, GST %, GST amount, making
 * charge %, making charge amount, and the final total.
 * @param {number|string} variantId - Variant ID
 * @returns {Promise<Object|null>} { variantPrice, gstPercentage, gstAmount, makingPercentage, makingAmount, totalAmount }
 */
export const getVariantPriceBreakup = async (variantId) => {
  validateId(variantId, "Variant ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/variants/${variantId}/price-breakup`,
    );
    return extractData(response) || null;
  } catch (error) {
    logger.error(
      "[PhysicalGoldApi] getVariantPriceBreakup failed:",
      error.message,
    );
    throw error;
  }
};

/**
 * Get variant images (all types)
 * @param {number|string} variantId - Variant ID
 * @returns {Promise<Object|null>} Image URLs object { frontViewurl, topViewUrl, leftViewUrl, rightViewUrl, backViewUrl, bottomViewUrl, expriesIn } or null
 */
export const getVariantImages = async (variantId) => {
  validateId(variantId, "Variant ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/categories/getImageForProduct`,
      { params: { variantId } },
    );

    const data = extractData(response);
    if (!data) return null;

    return {
      frontViewUrl: resolveImageUrl(data?.frontViewurl),
      topViewUrl: resolveImageUrl(data?.topViewUrl),
      leftViewUrl: resolveImageUrl(data?.leftViewUrl),
      rightViewUrl: resolveImageUrl(data?.rightViewUrl),
      backViewUrl: resolveImageUrl(data?.backViewUrl),
      bottomViewUrl: resolveImageUrl(data?.bottomViewUrl),
      expiresIn: data?.expriesIn || 3600,
    };
  } catch (error) {
    logger.warn(
      `[PhysicalGoldApi] Variant images not found for ID: ${variantId}`,
    );
    return null;
  }
};

/**
 * Get variant image (legacy - returns first available image)
 * @param {number|string} variantId - Variant ID
 * @returns {Promise<string|null>} Image URL or null
 */
export const getVariantImage = async (variantId) => {
  const images = await getVariantImages(variantId);
  if (!images) return null;
  return images.frontViewUrl || images.topViewUrl || images.backViewUrl || null;
};

// ═════════════════════════════════════════════════════════════════════════
// 4. CART
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get user cart
 * @param {number} userId - User ID
 * @param {number|string} [addressId] - Optional delivery address ID. When
 *   passed, the backend computes and returns deliveryFee/deliveryDistanceKm/
 *   ratePerKm based on that address's coordinates (matches the web app).
 * @returns {Promise<Object>} Cart data with items
 */
const fetchCartOnce = async (userId, addressId) => {
  validateUserId(userId);

  try {
    // GET /api/oxygold-api/cart/customer-cart-info?customerId={userId}&addressId={addressId}
    const params = { customerId: userId };
    if (addressId !== undefined && addressId !== null && addressId !== "") {
      params.addressId = addressId;
    }
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/cart/customer-cart-info`,
      { params },
    );
    const data = extractData(response);
    const handlingCharges =
      data?.totalHandlingCharges ??
      data?.totalHandlingCharge ??
      data?.handlingCharges ??
      data?.handlingCharge ??
      data?.totalHandlingFee ??
      data?.handlingFee;
    const handlingAmount =
      handlingCharges == null || handlingCharges === ""
        ? null
        : Number(handlingCharges);
    return {
      itemsInCart: data?.itemsInCart || [],
      totalCartValue: data?.totalCartValue || 0,
      totalGstCharges: data?.totalGstCharges || 0,
      totalMakingCharges:
        data?.totalMakingCharges ??
        data?.totalMakingCharge ??
        data?.makingCharges ??
        0,
      totalHandlingCharges: Number.isFinite(handlingAmount)
        ? handlingAmount
        : null,
      totalPayableAmount: data?.totalPayableAmount || 0,
      totalItemsInCart: data?.totalItemsInCart || 0,
      totalCartItemWeight: data?.totalCartItemWeight || 0,
      deliveryFee: data?.deliveryFee || 0,
      deliveryDistanceKm: data?.deliveryDistanceKm ?? null,
      ratePerKm: data?.ratePerKm ?? null,
      totalDiscountAmount:
        Number(data?.totalDiscountAmount ?? data?.discountAmount ?? 0) || 0,
      totalDiscountPercentage:
        Number(
          data?.totalDiscountPercentage ?? data?.discountPercentage ?? 0,
        ) || 0,
    };
  } catch (error) {
    if (error.status === 404) {
      return {
        itemsInCart: [],
        totalCartValue: 0,
        totalGstCharges: 0,
        totalMakingCharges: 0,
        totalHandlingCharges: null,
        totalPayableAmount: 0,
        totalItemsInCart: 0,
        deliveryFee: 0,
        deliveryDistanceKm: null,
        ratePerKm: null,
      };
    }
    logger.error(
      "[PhysicalGoldApi] getCart failed:",
      error.response?.data?.message || error.message,
    );
    throw error;
  }
};

// Identical cart reads that overlap (header badge, product button, similar
// cards…) share one request. Every cart-changing call clears this first, so a
// read made after a change never receives an answer from before it.
const cartInflight = new Map();
export const clearCartInflight = () => cartInflight.clear();

export const getCart = (userId, addressId) => {
  const key = `${userId}|${addressId ?? ""}`;
  const hit = cartInflight.get(key);
  if (hit) return hit;
  const request = fetchCartOnce(userId, addressId).finally(() => {
    if (cartInflight.get(key) === request) cartInflight.delete(key);
  });
  cartInflight.set(key, request);
  return request;
};

/**
 * Add item to cart
 * @param {number} userId - User ID
 * @param {number|string} productId - Product ID
 * @param {number|string} productVariantId - Variant ID
 * @param {number} quantity - Quantity (default: 1)
 * @returns {Promise<Object>} Updated cart item
 */
export const addToCart = async (
  userId,
  productId,
  productVariantId,
  quantity = 1,
) => {
  clearCartInflight();
  validateUserId(userId);
  validateId(productId, "Product ID");
  validateId(productVariantId, "Variant ID");

  if (!quantity || quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  try {
    const payload = {
      userId: Number(userId),
      productId: Number(productId),
      productVariantId: Number(productVariantId),
      quantity: Number(quantity),
    };

    const url = `${PHYSICAL_GOLD_BASE_URL}/cart/AddItemToCart`;

    // POST /api/oxygold-api/cart/AddItemToCart
    const response = await apiPost(url, payload);

    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] addToCart failed:", error);
    throw error;
  }
};

/**
 * Increment cart item quantity
 * @param {number} userId - User ID
 * @param {number|string} productVariantId - Variant ID
 * @param {number} quantity - Quantity to add (default: 1)
 * @returns {Promise<Object>} Updated cart item
 */
export const incrementCartItem = async (
  userId,
  productVariantId,
  quantity = 1,
) => {
  clearCartInflight();
  validateUserId(userId);
  validateId(productVariantId, "Variant ID");

  if (!quantity || quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  try {
    // POST /api/oxygold-api/cart/AddItemToCart (increments if exists)
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/cart/AddItemToCart`,
      {
        userId,
        productVariantId,
        quantity,
      },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] incrementCartItem failed:", error.message);
    throw error;
  }
};

/**
 * Decrement cart item quantity
 * @param {number} userId - User ID
 * @param {number|string} productVariantId - Variant ID
 * @param {number} quantity - Quantity to remove (default: 1)
 * @returns {Promise<Object>} Updated cart item
 */
export const decrementCartItem = async (
  userId,
  productVariantId,
  quantity = 1,
) => {
  clearCartInflight();
  validateUserId(userId);
  validateId(productVariantId, "Variant ID");

  if (!quantity || quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  try {
    // POST /api/oxygold-api/cart/decrementCartItems
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/cart/decrementCartItems`,
      {
        userId,
        productVariantId,
        quantity,
      },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] decrementCartItem failed:", error.message);
    throw error;
  }
};

/**
 * Remove item from cart
 * @param {number|string} cartId - Cart item ID
 * @param {number} userId - User ID
 * @returns {Promise<Object>} { status, message }
 */
export const removeFromCart = async (cartId, userId) => {
  clearCartInflight();
  validateId(cartId, "Cart ID");
  validateUserId(userId);

  try {
    // ✅ CORRECT: DELETE /api/oxygold-api/cart/{cartId}?userId={userId}
    const response = await apiDelete(
      `${PHYSICAL_GOLD_BASE_URL}/cart/${cartId}`,
      {
        params: { userId },
      },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] removeFromCart failed:", error.message);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 5. ORDERS
// ═════════════════════════════════════════════════════════════════════════

/**
 * Place order for physical gold
 * @param {number} userId - User ID
 * @param {Object} orderData - Order data { productId, variantId, quantity, address, etc. }
 * @returns {Promise<Object>} { orderId, status, totalAmount }
 */
export const placeOrder = async (userId, orderData) => {
  clearCartInflight();
  validateUserId(userId);
  if (!orderData || typeof orderData !== "object") {
    throw new Error("Order data is required");
  }

  try {
    const response = ensureSession(
      await apiPost(`${PHYSICAL_GOLD_BASE_URL}/order/create`, {
        userId,
        ...orderData,
      }),
    );

    const data = extractData(response);

    return {
      orderId: data?.orderId || data?.id,
      status: data?.status || "pending",
      totalAmount: data?.totalAmount || data?.total || 0,
      timestamp: data?.timestamp || new Date().toISOString(),
    };
  } catch (error) {
    logger.error("[PhysicalGoldApi] placeOrder failed:", error.message);
    throw error;
  }
};

/**
 * Get user orders
 * @param {number} userId - User ID
 * @returns {Promise<Array>} List of orders
 */
export const getUserOrders = async (userId) => {
  validateUserId(userId);

  try {
    // ✅ CORRECT: GET /api/oxygold-api/order/user/{userId}
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/order/user/${userId}`,
    );
    const data = extractData(response);
    return Array.isArray(data) ? data : data?.items || [];
  } catch (error) {
    if (error.status === 404) {
      return [];
    }
    logger.error("[PhysicalGoldApi] getUserOrders failed:", error.message);
    throw error;
  }
};

/**
 * Get delivery/shipment tracking for one order — tracking number, assigned
 * delivery partner, delivery address, and a status timeline.
 * Matches web's fetchOrderDeliveryTracking() in physicalGoldService.ts.
 * @param {number|string} orderId - Order ID
 * @param {number|string} userId - User ID
 * @returns {Promise<Object|null>} Tracking data, or null if not available yet
 */
export const getOrderDeliveryTracking = async (orderId, userId) => {
  validateId(orderId, "Order ID");
  validateUserId(userId);

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/admin/delivery/order/${orderId}`,
      {
        headers: { "X-User-Id": String(userId) },
      },
    );
    return extractData(response);
  } catch (error) {
    if (error.status === 404) {
      // Tracking simply doesn't exist yet for this order (e.g. not shipped) — not an error state.
      return null;
    }
    logger.error(
      "[PhysicalGoldApi] getOrderDeliveryTracking failed:",
      error.message,
    );
    throw error;
  }
};

/**
 * Get order details
 * @param {number|string} orderId - Order ID
 * @returns {Promise<Object>} Order details
 */
export const getOrderDetails = async (orderId) => {
  validateId(orderId, "Order ID");

  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/order/viewOrder/${orderId}`,
    );
    return extractData(response);
  } catch (error) {
    if (error?.status === 404) {
      const fallback = await apiGet(
        `${PHYSICAL_GOLD_BASE_URL}/order/${orderId}`,
      );
      return extractData(fallback);
    }
    logger.error("[PhysicalGoldApi] getOrderDetails failed:", error.message);
    throw error;
  }
};

/**
 * Cancel order
 * @param {number|string} orderId - Order ID
 * @returns {Promise<Object>} { status, message }
 */
export const cancelOrder = async (orderId) => {
  validateId(orderId, "Order ID");

  try {
    const response = ensureSession(
      await apiPost(`${PHYSICAL_GOLD_BASE_URL}/order/${orderId}/cancel`, {}),
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] cancelOrder failed:", error.message);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 6. CHECKOUT & PAYMENT
// ═════════════════════════════════════════════════════════════════════════

/**
 * Create order from cart
 * @param {Object} orderData - Order data { userId, addressId, notes, paymentMode }
 * @returns {Promise<Object>} Created order
 */
export const createOrder = async (orderData) => {
  clearCartInflight();
  if (!orderData?.userId) {
    throw new Error("User ID is required");
  }
  // Self-pickup orders carry no address (website checkout); delivery needs one.
  const selfPickup =
    String(orderData?.collectionType || "").toUpperCase() === "SELF_PICKUP";
  if (!selfPickup && !orderData?.addressId) {
    throw new Error("Address ID is required");
  }
  if (!orderData?.paymentMode) {
    throw new Error("Payment mode is required");
  }

  try {
    // ✅ CORRECT: POST /api/oxygold-api/order/createOrder
    // Backend automatically fetches cart items for the user
    const response = ensureSession(
      await apiPost(`${PHYSICAL_GOLD_BASE_URL}/order/createOrder`, orderData),
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] createOrder failed:", error);
    throw error;
  }
};

/**
 * Confirm order
 * @param {number|string} orderId - Order ID
 * @param {Object} paymentData - Payment data (optional)
 * @returns {Promise<Object>} Confirmed order
 */
export const confirmOrder = async (orderId, paymentData = {}) => {
  validateId(orderId, "Order ID");

  try {
    // ✅ CORRECT: POST /api/oxygold-api/order/{orderId}/confirmOrders
    const response = ensureSession(
      await apiPost(
        `${PHYSICAL_GOLD_BASE_URL}/order/${orderId}/confirmOrders`,
        paymentData,
      ),
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] confirmOrder failed:", error.message);
    throw error;
  }
};

/**
 * Verify payment via webhook
 * For CASHFREE: Use txnId (cf_xxx)
 * For WALLET: Use orderId directly
 * @param {string} orderIdOrTxnId - Transaction ID (cf_xxx) for Cashfree OR orderId for Wallet
 * @returns {Promise<Object>} Payment verification result
 */
export const paymentWebhook = async (orderIdOrTxnId) => {
  if (!orderIdOrTxnId)
    throw new Error("Order ID or Transaction ID is required");
  try {
    // ✅ CORRECT: POST /api/oxygold-api/digital-gold/payments/webhook?order_id={txnId}
    const response = ensureSession(
      await apiPost(
        `${PHYSICAL_GOLD_BASE_URL}/digital-gold/payments/webhook`,
        {},
        { params: { order_id: orderIdOrTxnId } },
      ),
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] paymentWebhook failed:", error);
    throw error;
  }
};

// ─── Coupons & Offers (same endpoints as the oxygold.ai web cart) ────────────

/**
 * Active coupons the user can pick from.
 * GET /api/oxygold-api/coupons/available
 * @returns {Promise<Array>} coupons — {id, code, name, description, discountType,
 *   discountValue, minimumOrderAmount, maximumDiscountAmount, applyTo,
 *   categoryName, endDateTime, active, …}; [] on any failure.
 */
export const getAvailableCoupons = async () => {
  try {
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/coupons/available`,
    );
    if (response?.success === false) return [];
    const data = extractData(response);
    const list = Array.isArray(data) ? data : [];
    return list.filter(
      (c) => c && (c.active === undefined || c.active === true),
    );
  } catch (error) {
    logger.error(
      "[PhysicalGoldApi] getAvailableCoupons failed:",
      error.message,
    );
    return [];
  }
};

/**
 * Validate a coupon against the user's current cart.
 * POST /api/oxygold-api/coupons/apply  { couponCode }
 * @returns {Promise<{couponCode, discountType, discountValue, eligibleAmount,
 *   discountAmount, finalAmount, message}>}
 * @throws {Error} with the backend's reason when the coupon isn't valid.
 */
export const applyCoupon = async (couponCode) => {
  clearCartInflight();
  const code = String(couponCode || "")
    .trim()
    .toUpperCase();
  if (!code) throw new Error("Please enter a coupon code.");
  try {
    const response = await apiPost(`${PHYSICAL_GOLD_BASE_URL}/coupons/apply`, {
      couponCode: code,
    });
    if (response?.success === false) {
      throw new Error(
        response?.message || "Invalid or ineligible coupon code.",
      );
    }
    return extractData(response);
  } catch (error) {
    // Prefer the backend's own reason ("Minimum order ₹…", "Expired", …).
    throw new Error(
      error?.data?.message ||
        error?.message ||
        "Invalid or ineligible coupon code.",
    );
  }
};

/**
 * Generate invoice
 * @param {number|string} orderId - Order ID (internal DB ID)
 * @returns {Promise<Object>} Invoice data
 */
// ─── Invoice de-duplication ──────────────────────────────────────────────
// One generate call per order per app session: concurrent callers share the
// in-flight request, and once an order's invoice exists (generated now, or
// reported as already existing) later calls don't POST again.
const _invoiceInFlight = new Map(); // orderId → Promise
const _invoiceDone = new Set(); // orderIds with an existing invoice

/**
 * True when generateInvoice failed only because the invoice already exists.
 * apiClient replaces a 5xx message with a generic "Server error…", so the
 * backend's own text is read from error.data (status alone isn't reliable:
 * the backend reports this case as a 500).
 */
export const isInvoiceAlreadyExistsError = (error) => {
  if (!error) return false;
  if (error.status === 409) return true;
  const text = [error.message, error?.data?.message, error?.data?.error]
    .filter((t) => typeof t === "string")
    .join(" ");
  return /already\s+(exists?|generated|created)/i.test(text);
};

export const generateInvoice = async (orderId) => {
  validateId(orderId, "Order ID");
  const key = String(orderId);

  if (_invoiceDone.has(key)) {
    return {
      success: true,
      message: "Invoice already generated",
      invoiceNumber: null,
      alreadyGenerated: true,
    };
  }
  if (_invoiceInFlight.has(key)) return _invoiceInFlight.get(key);

  const request = generateInvoiceRequest(orderId)
    .then((data) => {
      _invoiceDone.add(key);
      return data;
    })
    .catch((error) => {
      if (isInvoiceAlreadyExistsError(error)) _invoiceDone.add(key);
      throw error;
    })
    .finally(() => {
      _invoiceInFlight.delete(key);
    });
  _invoiceInFlight.set(key, request);
  return request;
};

const generateInvoiceRequest = async (orderId) => {
  try {
    const url = `${PHYSICAL_GOLD_BASE_URL}/invoices/generate-from-order/${orderId}`;

    // ✅ CORRECT: POST /api/oxygold-api/invoices/generate-from-order/{orderId}
    const response = ensureSession(await apiPost(url, {}));

    const data = extractData(response);

    // If backend returns empty response, treat as success
    if (!data || (data.success && !data.invoiceNumber)) {
      return {
        success: true,
        message: "Invoice generated",
        invoiceNumber: null,
      };
    }

    return data;
  } catch (error) {
    logger.error("[PhysicalGoldApi] generateInvoice failed:", error);
    throw error;
  }
};

/**
 * Preview invoice PDF - Returns URL string with auth token
 * @param {string} orderNumber - Order number (e.g., ORD17752967296086617)
 * @returns {string} Invoice preview URL
 */
export const getInvoicePreviewUrl = (orderNumber) => {
  if (!orderNumber) throw new Error("Order number is required");
  const url = `${PHYSICAL_GOLD_BASE_URL}/invoices/${orderNumber}/pdf/preview`;
  return url;
};

/**
 * Download invoice PDF - Returns URL string with auth token
 * @param {string} orderNumber - Order number (e.g., ORD17752967296086617)
 * @returns {string} Invoice download URL
 */
export const getInvoicePdfUrl = (orderNumber) => {
  if (!orderNumber) throw new Error("Order number is required");
  const url = `${PHYSICAL_GOLD_BASE_URL}/invoices/${orderNumber}/pdf`;
  return url;
};

// ═════════════════════════════════════════════════════════════════════════
// 7. PROFILE
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get user profile
 * @param {number} userId - User ID
 * @returns {Promise<Object>} User profile data
 */
export const getUserProfile = async (userId) => {
  validateUserId(userId);

  try {
    // ✅ CORRECT: Use query parameter format ?userId={userId}
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/auth/getUserBasedOnUserId`,
      {
        params: { userId },
      },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] getUserProfile failed:", error.message);
    throw error;
  }
};

/**
 * Save user profile
 * @param {Object} profileData - Profile data with userId, email, firstName, lastName, etc.
 * @returns {Promise<Object>} Updated profile
 */
export const saveUserProfile = async (profileData) => {
  if (!profileData?.userId) {
    throw new Error("User ID is required in profile data");
  }

  try {
    // ✅ CORRECT: POST to /api/oxygold-api/auth/saveUserProfile with full payload
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/auth/saveUserProfile`,
      profileData,
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] saveUserProfile failed:", error.message);
    throw error;
  }
};

/**
 * Logout user
 * @returns {Promise<Object>} Logout response
 */
export const logout = async () => {
  try {
    // ✅ CORRECT: POST to /api/oxygold-api/auth/logout
    const response = await apiPost(`${PHYSICAL_GOLD_BASE_URL}/auth/logout`, {});
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] logout failed:", error.message);
    throw error;
  }
};

/**
 * Get user addresses
 * @param {number} userId - User ID
 * @returns {Promise<Array>} List of addresses
 */
export const getUserAddresses = async (userId) => {
  validateUserId(userId);

  try {
    // ✅ CORRECT: GET /api/oxygold-api/auth/addresses/{userId}
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/auth/addresses/${userId}`,
    );
    return extractData(response) || [];
  } catch (error) {
    logger.error("[PhysicalGoldApi] getUserAddresses failed:", error.message);
    throw error;
  }
};

/**
 * Add new address
 * @param {Object} addressData - Address data (userId, flatNo, address, state, pinCode, landMark, latitude, longitude)
 * @returns {Promise<Object>} Created address
 */
export const addAddress = async (addressData) => {
  if (!addressData?.userId) {
    throw new Error("User ID is required");
  }

  try {
    // ✅ CORRECT: PATCH /api/oxygold-api/auth/addAddress (for new addresses)
    const response = await apiPatch(
      `${PHYSICAL_GOLD_BASE_URL}/auth/addAddress`,
      addressData,
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] addAddress failed:", error.message);
    throw error;
  }
};

/**
 * Update existing address
 * @param {Object} addressData - Address data (must include id and userId)
 * @returns {Promise<Object>} Updated address
 */
export const updateAddress = async (addressData) => {
  if (!addressData?.userId || !addressData?.id) {
    throw new Error("User ID and Address ID are required");
  }

  try {
    // ✅ CORRECT: PATCH /api/oxygold-api/auth/addAddress (same endpoint/method as
    // addAddress — matches the web app, which updates by PATCHing with `id` set)
    const response = await apiPatch(
      `${PHYSICAL_GOLD_BASE_URL}/auth/addAddress`,
      addressData,
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] updateAddress failed:", error.message);
    throw error;
  }
};

/**
 * Delete address
 * @param {number} userId - User ID
 * @param {number|string} addressId - Address ID
 * @returns {Promise<Object>} Delete response
 */
export const deleteAddress = async (userId, addressId) => {
  validateUserId(userId);
  validateId(addressId, "Address ID");

  try {
    // ✅ CORRECT: DELETE /api/oxygold-api/order/{userId}/{addressId}
    const response = await apiDelete(
      `${PHYSICAL_GOLD_BASE_URL}/order/${userId}/${addressId}`,
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] deleteAddress failed:", error.message);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 8. WALLET
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get wallet balance
 * @param {number} userId - User ID
 * @returns {Promise<Object>} Wallet data with balance
 */
export const getWalletBalance = async (userId) => {
  validateUserId(userId);

  try {
    const url = `${PHYSICAL_GOLD_BASE_URL}/wallet/getWallet/${userId}`;

    // ✅ CORRECT: Use PHYSICAL_GOLD_BASE_URL + path parameter
    const response = await apiGet(url);
    return extractData(response);
  } catch (error) {
    // 404 = wallet not created yet, return 0 balance instead of crashing
    if (error.status === 404) {
      return { balance: 0 };
    }
    logger.error("[PhysicalGoldApi] getWalletBalance failed:", error);
    throw error;
  }
};

/**
 * Get wallet transactions with pagination
 * @param {number} userId - User ID
 * @param {number} page - Page number (default: 1)
 * @param {number} limit - Items per page (default: 20)
 * @returns {Promise<Object>} { items, total, page, limit }
 */
export const getWalletTransactions = async (userId, page = 1, limit = 20) => {
  validateUserId(userId);
  validatePagination(page, limit);

  try {
    // ✅ CORRECT: Use PHYSICAL_GOLD_BASE_URL + path parameter
    const response = await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/wallet/${userId}/transactions`,
      {
        params: { page, limit },
      },
    );
    const data = extractData(response);

    return {
      items: Array.isArray(data) ? data : data?.items || [],
      total: data?.total || data?.length || 0,
      page,
      limit,
    };
  } catch (error) {
    logger.error(
      "[PhysicalGoldApi] getWalletTransactions failed:",
      error.message,
    );
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 9. WISHLIST
// ═════════════════════════════════════════════════════════════════════════

/**
 * Add product to wishlist
 * @param {number} userId - User ID
 * @param {number|string} productId - Product ID
 * @param {number|string} productVariantId - Variant ID
 * @returns {Promise<Object>} Wishlist item data
 */
export const addToWishlist = async (userId, productId, productVariantId) => {
  wishlistInflight.clear();
  validateUserId(userId);
  validateId(productId, "Product ID");
  validateId(productVariantId, "Variant ID");

  try {
    // ✅ CORRECT: POST /api/oxygold-api/cart/addToWishlist
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/cart/addToWishlist`,
      {
        userId,
        productId,
        productVariantId,
      },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] addToWishlist failed:", error.message);
    throw error;
  }
};

/**
 * Get user wishlist
 * @param {number} userId - User ID
 * @returns {Promise<Array>} List of wishlist items
 */
const fetchWishlistOnce = async (userId) => {
  validateUserId(userId);

  try {
    const url = `${PHYSICAL_GOLD_BASE_URL}/cart/wishlistByUserId/${userId}`;

    // ✅ CORRECT: GET /api/oxygold-api/cart/wishlistByUserId/{userId}
    const response = await apiGet(url);

    const data = extractData(response);

    const result = Array.isArray(data) ? data : data?.items || [];
    return result;
  } catch (error) {
    if (error.status === 404) {
      return [];
    }
    logger.error("[PhysicalGoldApi] getWishlist failed:", error);
    throw error;
  }
};

// Overlapping reads of the same wishlist (Home hearts + tab badge) share one
// request; adding or removing an item clears it first.
const wishlistInflight = new Map();

export const getWishlist = (userId) => {
  const key = String(userId);
  const hit = wishlistInflight.get(key);
  if (hit) return hit;
  const request = fetchWishlistOnce(userId).finally(() => {
    if (wishlistInflight.get(key) === request) wishlistInflight.delete(key);
  });
  wishlistInflight.set(key, request);
  return request;
};

/**
 * Remove item from wishlist
 * @param {number|string} wishlistId - Wishlist item ID
 * @returns {Promise<Object>} { status, message }
 */
export const removeFromWishlist = async (wishlistId) => {
  wishlistInflight.clear();
  validateId(wishlistId, "Wishlist ID");

  try {
    const url = `${PHYSICAL_GOLD_BASE_URL}/cart/removeToWishlist/${wishlistId}`;

    // ✅ CORRECT: POST /api/oxygold-api/cart/removeToWishlist/{wishlistId}
    // Backend doesn't support DELETE, uses POST instead
    const response = await apiPost(url, {});

    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] removeFromWishlist failed:", error);
    throw error;
  }
};

/**
 * Get product all images (alias for getProductImages)
 * @param {number|string} productId - Product ID
 * @returns {Promise<Object>} Product images data
 */
export const getProductAllImages = async (productId) => {
  return getProductImages(productId);
};

// ═════════════════════════════════════════════════════════════════════════
// 10. IMAGE GENERATION
// ═════════════════════════════════════════════════════════════════════════

/**
 * Generate model image preview
 * @param {string} imageUrl - Product image URL
 * @param {string} imageType - Image type: 'MODEL' or 'AMAZON' (default: 'MODEL')
 * @returns {Promise<Object>} { generatedImageUrl, originalImageUrl, imageType }
 */
export const generateModelImage = async (imageUrl, imageType = "MODEL") => {
  if (!imageUrl) throw new Error("Image URL is required");
  if (!["MODEL", "AMAZON"].includes(imageType)) {
    throw new Error("Image type must be MODEL or AMAZON");
  }

  try {
    const encodedImageUrl = encodeURIComponent(imageUrl);
    const endpoint = `${PHYSICAL_GOLD_BASE_URL}/auth/generate-modelImage?imageUrl=${encodedImageUrl}&imageType=${imageType}`;

    const response = await apiPost(endpoint, {});

    const data = extractData(response);

    // API returns direct URL string
    return data;
  } catch (error) {
    logger.error("[generateModelImage] Error:", error);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 11. SEARCH
// ═════════════════════════════════════════════════════════════════════════

/**
 * Search all products globally with filters
 * @param {Object} searchParams - Search parameters
 * @param {string} searchParams.q - Search query
 * @param {string} searchParams.productType - Product type (PHYSICAL/DIGITAL)
 * @param {number} searchParams.categoryId - Category ID (optional)
 * @param {string} searchParams.purity - Purity filter (22K, 24K, 18K)
 * @param {string} searchParams.size - Size filter
 * @param {number} searchParams.minPrice - Minimum price
 * @param {number} searchParams.maxPrice - Maximum price
 * @param {number} searchParams.minWeight - Minimum weight in grams
 * @param {number} searchParams.maxWeight - Maximum weight in grams
 * @param {boolean} searchParams.inStock - In stock filter
 * @param {string} searchParams.sortBy - Sort by (PRICE_ASC, PRICE_DESC, NEWEST, NAME_ASC)
 * @param {number} searchParams.page - Page number (default: 0)
 * @param {number} searchParams.pageSize - Page size (default: 20)
 * @returns {Promise<Object>} { results, total, totalPages, facets }
 */
export const searchAllProducts = async (searchParams) => {
  try {
    const params = {
      q: searchParams.q || "",
      productType: searchParams.productType || "PHYSICAL",
      page: searchParams.page || 0,
      pageSize: searchParams.pageSize || 20,
    };

    // Add optional filters
    if (searchParams.categoryId) params.categoryId = searchParams.categoryId;
    if (searchParams.purity) params.purity = searchParams.purity;
    if (searchParams.size) params.size = searchParams.size;
    if (searchParams.minPrice) params.minPrice = searchParams.minPrice;
    if (searchParams.maxPrice) params.maxPrice = searchParams.maxPrice;
    if (searchParams.minWeight) params.minWeight = searchParams.minWeight;
    if (searchParams.maxWeight) params.maxWeight = searchParams.maxWeight;
    if (searchParams.inStock !== undefined)
      params.inStock = searchParams.inStock;
    if (searchParams.sortBy) params.sortBy = searchParams.sortBy;

    // Confirmed via direct testing against the real server: this route is
    // under /api/oxygold-api/search/products. The old ${BASE_URL} version
    // (missing that segment) 404'd on every call, silently — offers/mrp
    // never had a working source because of this.
    const response = await apiGet(`${PHYSICAL_GOLD_BASE_URL}/search/products`, {
      params,
    });

    const data = extractData(response);

    return {
      results: data?.results || [],
      total: data?.total || 0,
      totalPages: data?.totalPages || 0,
      facets: data?.facets || null,
    };
  } catch (error) {
    logger.error("[PhysicalGoldApi] searchAllProducts failed:", error.message);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// 12. MARKET RATES
// ═════════════════════════════════════════════════════════════════════════

/**
 * Get the live OXYGOLD.AI 24K/22K gold rates and silver rate (per gram).
 * @returns {Promise<{gold24k: number, gold22k: number, silverPerGram: number}|null>}
 */
export const getOxygoldRates = async () => {
  try {
    const response = await apiGet(
      "https://meta.oxyloans.com/api/product-service/all-different-gold-rates",
    );
    const list = extractData(response);
    const rows = Array.isArray(list) ? list : [];
    const oxy = rows.find((r) => r?.companyName === "OXYGOLD.AI");
    if (!oxy) return null;
    return {
      gold24k: Number(oxy.rate24kt) || 0,
      gold22k: Number(oxy.rate22kt) || 0,
      silverPerGram: Number(oxy.silverprice1g) || 0,
    };
  } catch {
    return null;
  }
};

/**
 * Get every company's full gold/silver rate breakdown (all purities), unfiltered.
 * Used by the "compare all gold rates" screen — returns the raw rows exactly as
 * the backend sends them, so the UI can render whatever rate fields are present.
 * @returns {Promise<Array<Object>>} List of company rate rows
 */
export const getAllGoldRates = async () => {
  try {
    const response = await apiGet(
      "https://meta.oxyloans.com/api/product-service/all-different-gold-rates",
    );
    const list = extractData(response);
    return Array.isArray(list) ? list : [];
  } catch (error) {
    logger.error("[PhysicalGoldApi] getAllGoldRates failed:", error.message);
    throw error;
  }
};

// ═════════════════════════════════════════════════════════════════════════
// HELPDESK / CONTACT SUPPORT — matches the web app's ticket system exactly
// (src/PhysicalGold/ProfileSlider.tsx "Contact Support" tab)
// ═════════════════════════════════════════════════════════════════════════

/**
 * Submit a new support query.
 * @param {{ userId: number, query: string, email: string }} payload
 * @returns {Promise<{ ticketId: number, email: string, randomTicketId: string }>}
 */
export const writeQuery = async ({ userId, query, email }) => {
  validateUserId(userId);
  if (!query?.trim()) throw new Error("Query is required");
  try {
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/helpdesk/writeQuery`,
      {
        userId,
        query,
        email,
      },
    );
    const data = extractData(response);
    return {
      ticketId: data?.ticketId,
      email: data?.email,
      randomTicketId: data?.randomTicketId,
    };
  } catch (error) {
    logger.error("[PhysicalGoldApi] writeQuery failed:", error.message);
    throw error;
  }
};

/**
 * List a user's support tickets, filtered by status.
 * @param {{ userId: number, queryStatus: 'PENDING'|'COMPLETED'|'CANCELLED', page?: number, size?: number }} params
 * @returns {Promise<Array<Object>>}
 */
export const getAllQueries = async ({
  userId,
  queryStatus,
  page = 0,
  size = 20,
}) => {
  validateUserId(userId);
  try {
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/helpdesk/getAllQueries`,
      {
        userId,
        queryStatus,
        page,
        size,
      },
    );
    const data = extractData(response);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.content)) return data.content;
    return [];
  } catch (error) {
    logger.error("[PhysicalGoldApi] getAllQueries failed:", error.message);
    throw error;
  }
};

/**
 * Cancel a pending support ticket.
 * @param {number} queryId - The ticket's `id` field (not `ticketId`/`randomTicketId`)
 * @param {number} userId
 */
export const cancelQuery = async (queryId, userId) => {
  validateId(queryId, "Query ID");
  validateUserId(userId);
  try {
    const response = await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/helpdesk/cancelQuery/${queryId}`,
      { userId },
    );
    return extractData(response);
  } catch (error) {
    logger.error("[PhysicalGoldApi] cancelQuery failed:", error.message);
    throw error;
  }
};

/**
 * Attach a screenshot to a just-created ticket. Separate multipart call made
 * AFTER writeQuery succeeds, using writeQuery's returned ticketId as queryId
 * (that's the web app's own naming quirk, kept for backend compatibility).
 * @param {number} userId
 * @param {number} queryId - writeQuery's `ticketId`
 * @param {{ uri: string, name: string, type: string }} file - RN image-picker asset shape
 */
// File uploads can't go through apiRequest (multipart body), so they get the
// same session care here: the access token is refreshed first when it has
// expired (it only lives ~15 min), and a 401/403 or a dropped connection is
// retried once with a fresh token. Without this, the first upload after the
// app sat idle failed and only the second tap worked.
const uploadMultipart = async (url, file, defaultName = "upload.jpg") => {
  if (!file?.uri) throw new Error("File is required");
  const { getFreshAccessToken } = await import("../../services/apiClient");

  // FormData is consumed by fetch, so build a new one for every attempt.
  const send = (token) => {
    const formData = new FormData();
    formData.append("file", {
      uri: file.uri,
      name: file.name || defaultName,
      type: file.type || "image/jpeg",
    });
    return fetch(url, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        Accept: "application/json",
      },
      body: formData,
    });
  };

  let token = await getFreshAccessToken();
  let response;
  try {
    response = await send(token);
  } catch (_) {
    // Network drop: wait a moment and try once more with a fresh token.
    await new Promise((r) => setTimeout(r, 700));
    if (token) token = (await getFreshAccessToken({ forceRefresh: true })) || token;
    try {
      response = await send(token);
    } catch (__) {
      throw new Error("Network error. Please check your connection and try again.");
    }
  }

  if ((response.status === 401 || response.status === 403) && token) {
    const fresh = await getFreshAccessToken({ forceRefresh: true });
    if (fresh) {
      try {
        response = await send(fresh);
      } catch (_) {
        throw new Error("Network error. Please check your connection and try again.");
      }
    }
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    if (response.status === 401) throw new Error("Your session has expired. Please sign in again.");
    throw new Error(data?.message || data?.error || "Failed to upload file");
  }
  return data;
};

export const uploadQueryScreenshot = async (userId, queryId, file) => {
  validateUserId(userId);
  validateId(queryId, "Query ID");
  const url = `${PHYSICAL_GOLD_BASE_URL}/helpdesk/multiUploadQueryScreenShot?userId=${userId}&queryId=${queryId}&fileType=IMAGE`;
  return uploadMultipart(url, file, "screenshot.jpg");
};

// ═════════════════════════════════════════════════════════════════════════
// CONSENT, PAN VERIFICATION & ORDER RETRY
// ═════════════════════════════════════════════════════════════════════════

export const saveUserConsent = async ({ mobileConsent, emailConsent }) => {
  const response = ensureSession(
    await apiPost(`${PHYSICAL_GOLD_BASE_URL}/auth/saveUserConsent`, {
      mobileConsent: Boolean(mobileConsent),
      emailConsent: Boolean(emailConsent),
    }),
  );
  if (response?.success === false) {
    throw new Error(
      response?.message || "Unable to save consent. Please try again.",
    );
  }
  return response;
};

export const verifyPan = async ({ pan, firstName, lastName }) => {
  const response = ensureSession(
    await apiPost(`${PHYSICAL_GOLD_BASE_URL}/auth/verifyPan`, {
      pan: String(pan || "")
        .trim()
        .toUpperCase(),
      firstName: String(firstName || "").trim(),
      lastName: String(lastName || "").trim(),
    }),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "PAN verification failed");
  }
  return extractData(response) ?? response;
};

export const retryOrderPayment = async (orderId) => {
  validateId(orderId, "Order ID");
  const response = ensureSession(
    await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/order/${orderId}/retry-payment`,
      {},
    ),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "Failed to retry payment");
  }
  return extractData(response) ?? response;
};

// ═════════════════════════════════════════════════════════════════════════
// WALLET TOP-UP / UTR
// ═════════════════════════════════════════════════════════════════════════

export const uploadWalletDocument = async (userId, file) => {
  validateUserId(userId);
  const url = `${PHYSICAL_GOLD_BASE_URL}/wallet/uploadDocument?userId=${encodeURIComponent(userId)}`;
  return uploadMultipart(url, file, "wallet-utr-proof.jpg");
};

// ── Bank transfer screenshot auto-fill ──
// Sends the payment screenshot to the server, which reads it, and returns what it
// found as { transactionAmount, transactionDate (YYYY-MM-DD), utrNumber } — any of
// them may be missing. The server's field names are matched loosely (utr / rrn /
// reference, amount, date …) so small naming differences still work.
const MONTH_INDEX = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad2 = (n) => String(n).padStart(2, "0");
const validYmd = (y, m, d) => {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? `${y}-${pad2(m)}-${pad2(d)}` : "";
};
const toYmd = (raw) => {
  if (raw == null || raw === "") return "";
  if (typeof raw === "number") {
    const dt = new Date(raw);
    return Number.isNaN(dt.getTime()) ? "" : validYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  const s = String(raw).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); // 2026-12-29, 2026-12-29T…
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); // 29-12-2026, 29/12/26 (Indian day-first)
  if (m) return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3})[A-Za-z]*,?[\s-]+(\d{4})/); // 29 Dec 2026
  if (m && MONTH_INDEX[m[2].toLowerCase()]) return validYmd(+m[3], MONTH_INDEX[m[2].toLowerCase()], +m[1]);
  m = s.match(/([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/); // Dec 29, 2026
  if (m && MONTH_INDEX[m[1].toLowerCase()]) return validYmd(+m[3], MONTH_INDEX[m[1].toLowerCase()], +m[2]);
  return "";
};
const toAmount = (raw) => {
  if (raw == null || raw === "") return "";
  const n = Number(String(raw).replace(/[₹,\s]|rs\.?|inr/gi, ""));
  return Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100) : "";
};
// Flattens nested objects to [lowercased key, value] pairs (first hit wins later).
const flattenFields = (obj, out = [], depth = 0) => {
  if (!obj || typeof obj !== "object" || depth > 3) return out;
  const items = Array.isArray(obj) ? obj.slice(0, 1) : Object.entries(obj);
  items.forEach((item) => {
    if (Array.isArray(obj)) { flattenFields(item, out, depth + 1); return; }
    const [k, v] = item;
    if (v && typeof v === "object") flattenFields(v, out, depth + 1);
    else out.push([String(k).toLowerCase().replace(/[^a-z]/g, ""), v]);
  });
  return out;
};
// First matching key whose value parses (e.g. skips a "time" field holding only 10:30).
const pickField = (pairs, test, parse = (v) => String(v).trim()) => {
  for (const [k, v] of pairs) {
    if (!test(k) || v == null) continue;
    const parsed = parse(v);
    if (parsed) return parsed;
  }
  return "";
};

export const readBankTransferImage = async (file) => {
  const url = `${PHYSICAL_GOLD_BASE_URL}/wallet/readBankTransferImage`;
  const res = await uploadMultipart(url, file, "bank-transfer.jpg");
  const pairs = flattenFields(res?.data ?? res);
  return {
    transactionAmount: pickField(pairs, (k) => /amount|amt/.test(k), toAmount),
    transactionDate: pickField(pairs, (k) => /date|time/.test(k) && !/update|create/.test(k), toYmd),
    utrNumber: pickField(
      pairs,
      (k) => /utr|rrn|upiref|referenceno|referencenumber|refno|refnumber|transactionid|txnid|transactionref/.test(k),
      (v) => String(v).replace(/\s+/g, "").toUpperCase(),
    ),
  };
};

export const saveWalletUtrDetails = async (payload) => {
  validateUserId(payload?.userId);
  const response = ensureSession(
    await apiPost(`${PHYSICAL_GOLD_BASE_URL}/wallet/saveUtrDetails`, payload),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "Failed to save UTR details");
  }
  return extractData(response) ?? response;
};

export const fetchWalletUtrDetails = async (userId) => {
  validateUserId(userId);
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/wallet/getUerUtrDetail?userId=${encodeURIComponent(userId)}`,
    ),
  );
  return extractData(response) || [];
};

// ═════════════════════════════════════════════════════════════════════════
// RATINGS & REVIEWS
// ═════════════════════════════════════════════════════════════════════════

export const createRating = async ({
  orderItemId,
  rating,
  title,
  reviewText,
}) => {
  const response = ensureSession(
    await apiPost(`${PHYSICAL_GOLD_BASE_URL}/ratings`, {
      orderItemId: Number(orderItemId),
      rating: Number(rating),
      title: String(title || "").trim(),
      reviewText: String(reviewText || "").trim(),
    }),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "Failed to submit review");
  }
  return extractData(response) ?? response;
};

export const updateRating = async (ratingId, { rating, title, reviewText }) => {
  validateId(ratingId, "Rating ID");
  const response = ensureSession(
    await apiPut(`${PHYSICAL_GOLD_BASE_URL}/ratings/${ratingId}`, {
      rating: Number(rating),
      title: String(title || "").trim(),
      reviewText: String(reviewText || "").trim(),
    }),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "Failed to update review");
  }
  return extractData(response) ?? response;
};

export const fetchMyRatings = async (page = 0, size = 20) => {
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/ratings/my?page=${page}&size=${size}&sortBy=createdAt&direction=DESC`,
    ),
  );
  return extractData(response) ?? { content: [], totalElements: 0 };
};

export const uploadRatingMedia = async (ratingId, file, displayOrder = 0) => {
  validateId(ratingId, "Rating ID");
  const isVideo = String(file?.type || "").startsWith("video/");
  const url = `${PHYSICAL_GOLD_BASE_URL}/ratings/${ratingId}/media?mediaType=${isVideo ? "VIDEO" : "IMAGE"}&displayOrder=${displayOrder}`;
  return uploadMultipart(url, file, isVideo ? "review.mp4" : "review.jpg");
};

export const fetchProductRatings = async (productId, params = {}) => {
  validateId(productId, "Product ID");
  const qs = new URLSearchParams({
    ...(params.rating !== undefined ? { rating: String(params.rating) } : {}),
    ...(params.verifiedPurchase !== undefined
      ? { verifiedPurchase: String(params.verifiedPurchase) }
      : {}),
    ...(params.search ? { search: params.search } : {}),
    page: String(params.page ?? 0),
    size: String(params.size ?? 10),
    sortBy: params.sortBy ?? "createdAt",
    direction: params.direction ?? "DESC",
  }).toString();
  const response = await apiGet(
    `${PHYSICAL_GOLD_BASE_URL}/ratings/product/${productId}?${qs}`,
  );
  return (
    extractData(response) ?? { content: [], totalElements: 0, totalPages: 0 }
  );
};

export const voteRating = async (ratingId, voteType = "HELPFUL") => {
  validateId(ratingId, "Rating ID");
  const response = ensureSession(
    await apiPost(`${PHYSICAL_GOLD_BASE_URL}/ratings/${ratingId}/helpful`, {
      voteType,
    }),
  );
  return extractData(response) ?? response;
};

export const removeRatingVote = async (ratingId) => {
  validateId(ratingId, "Rating ID");
  const response = ensureSession(
    await apiDelete(`${PHYSICAL_GOLD_BASE_URL}/ratings/${ratingId}/helpful`),
  );
  return extractData(response) ?? response;
};

// ═════════════════════════════════════════════════════════════════════════
// CAMPAIGNS, LUCKY DRAW & PRIZES
// ═════════════════════════════════════════════════════════════════════════

// Campaign mode (TEST / LIVE). Only test users (getUserBasedOnUserId →
// testUser === true) see TEST campaigns; everyone else — including guests and
// users whose flag is false, missing or couldn't be read — sees LIVE only.
// The flag is read once per signed-in user and kept for 10 minutes.
const TEST_USER_TTL_MS = 10 * 60 * 1000;
const testUserCache = { userId: null, at: 0, value: false, inflight: null };

export const clearCampaignAudience = () => {
  testUserCache.userId = null;
  testUserCache.at = 0;
  testUserCache.inflight = null;
};

export const isCampaignTestUser = async () => {
  const userId = getUserId();
  if (!userId) return false;
  const key = String(userId);
  if (
    testUserCache.userId === key &&
    Date.now() - testUserCache.at < TEST_USER_TTL_MS
  )
    return testUserCache.value;
  if (testUserCache.userId === key && testUserCache.inflight)
    return testUserCache.inflight;
  const inflight = getUserProfile(userId)
    .then((profile) => {
      const value = profile?.testUser === true;
      if (testUserCache.inflight === inflight) {
        testUserCache.value = value;
        testUserCache.at = Date.now();
        testUserCache.inflight = null;
      }
      return value;
    })
    .catch(() => {
      // Unavailable → LIVE only for now; try again on the next request.
      if (testUserCache.inflight === inflight) testUserCache.inflight = null;
      return false;
    });
  testUserCache.userId = key;
  testUserCache.inflight = inflight;
  return inflight;
};

// Checks all common audience/mode fields for `"TEST"` / `"LIVE"` so
// a TEST campaign is never shown to a live user regardless of field name.
const campaignAudienceMode = (c) => {
  if (!c || typeof c !== "object") return "";
  if (c.isTest === true || c.testCampaign === true || c.isTestCampaign === true) {
    return "TEST";
  }
  for (const raw of [c.campaignMode, c.campaignType, c.mode, c.environment, c.campaignEnvironment]) {
    const val = String(raw ?? "").trim().toUpperCase();
    if (val === "TEST" || val === "LIVE") return val;
  }
  return "";
};

const isTestCampaign = (c) => campaignAudienceMode(c) === "TEST";

export const fetchCampaigns = async (page = 0, size = 20, filter) => {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  if (filter) params.set("filter", filter);
  const testUser = await isCampaignTestUser();
  // Normal users: LIVE campaigns only (test users get both LIVE and TEST).
  if (!testUser) params.set("campaignMode", "live");
  const response = await apiGet(
    `${PHYSICAL_GOLD_BASE_URL}/campaigns?${params.toString()}`,
  );
  const data = extractData(response) ?? {
    content: [],
    totalElements: 0,
    totalPages: 0,
  };
  // Safety net while the server filter is optional: never show a TEST
  // campaign to a normal user, whatever the response contains.
  if (
    !testUser &&
    Array.isArray(data?.content) &&
    data.content.some(isTestCampaign)
  ) {
    const content = data.content.filter((c) => !isTestCampaign(c));
    const removed = data.content.length - content.length;
    return {
      ...data,
      content,
      totalElements: Math.max(
        0,
        Number(data.totalElements ?? content.length) - removed,
      ),
    };
  }
  return data;
};

export const fetchCampaignDetail = async (campaignId) => {
  validateId(campaignId, "Campaign ID");
  const [testUser, response] = await Promise.all([
    isCampaignTestUser(),
    apiGet(`${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}`),
  ]);
  const detail = extractData(response);
  if (!testUser && isTestCampaign(detail)) {
    throw new Error("Campaign not found");
  }
  return detail;
};

export const fetchMyParticipation = async (campaignId, luckyDrawId) => {
  validateId(campaignId, "Campaign ID");
  const qs = luckyDrawId ? `?luckyDrawId=${luckyDrawId}` : "";
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}/my-participation${qs}`,
    ),
  );
  return extractData(response);
};

export const fetchMyPurchases = async (campaignId) => {
  validateId(campaignId, "Campaign ID");
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}/my-purchases`,
    ),
  );
  const data = extractData(response);
  return Array.isArray(data) ? data : (data?.content ?? []);
};

export const fetchMyEntries = async (page = 0, size = 20) => {
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/my-entries?page=${page}&size=${size}`,
    ),
  );
  return extractData(response) ?? { content: [], totalElements: 0 };
};

export const fetchMyPrizes = async (page = 0, size = 20) => {
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/my-prizes?page=${page}&size=${size}`,
    ),
  );
  return extractData(response) ?? { content: [], totalElements: 0 };
};

export const fetchCampaignEligibleProducts = async (
  campaignId,
  page = 0,
  size = 20,
) => {
  validateId(campaignId, "Campaign ID");
  const response = await apiGet(
    `${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}/eligible-products?page=${page}&size=${size}`,
  );
  return extractData(response) ?? { content: [], totalElements: 0 };
};

export const fetchLuckyDrawResults = async (campaignId, luckyDrawId) => {
  validateId(campaignId, "Campaign ID");
  validateId(luckyDrawId, "Lucky Draw ID");
  const response = await apiGet(
    `${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}/lucky-draws/${luckyDrawId}/results`,
  );
  return extractData(response);
};

// Masked public participant list for one lucky draw (same endpoint the website uses).
export const fetchPublicParticipants = async (
  campaignId,
  luckyDrawId,
  page = 0,
  size = 20,
) => {
  validateId(campaignId, "Campaign ID");
  validateId(luckyDrawId, "Lucky Draw ID");
  const response = await apiGet(
    `${PHYSICAL_GOLD_BASE_URL}/campaigns/${campaignId}/lucky-draws/${luckyDrawId}/participants?page=${page}&size=${size}`,
  );
  return extractData(response) ?? { content: [], totalElements: 0 };
};

// Every participant of one lucky draw: reads the same public list page by page
// (read-only) until the last page. Used by the Live Draw wheel (one slice each).
export const fetchAllPublicParticipants = async (
  campaignId,
  luckyDrawId,
  { pageSize = 100, maxPages = 200 } = {},
) => {
  const rows = [];
  let total = 0;
  for (let page = 0; page < maxPages; page += 1) {
    const data = await fetchPublicParticipants(campaignId, luckyDrawId, page, pageSize);
    const content = Array.isArray(data?.content) ? data.content : [];
    rows.push(...content);
    total = Number(data?.totalElements ?? rows.length) || rows.length;
    const lastPage = data?.last === true
      || content.length === 0
      || rows.length >= total
      || (Number.isFinite(Number(data?.totalPages)) && page + 1 >= Number(data.totalPages));
    if (lastPage) break;
  }
  return { content: rows, totalElements: Math.max(total, rows.length) };
};

export const fetchPrizeDetail = async (winnerId, addressId) => {
  validateId(winnerId, "Winner ID");
  const qs = addressId ? `?addressId=${addressId}` : "";
  const response = ensureSession(
    await apiGet(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/my-prizes/${winnerId}${qs}`,
    ),
  );
  return extractData(response);
};

export const claimPrize = async (winnerId, payload) => {
  validateId(winnerId, "Winner ID");
  const response = ensureSession(
    await apiPost(
      `${PHYSICAL_GOLD_BASE_URL}/campaigns/my-prizes/${winnerId}/claim`,
      payload,
    ),
  );
  if (response?.success === false) {
    throw new Error(response?.message || "Failed to claim prize");
  }
  return extractData(response) ?? response;
};
