import { getProductVariants, getProductImages } from "../api/sharedCatalogReads";
import * as pgTheme from "../theme";
import ProductImage from "../components/ProductImage";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  useWindowDimensions,
  BackHandler,
  Share,
} from "react-native";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectUserId } from "../../store/authSlice";
import { setCartCount } from "../../store/cartSlice";
import SimilarProducts from "../components/SimilarProducts";
import DiscountBadge from "../components/DiscountBadge";
import UnderlineTabs from "../components/campaigns/UnderlineTabs";
import useCartQuantities from "../hooks/useCartQuantities";
import useVariantPriceBreakup from "../hooks/useVariantPriceBreakup";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import PgActionButton from "../components/PgActionButton";
import { showCartActionError } from "../utils/cartErrors";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import {
  getProductRecommendations,
  addToCart,
  getCart,
  generateModelImage,
  fetchProductRatings,
  voteRating,
  removeRatingVote,
} from "../api/physicalGoldApi";
import { performanceMonitor } from "../../utils/performanceMonitor";
import { withPrice } from "../utils/productPrice";
import { lookupProductStatus } from "../utils/productStatus";
import { formatProductName, formatPurity, isCardOutOfStock } from "../utils/productCardContent";
import { logger } from '../../utils/logger';


// ─── Tokens ───────────────────────────────────────────────────────────────────
const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  goldLight: pgTheme.colors.bgSubtle,
  goldMid: pgTheme.colors.primaryLight,
  goldDim: pgTheme.colors.goldWash,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textNeutral,
  navyLight: pgTheme.colors.textMuted,
  green: pgTheme.colors.successDark,
  greenDark: pgTheme.colors.successDark,
  greenLight: pgTheme.colors.successTint,
  red: pgTheme.colors.danger,
  redDark: pgTheme.colors.danger,
  redLight: pgTheme.colors.dangerTint,
  border: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
};

const ALL_VIEWS = [
  { key: "frontViewUrl", label: "Front" },
  { key: "topViewUrl", label: "Top" },
  { key: "leftViewUrl", label: "Left" },
  { key: "rightViewUrl", label: "Right" },
  { key: "backViewUrl", label: "Back" },
  { key: "bottomViewUrl", label: "Bottom" },
];

// Whole rupees stay plain (₹908); paise always show two digits (₹937.30, not ₹937.3).
const fmt = (n) => {
  const v = Number(n || 0);
  return Number.isInteger(v)
    ? v.toLocaleString("en-IN")
    : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const TRUST_ICONS = [
  { icon: "shield-checkmark-outline", label: "BIS\nHallmarked" },
  { icon: "ribbon-outline", label: "Certified\nPurity" },
  { icon: "lock-closed-outline", label: "Secure\nPayment" },
  { icon: "checkmark-done-circle-outline", label: "100%\nAssured" },
];

// AI model preview card — hidden per request.
const SHOW_AI_MODEL_PREVIEW = false;

// ─── Section Header ───────────────────────────────────────────────────────────
const SectionHeader = ({ title }) => (
  <View style={s.secHead}>
    <Text style={s.secTitle}>{title}</Text>
  </View>
);

// ─── Spec Row ─────────────────────────────────────────────────────────────────
// Same text as the website's "Shipping & Returns" tab.
const SHIPPING_POINTS = [
  { icon: "car-outline", title: "Free Shipping", desc: "Complimentary insured shipping on all orders above ₹50,000 across India." },
  { icon: "refresh-outline", title: "No Exchange", desc: "Gold and silver products are not eligible for exchange once delivered." },
  { icon: "cube-outline", title: "Not Returnable", desc: "Precious metal orders are final sale and cannot be returned after delivery." },
];

const SpecRow = ({ label, value, accent, last, total }) => (
  <View style={[s.specRow, last && s.specLast, total && s.breakupTotalRow]}>
    <Text style={s.specLabel}>{label}</Text>
    <Text style={[s.specVal, accent && s.specAccent, total && s.breakupTotalValue]}>{value}</Text>
  </View>
);

// ─── Main Component ───────────────────────────────────────────────────────────
const PgProductDetailsScreen = ({ navigation, route }) => {
  const { productId } = route.params;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();

  const [product, setProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [productImages, setProductImages] = useState({});
  const [availableViews, setAvailableViews] = useState([]);
  const [selectedViewIdx, setSelectedViewIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartMsg, setCartMsg] = useState({ text: "", type: "" });
  const [showModal, setShowModal] = useState(false);
  const [infoTab, setInfoTab] = useState("details"); // Product Details · Review & Rating · Shipping & Returns (web tabs)
  const [breakupExpanded, setBreakupExpanded] = useState(false);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [cartQuantity, setCartQuantity] = useState(0);
  const [buyNowLoading, setBuyNowLoading] = useState(false);
  const [similarProducts, setSimilarProducts] = useState([]);
  const { priceBreakup, priceBreakupLoading, priceBreakupError, retryPriceBreakup } =
    useVariantPriceBreakup(selectedVariant?.id);
  const openSimilarProduct = useCallback((item) => {
    navigation.push("PgProductDetails", { productId: item.id, product: item });
  }, [navigation]);
  const [showGuestSheet, setShowGuestSheet] = useState(false);
  const pendingActionRef = useRef(null); // 'cart' | 'buyNow'

  // Similar Products cards: same ADD → − qty + behaviour as Home.
  const {
    cartQtyMap: similarQtyMap,
    cartVariantIds: similarCartIds,
    refreshCart: refreshSimilarCart,
    changeCartQty: changeSimilarQty,
    cartBusyVariant: similarBusyVariant,
  } = useCartQuantities(userId);
  const [similarAddingId, setSimilarAddingId] = useState(null);
  useEffect(() => {
    if (userId) refreshSimilarCart();
  }, [userId, refreshSimilarCart]);

  // ── Hardware back
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      navigation.goBack();
      return true;
    });
    return () => h.remove();
  }, [navigation]);

  // ── Fetch data
  useEffect(() => {
    performanceMonitor.startMeasure('PgProductDetailsScreen');
    (async () => {
      const t0 = Date.now();
      try {
        const res = await getProductVariants(productId);
        const inner = res?.data || res;
        const rawList =
          inner?.listVariantResponse ||
          inner?.variants ||
          (Array.isArray(inner) ? inner : []);
        const rawProd = inner?.productResponse || inner?.product || null;

        let imgs = {};
        try {
          imgs = (await getProductImages(productId)) || {};
        } catch (_) {}

        const views = ALL_VIEWS.filter((v) => !!imgs[v.key]);
        setAvailableViews(views);
        setProductImages(imgs);
        setSelectedViewIdx(0);

        // The card that navigated here (Home/Search) often already has this
        // exact product's variant — including mrp — embedded from
        // /search/products, which is the only endpoint that reliably
        // returns mrp at all. The per-product endpoints here don't, so
        // backfill from that instead of leaving offers silently missing.
        const navVariants = route.params?.product?.variants || [];
        const mapped = rawList.map((v) => {
          const navMatch =
            navVariants.find((nv) => String(nv.id) === String(v.id)) ||
            navVariants[0];
          return {
            id: v.id?.toString(),
            price: v.price || 0,
            mrp: v.mrp || navMatch?.mrp || 0,
            imageUrl: resolveImageUrl(v.imageUrl) || imgs.frontViewUrl || "",
            purity: v.purity || "",
            size: v.size || "",
            sku: v.sku || "",
            status: v.status || "",
            stockQuantity: v.stockQuantity ?? 0,
            weight: v.weight || 0,
          };
        });
        setVariants(mapped);
        if (mapped.length) setSelectedVariant(mapped[0]);

        const src = rawProd || route.params?.product || null;
        if (src) {
          setProduct({
            // The route's productId is the source of truth — the passed-in
            // object can be a wishlist/list row whose `id` isn't the product
            // id (or is missing), which made Add to Cart fail with
            // "Product ID is required".
            id: String(productId ?? src.productId ?? src.id),
            name: src.name || src.productName || "",
            imageUrl: resolveImageUrl(src.imageUrl) || imgs.frontViewUrl || "",
            description: src.description || "",
            status: src.status || "",
            gstPercentage: parseFloat(src.gstPercentage) || 0,
            makingPercentage: parseFloat(src.makingPercentage) || 0,
          });
        }
        performanceMonitor.endMeasure('PgProductDetailsScreen');
      } catch (err) {
        // Falling back to route.params leaves variants empty, which makes
        // Buy Now/Add to Cart look "stuck" (they just show the "select a
        // variant" alert forever) — log why so that's traceable.
        logger.error('[PgProductDetailsScreen] Variant/product fetch failed:', err?.message, err?.data);
        const fb = route.params?.product;
        if (fb) {
          let imgUrl = resolveImageUrl(fb.imageUrl) || "";
          if (!imgUrl) {
            try {
              const r2 = await getProductImages(productId);
              imgUrl = r2?.frontViewUrl || "";
              const views = ALL_VIEWS.filter((v) => !!r2[v.key]);
              setAvailableViews(views);
              setProductImages(r2 || {});
            } catch (_) {}
          }
          setProduct({
            id: String(productId ?? fb.productId ?? fb.id),
            name: fb.productName || fb.name || "",
            imageUrl: imgUrl,
            description: fb.description || "",
            status: fb.status || "",
            gstPercentage: parseFloat(fb.gstPercentage) || 0,
            makingPercentage: parseFloat(fb.makingPercentage) || 0,
          });
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [productId]);

  // Similar Products — matches web's "Similar Products" strip. Fetched
  // separately (and fails soft) so a recommendations hiccup never blocks
  // the main product page from loading.
  useEffect(() => {
    let alive = true;
    getProductRecommendations(productId)
      // ₹0 / unpriced products are hidden from Similar Products too.
      .then((rec) => { if (alive) setSimilarProducts(withPrice(rec.similarProducts)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [productId]);

  // Product status (ACTIVE / INACTIVE). The details endpoint doesn't return
  // it, and the variant can still say ACTIVE with stock while the product is
  // switched off. Read it from the category product list — the same data the
  // Similar Products cards use — so a switched-off product can't be bought.
  const [productStatus, setProductStatus] = useState(null);
  useEffect(() => {
    setProductStatus(null);
  }, [productId]);
  useEffect(() => {
    const routeProduct = route.params?.product;
    const routeStatus = routeProduct?.productStatus || routeProduct?.status;
    if (isCardOutOfStock(routeStatus)) { setProductStatus(String(routeStatus)); return undefined; }
    const hints = [
      routeProduct?.categoryId,
      routeProduct?.subCategoryId,
      ...similarProducts.map((p) => p.subCategoryId),
    ].filter((c) => c != null && c !== "");
    if (!hints.length) return undefined;
    let alive = true;
    lookupProductStatus(productId, hints).then((status) => {
      if (alive && status) setProductStatus(status);
    });
    return () => { alive = false; };
  }, [productId, route.params, similarProducts]);

  // ── Pincode serviceability check ──
  const [pincode, setPincode] = useState("");
  const [pincodeResult, setPincodeResult] = useState(null); // { ok, text }
  const [checkingPincode, setCheckingPincode] = useState(false);

  const handleCheckPincode = async () => {
    const clean = pincode.replace(/\D/g, "");
    if (clean.length !== 6) {
      setPincodeResult({ ok: false, text: "Enter a valid 6-digit pincode." });
      return;
    }
    setCheckingPincode(true);
    setPincodeResult(null);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      const json = await res.json();
      const post = json?.[0]?.PostOffice?.[0];
      if (json?.[0]?.Status === "Success" && post) {
        setPincodeResult({
          ok: true,
          text: `Deliverable to ${post.District}, ${post.State} (${clean}) · Free Insured Delivery`,
        });
      } else {
        setPincodeResult({ ok: false, text: "Pincode not serviceable or invalid." });
      }
    } catch {
      setPincodeResult({ ok: false, text: "Could not check pincode right now." });
    } finally {
      setCheckingPincode(false);
    }
  };

  // ── Product Ratings & Reviews ──
  const [reviews, setReviews] = useState([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewStarFilter, setReviewStarFilter] = useState(null);

  const loadReviews = useCallback(async (starFilter = reviewStarFilter) => {
    if (!productId) return;
    setReviewsLoading(true);
    try {
      const res = await fetchProductRatings(productId, {
        ...(starFilter ? { rating: starFilter } : {}),
        page: 0,
        size: 5,
      });
      setReviews(Array.isArray(res?.content) ? res.content : []);
      setReviewsTotal(Number(res?.totalElements || 0));
    } catch {
      setReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  }, [productId, reviewStarFilter]);

  useEffect(() => {
    loadReviews(reviewStarFilter);
  }, [productId, reviewStarFilter]);

  const handleVoteReview = async (rev) => {
    if (!userId) {
      openGuestSheet();
      return;
    }
    const id = rev.id ?? rev.reviewId;
    if (!id) return;
    try {
      if (rev.currentUserVote === "HELPFUL") {
        await removeRatingVote(id);
      } else {
        await voteRating(id, "HELPFUL");
      }
      loadReviews(reviewStarFilter);
    } catch {}
  };

  const handleSimilarAddToCart = async (similar, variant) => {
    if (!userId) {
      // Don't replay the main product's pending action after this login.
      pendingActionRef.current = null;
      openGuestSheet();
      return;
    }
    if (!similar?.id || !variant?.id) return;
    setSimilarAddingId(String(similar.id));
    try {
      await addToCart(userId, similar.id, variant.id, 1);
      await refreshSimilarCart(); // card turns into the − qty + stepper
    } catch (e) {
      showCartActionError(e, navigation);
    } finally {
      setSimilarAddingId(null);
    }
  };

  const openGuestSheet = () => setShowGuestSheet(true);

  const switchView = setSelectedViewIdx;

  // How many units of the currently selected variant are already sitting in
  // the cart — checked on mount/variant-change so "Add to Cart" doesn't lie
  // about a variant the user has already added.
  const refreshCartQuantityForVariant = (cart, variantId) => {
    // selectedVariant.id is a string (.toString() at mapping time) but the
    // cart API returns productVariantId as a number — String() both sides
    // so the match isn't silently defeated by a strict-equality type mismatch.
    const match = cart?.itemsInCart?.find(
      (it) => String(it.productVariantId) === String(variantId)
    );
    setCartQuantity(match?.quantity || 0);
  };

  useEffect(() => {
    if (!userId || !selectedVariant?.id) {
      setCartQuantity(0);
      return;
    }
    let alive = true;
    getCart(userId)
      .then((cart) => { if (alive) refreshCartQuantityForVariant(cart, selectedVariant.id); })
      .catch(() => { if (alive) setCartQuantity(0); });
    return () => { alive = false; };
  }, [userId, selectedVariant?.id]);

  // Adds the selected variant, then switches the CTA into the quantity-stepper
  // state — no blocking alert, matching the web app's inline transition.
  const addSelectedVariantToCart = async () => {
    if (!selectedVariant?.id) {
      Alert.alert("Select Variant", "Please choose a variant first.");
      return false;
    }
    if (!userId) {
      pendingActionRef.current = "cart";
      openGuestSheet();
      return false;
    }
    setCartLoading(true);
    setCartMsg({ text: "", type: "" });
    try {
      await addToCart(userId, product?.id || productId, selectedVariant.id, 1);
      getCart(userId)
        .then((cart) => {
          dispatch(setCartCount(cart?.itemsInCart?.length || 0));
          refreshCartQuantityForVariant(cart, selectedVariant.id);
        })
        .catch(() => {});
      return true;
    } catch (e) {
      if (/complete your profile/i.test(e?.message || "")) {
        showCartActionError(e, navigation);
      } else {
        setCartMsg({
          text: e?.message || "Could not add to cart. Try again.",
          type: "error",
        });
        setTimeout(() => setCartMsg({ text: "", type: "" }), 4000);
      }
      return false;
    } finally {
      setCartLoading(false);
    }
  };

  const handleAddToCart = async () => {
    const ok = await addSelectedVariantToCart();
    if (ok) {
      setCartMsg({ text: "Added to cart", type: "success" });
      setTimeout(() => setCartMsg({ text: "", type: "" }), 2500);
    }
  };

  // Buy Now — adds this variant to the cart (if not already there), then
  // jumps straight to Checkout, skipping the Cart screen review step.
  // Order creation always works off the real server-side cart, so this
  // reuses the same add-to-cart + getCart round trip Cart screen itself
  // uses to build the exact params Checkout already expects.
  const handleBuyNow = async () => {
    if (!selectedVariant?.id) {
      Alert.alert("Select Variant", "Please choose a variant first.");
      return;
    }
    if (!userId) {
      pendingActionRef.current = "buyNow";
      openGuestSheet();
      return;
    }
    setBuyNowLoading(true);
    try {
      if (cartQuantity <= 0) {
        const ok = await addSelectedVariantToCart();
        if (!ok) return;
      }
      const cart = await getCart(userId);
      const cartItems = cart?.itemsInCart || [];
      if (!cartItems.length) {
        Alert.alert("Cart Empty", "Could not add this item. Please try again.");
        return;
      }
      navigation.navigate("PgCheckout", {
        cartTotal: cart?.totalPayableAmount || 0,
        cartItems,
      });
    } catch (e) {
      showCartActionError(e, navigation);
    } finally {
      setBuyNowLoading(false);
    }
  };

  // Resume whatever a guest was doing (Add to Cart / Buy Now) once they've
  // logged in via the sheet above.
  useEffect(() => {
    if (!userId || !pendingActionRef.current) return;
    const type = pendingActionRef.current;
    pendingActionRef.current = null;
    if (type === "cart") handleAddToCart();
    else if (type === "buyNow") handleBuyNow();
  }, [userId]);

  const handleGenerateModelPreview = async () => {
    if (!currentImageUrl) {
      Alert.alert("No Image", "No product image available to generate preview.");
      return;
    }

    setGeneratingPreview(true);
    setPreviewImageUrl(null);

    try {

      const result = await generateModelImage(currentImageUrl, 'MODEL');
      
      
      // API returns { success: true, message: "<url>" }
      const imageUrl = result?.message || result?.generatedImageUrl || result;
      
      if (imageUrl && typeof imageUrl === 'string' && imageUrl.startsWith('http')) {
        setPreviewImageUrl(imageUrl);
        setShowPreviewModal(true);
      } else {
        Alert.alert("Error", "Failed to generate preview. No image URL returned.");
      }
    } catch (error) {
      logger.error('[ProductDetails] Preview generation error:', error);
      Alert.alert(
        "Error",
        error?.message || "Failed to generate preview. Please try again.",
      );
    } finally {
      setGeneratingPreview(false);
    }
  };

  // ─── Loading skeleton ─────────────────────────────────────────────────────
  if (loading) {
    return (
      <PgLayout
        title="Product Details"
        showBack
        onBack={() => navigation.goBack()}
      >
        <PgLoader label="Loading product..." />
      </PgLayout>
    );
  }

  // ─── Not found ────────────────────────────────────────────────────────────
  if (!product) {
    return (
      <PgLayout
        title="Product Details"
        showBack
        onBack={() => navigation.goBack()}
      >
        <View style={s.empty}>
          <View style={s.emptyIcon}>
          <Ionicons name="diamond-outline" size={32} color={C.gold} />
          </View>
          <Text style={s.emptyTitle}>Product Not Found</Text>
          <Text style={s.emptySub}>This item may no longer be available.</Text>
          <TouchableOpacity accessibilityRole="button"
            style={s.emptyBtn}
            onPress={() => navigation.goBack()}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={15} color={pgTheme.colors.text} style={{ marginRight: 6 }} />
            <Text style={s.emptyBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </PgLayout>
    );
  }

  // ─── Derived values ───────────────────────────────────────────────────────
  const price = selectedVariant?.price || 0;
  const mrp = selectedVariant?.mrp || price;
  const discount = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const inStock =
    (selectedVariant?.stockQuantity ?? 0) > 0 &&
    !isCardOutOfStock(selectedVariant?.status) &&
    !isCardOutOfStock(productStatus);
  // Some price-breakdown responses return a total before the backend discount.
  // Preserve the displayed payable amount when the discount has yet to be subtracted.
  const breakupWaiver = Number(priceBreakup?.discountAmount) || 0;
  const breakupGross =
    (Number(priceBreakup?.variantPrice) || 0) +
    (Number(priceBreakup?.gstAmount) || 0) +
    (Number(priceBreakup?.makingAmount) || 0);
  const breakupTotal =
    breakupWaiver > 0 && Math.abs((Number(priceBreakup?.totalAmount) || 0) - breakupGross) < 1
      ? breakupGross - breakupWaiver
      : Number(priceBreakup?.totalAmount) || 0;
  // The shown price is before GST / making charges; say so when the
  // breakup total is higher, so ₹908 vs ₹966.14 isn't a surprise.
  const priceExclTaxes = breakupTotal > price + 0.5;

  const currentView = availableViews[selectedViewIdx];
  const metadata = [
    selectedVariant?.weight ? `${selectedVariant.weight} g` : null,
    formatPurity(selectedVariant?.purity),
  ].filter(Boolean).join(" · ");
  const currentImageUrl = currentView
    ? productImages[currentView.key]
    : selectedVariant?.imageUrl || "";
  const hasImages = availableViews.length > 0;
  const hasMultiple = availableViews.length > 1;

  // ─── Share — native OS share sheet (WhatsApp, copy link, etc. all handled
  // by the OS itself), matching the web app's "Share this product" action. ──
  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${product.name} on OXYGOLD.AI — ₹${fmt(price)}`,
      });
    } catch (err) {
    }
  };

  return (
    <PgLayout
      title="Product Details"
      showBack
      onBack={() => navigation.goBack()}
      hideBottomBar
    >
      <View style={s.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.scroll}
        >
        <FadeSlideIn key={product?.id || "product"}>
          {/* ──────────────── HERO ──────────────── */}
          <View style={[s.hero, { width: Math.min(width - pgTheme.layout.gutter * 2, 560) }]}>
            {/* Share — overlaid on the image instead of a separate row below the title */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Share product"
              style={s.shareOnImage}
              onPress={handleShare}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.8}
            >
              <Ionicons name="share-social-outline" size={20} color={pgTheme.colors.primary} />
            </TouchableOpacity>

            {/* Image */}
            {hasImages ? (
              <TouchableOpacity accessibilityRole="button"
                style={s.heroImageWrap}
                accessibilityLabel="Enlarge product image"
                onPress={() => setShowModal(true)}
                activeOpacity={0.95}
              >
                <ProductImage uri={currentImageUrl} style={StyleSheet.absoluteFill} priority="high" />
              </TouchableOpacity>
            ) : (
              <View style={s.coinFallback}>
                <Text style={s.coinWeight}>
                  {selectedVariant?.weight ? `${selectedVariant.weight}g` : "—"}
                </Text>
                <View style={s.coinLine} />
                <Text style={s.coinSub}>
                  {selectedVariant?.purity || product.name}
                </Text>
              </View>
            )}

            {/* Arrows */}
            {hasMultiple && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous image"
                style={[s.arrow, s.arrowLeft]}
                onPress={() =>
                  switchView(
                    (selectedViewIdx - 1 + availableViews.length) %
                      availableViews.length,
                  )
                }
                activeOpacity={0.75}
              >
                <Ionicons name="chevron-back" size={26} color={C.navy} />
              </TouchableOpacity>
            )}
            {hasMultiple && (
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next image"
                style={[s.arrow, s.arrowRight]}
                onPress={() =>
                  switchView((selectedViewIdx + 1) % availableViews.length)
                }
                activeOpacity={0.75}
              >
                <Ionicons name="chevron-forward" size={26} color={C.navy} />
              </TouchableOpacity>
            )}
          </View>

          {/* Dot indicators — below the image, not overlaid on it */}
          {hasMultiple && (
            <View style={s.dotBar}>
              {availableViews.map((v, i) => (
                <TouchableOpacity accessibilityRole="button"
                  key={v.key}
                  accessibilityLabel={`View ${v.label.toLowerCase()} image`}
                  accessibilityState={{ selected: i === selectedViewIdx }}
                  onPress={() => switchView(i)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                >
                  <View
                    style={[s.dot, i === selectedViewIdx && s.dotActive]}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* ──────────────── BODY ──────────────── */}
          <View style={s.body}>
            {/* Title, then price below it — full width, never squeezed
                into a corner regardless of title length. */}
            <View style={s.titleRow}>
              <Text accessibilityRole="header" style={s.name}>{formatProductName(product.name)}</Text>

              <View style={s.priceBlock}>
                <Text style={s.priceValue} numberOfLines={1} adjustsFontSizeToFit>₹{fmt(price)}</Text>
                {mrp > price && (
                  <View style={s.priceStrikeRow}>
                    <Text style={s.priceStrike} numberOfLines={1}>₹{fmt(mrp)}</Text>
                    <DiscountBadge percent={discount} />
                  </View>
                )}
              </View>
              {priceExclTaxes && (
                <Text style={s.taxNote}>
                  + GST{Number(priceBreakup?.makingAmount) > 0 ? " & making charges" : ""} · ₹{fmt(breakupTotal)} total
                </Text>
              )}
              {!!metadata && <Text style={s.productMetadata}>{metadata}</Text>}
            </View>

            {/* ── Trust Icons Strip ── */}
            <View style={s.trustGrid}>
              {TRUST_ICONS.map((t, i) => (
                <React.Fragment key={t.label}>
                  <View style={s.trustGridItem}>
                    <Ionicons name={t.icon} size={20} color={C.gold} />
                    <Text style={s.trustGridLabel}>{t.label}</Text>
                  </View>
                  {i < TRUST_ICONS.length - 1 && <View style={s.trustGridDivider} />}
                </React.Fragment>
              ))}
            </View>

            {/* ── Delivery note + Variant Selector ── */}
            <View style={s.deliveryVariantWrap}>
              <View style={s.freeDeliveryNoteRow}>
                <Ionicons name="cube-outline" size={14} color={C.green} />
                <Text style={s.freeDeliveryNote}>Free Delivery · Pan India</Text>
              </View>

              <View style={s.pincodeRow}>
                <TextInput
                  style={s.pincodeInput}
                  value={pincode}
                  onChangeText={(t) => setPincode(t.replace(/\D/g, "").slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="Enter 6-digit pincode"
                  placeholderTextColor={pgTheme.colors.textDisabled}
                />
                <TouchableOpacity
                  style={s.pincodeBtn}
                  onPress={handleCheckPincode}
                  disabled={checkingPincode}
                >
                  {checkingPincode ? (
                    <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} />
                  ) : (
                    <Text style={s.pincodeBtnText}>Check</Text>
                  )}
                </TouchableOpacity>
              </View>
              {pincodeResult && (
                <Text style={[s.pincodeStatus, { color: pincodeResult.ok ? C.green : pgTheme.colors.danger }]}>
                  {pincodeResult.text}
                </Text>
              )}

              {/* Variant Selector */}
              {variants.length > 1 && (
                <View style={s.variantInPrice}>
                  <Text style={s.variantInPriceLabel}>Select Weight / Variant</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={s.chipScroll}
                  >
                    {variants.map((v) => {
                      const active = selectedVariant?.id === v.id;
                      const vStock = (v.stockQuantity ?? 0) > 0;
                      return (
                        <TouchableOpacity accessibilityRole="button"
                          key={v.id}
                          style={[
                            s.chip,
                            active && s.chipActive,
                            !vStock && s.chipOos,
                          ]}
                          onPress={() => setSelectedVariant(v)}
                          activeOpacity={0.8}
                          disabled={!vStock}
                          accessibilityState={{ selected: active, disabled: !vStock }}
                        >
                          <Text
                            style={[s.chipWeight, active && s.chipWeightActive]}
                          >
                            {v.weight}g
                          </Text>
                          {v.purity ? (
                            <Text
                              style={[s.chipPurity, active && s.chipPurityActive]}
                            >
                              {v.purity}
                            </Text>
                          ) : null}
                          <Text
                            style={[s.chipPrice, active && s.chipPriceActive]}
                          >
                            ₹{fmt(v.price)}
                          </Text>
                          {!vStock && <Text style={s.chipOosText}>Sold Out</Text>}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* ── Variant Selector ── */}
            {variants.length === 0 && (
              <View style={s.card}>
                <SectionHeader title="Availability" />
                <Text style={s.noVariant}>
                  No variants available yet. Please check back later.
                </Text>
              </View>
            )}



            {/* ── Price Breakup — base price, GST, making charges, total ── */}
            {selectedVariant?.id && (
              <View style={[s.card, s.disclosureCard]}>
                {/* Collapsed by default: header shows the total; tap to see the breakup. */}
                <TouchableOpacity accessibilityRole="button"
                  accessibilityState={{ expanded: breakupExpanded }}
                  style={s.specDropdownBtn}
                  onPress={() => setBreakupExpanded((v) => !v)}
                  activeOpacity={0.7}
                >
                  <Text style={s.specDropdownTitle}>Price Breakup</Text>
                  <View style={s.specViewMoreWrap}>
                    {!breakupExpanded && priceBreakup && !priceBreakupLoading && (
                      <Text style={s.specViewMoreText}>₹{fmt(breakupTotal)}</Text>
                    )}
                    <Ionicons
                      name={breakupExpanded ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={C.gold}
                    />
                  </View>
                </TouchableOpacity>
                {!breakupExpanded ? null : priceBreakupLoading ? (
                  <View style={s.priceBreakupState}>
                    <ActivityIndicator size="small" color={C.gold} />
                    <Text style={s.priceBreakupStateText}>Updating price breakdown…</Text>
                  </View>
                ) : priceBreakupError ? (
                  <View style={s.priceBreakupState}>
                    <Text style={s.priceBreakupErrorText}>Price breakdown is temporarily unavailable.</Text>
                    <TouchableOpacity
                      onPress={retryPriceBreakup}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                    >
                      <Text style={s.priceBreakupRetry}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : priceBreakup ? (
                  <View style={s.specDropdownContent}>
                    <SpecRow
                      label="Variant Price"
                      value={`₹${fmt(priceBreakup.variantPrice)}`}
                    />
                    <SpecRow
                      label={`GST (${priceBreakup.gstPercentage ?? 0}%)`}
                      value={`₹${fmt(priceBreakup.gstAmount)}`}
                    />
                    {breakupWaiver > 0 && (
                      <SpecRow label="Discount" value={`-₹${fmt(breakupWaiver)}`} accent />
                    )}
                    {Number(priceBreakup.makingAmount) > 0 && (
                      <SpecRow
                        label={Number(priceBreakup.makingPercentage) > 0
                          ? `Making Charges (${priceBreakup.makingPercentage}%)`
                          : "Making Charges"}
                        value={`₹${fmt(priceBreakup.makingAmount)}`}
                      />
                    )}
                    <SpecRow
                      label="Total Amount"
                      value={`₹${fmt(breakupTotal)}`}
                      accent
                      last
                      total
                    />
                  </View>
                ) : null}
              </View>
            )}

            {/* ── Product Details · Review & Rating · Shipping & Returns (web tabs) ── */}
            <View style={[s.card, s.infoCard]}>
              <UnderlineTabs
                items={[
                  { key: "details", label: "Product Details" },
                  { key: "reviews", label: "Review & Rating", count: reviewsTotal || undefined },
                  { key: "shipping", label: "Shipping & Returns" },
                ]}
                value={infoTab}
                onChange={setInfoTab}
                lineColor="#C29B27" // website tab underline gold
                style={s.infoTabs}
              />

              {infoTab === "details" ? (
                <View style={s.infoBody}>
                  {selectedVariant ? (
                    <View>
                      {selectedVariant.weight ? (
                        <SpecRow label="Weight" value={`${selectedVariant.weight} g`} />
                      ) : null}
                      {selectedVariant.purity ? (
                        <SpecRow label="Purity" value={selectedVariant.purity} accent />
                      ) : null}
                      {/* Coins list their weight again as "size" ("5", "5 Gram"): shown once, as Weight. */}
                      {selectedVariant.size && parseFloat(selectedVariant.size) !== Number(selectedVariant.weight) ? (
                        <SpecRow label="Size" value={selectedVariant.size} />
                      ) : null}
                      {selectedVariant.sku ? <SpecRow label="SKU" value={selectedVariant.sku} /> : null}
                      <SpecRow
                        label="Availability"
                        value={inStock ? `In stock (${selectedVariant.stockQuantity} ${Number(selectedVariant.stockQuantity) === 1 ? "unit" : "units"})` : "Out of stock"}
                        last
                      />
                    </View>
                  ) : null}
                  {product.description ? (
                    <View style={s.infoDescription}>
                      <Text style={s.infoHeading}>Description</Text>
                      <Text style={s.desc}>{product.description}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {infoTab === "reviews" ? (
                <View style={s.infoBody}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
                    {[
                      { label: "All", val: null },
                      { label: "5 ★", val: 5 },
                      { label: "4 ★", val: 4 },
                      { label: "3 ★", val: 3 },
                    ].map((f) => {
                      const active = reviewStarFilter === f.val;
                      return (
                        <TouchableOpacity
                          key={String(f.label)}
                          onPress={() => setReviewStarFilter(f.val)}
                          style={[s.reviewFilterChip, active && s.reviewFilterChipActive]}
                        >
                          <Text style={[s.reviewFilterText, active && s.reviewFilterTextActive]}>{f.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  {reviewsLoading ? (
                    <ActivityIndicator size="small" color={pgTheme.colors.primary} style={{ marginVertical: 12 }} />
                  ) : reviews.length === 0 ? (
                    <Text style={{ fontSize: 13, color: pgTheme.colors.textMuted, paddingVertical: 8 }}>
                      No reviews yet for this selection.
                    </Text>
                  ) : (
                    reviews.map((rev, idx) => (
                      <View key={String(rev.id || rev.reviewId || idx)} style={[s.reviewCard, idx > 0 && s.reviewCardBorder]}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <View style={s.ratingBadge}>
                              <Text style={s.ratingBadgeText}>{rev.rating} ★</Text>
                            </View>
                            <Text style={s.reviewTitle} numberOfLines={1}>{rev.title || "Verified Review"}</Text>
                          </View>
                          {rev.verifiedPurchase && (
                            <Text style={s.verifiedTag}>Verified</Text>
                          )}
                        </View>
                        <Text style={s.reviewBody}>{rev.reviewText}</Text>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                          <Text style={s.reviewAuthor}>{rev.reviewerName || "Customer"}</Text>
                          <TouchableOpacity
                            style={s.helpfulBtn}
                            onPress={() => handleVoteReview(rev)}
                          >
                            <Ionicons
                              name={rev.currentUserVote === "HELPFUL" ? "thumbs-up" : "thumbs-up-outline"}
                              size={13}
                              color={pgTheme.colors.primary}
                            />
                            <Text style={s.helpfulText}>Helpful ({rev.helpfulCount ?? 0})</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              ) : null}

              {infoTab === "shipping" ? (
                <View style={[s.infoBody, s.shipList]}>
                  {SHIPPING_POINTS.map((item) => (
                    <View key={item.title} style={s.shipItem}>
                      <View style={s.shipIcon}>
                        <Ionicons name={item.icon} size={16} color={C.gold} />
                      </View>
                      <View style={s.shipText}>
                        <Text style={s.shipTitle}>{item.title}</Text>
                        <Text style={s.shipDesc}>{item.desc}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            <SimilarProducts
              products={similarProducts}
              onPress={openSimilarProduct}
              onAddToCart={handleSimilarAddToCart}
              addingId={similarAddingId}
              cartVariantIds={similarCartIds}
              cartQtyMap={similarQtyMap}
              onChangeQty={changeSimilarQty}
              qtyBusyVariant={similarBusyVariant}
              homeStyle
            />

            {/* ── AI Model Preview Button — hidden per request ── */}
            {SHOW_AI_MODEL_PREVIEW && hasImages && currentImageUrl && (
              <View style={s.card}>
                <SectionHeader title="AI Model Preview" />
                <Text style={s.previewDesc}>
                  Generate an AI model preview of this product
                </Text>
                
                <TouchableOpacity accessibilityRole="button"
                  style={[
                    s.previewBtn,
                    generatingPreview && s.previewBtnLoading,
                  ]}
                  onPress={handleGenerateModelPreview}
                  disabled={generatingPreview}
                  activeOpacity={0.8}
                >
                  {generatingPreview ? (
                    <>
                      <ActivityIndicator size="small" color={C.gold} />
                      <Text style={s.previewBtnText}>Generating Preview...</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="sparkles-outline" size={16} color={C.gold} style={{ marginRight: 2 }} />
                      <Text style={s.previewBtnText}>Generate AI Model Preview</Text>
                      <Ionicons name="arrow-forward" size={15} color={C.gold} />
                    </>
                  )}
                </TouchableOpacity>

                <View style={s.previewNoteRow}>
                  <Ionicons name="information-circle-outline" size={13} color={C.navyLight} />
                  <Text style={s.previewNote}>Preview how this product looks on a model</Text>
                </View>
              </View>
            )}



            {/* Cart message */}
            {cartMsg.text ? (
              <View
                style={[
                  s.cartMsg,
                  cartMsg.type === "error" ? s.cartMsgErr : s.cartMsgOk,
                ]}
              >
                <Ionicons
                  name={cartMsg.type === "error" ? "close-circle" : "checkmark-circle"}
                  size={14}
                  color={cartMsg.type === "error" ? pgTheme.colors.danger : pgTheme.colors.success}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    s.cartMsgText,
                    cartMsg.type === "error"
                      ? s.cartMsgErrText
                      : s.cartMsgOkText,
                  ]}
                >
                  {cartMsg.text}
                </Text>
                {cartMsg.type !== "error" && (
                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => navigation.navigate("PgCart")}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={s.viewCartLink}>View Cart</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null}
          </View>
        </FadeSlideIn>
        </ScrollView>

        {/* ──────────────── FOOTER ──────────────── */}
        <View style={[s.footer, { paddingBottom: pgTheme.space.md + insets.bottom }]}>
          <View style={s.footerPriceRow}>
            <Text style={s.footerLabel}>Price</Text>
            <Text style={s.footerPrice}>₹{fmt(price)}</Text>
          </View>
          {!inStock ? (
            <View style={s.outOfStockBtn}>
              <Text style={[s.cartBtnText, s.cartBtnTextDis]}>Out of Stock</Text>
            </View>
          ) : (
            <View style={s.footerActions}>
              {/* Buy Now on the left, Add to Cart on the right. */}
              <PgActionButton
                size="lg"
                faceStyle={s.actionFace}
                tone="checkout"
                icon="bag-handle"
                label="Buy Now"
                onPress={handleBuyNow}
                disabled={!selectedVariant || cartLoading}
                loading={buyNowLoading}
              />

              <PgActionButton
                size="lg"
                faceStyle={s.actionFace}
                variant="outline"
                icon={cartQuantity > 0 ? "checkmark-circle-outline" : "cart-outline"}
                label={cartQuantity > 0 ? `In Cart (${cartQuantity})` : "Add to Cart"}
                onPress={cartQuantity > 0 ? () => navigation.navigate("PgCart") : handleAddToCart}
                disabled={!selectedVariant || buyNowLoading}
                loading={cartLoading}
              />
            </View>
          )}
        </View>
      </View>

      {/* ──────────────── FULLSCREEN IMAGE MODAL ──────────────── */}
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={s.modal}>
          {/* Close */}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close"
            style={s.modalClose}
            onPress={() => setShowModal(false)}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={22} color={pgTheme.colors.onPrimary} />
          </TouchableOpacity>

          {/* Image with pinch-zoom via ScrollView */}
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            contentContainerStyle={[s.modalImgWrap, { minHeight: height }]}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            centerContent
          >
            <ProductImage uri={currentImageUrl} style={{ width, height: height * 0.72 }} />
          </ScrollView>

          {/* Bottom: view label + nav */}
          <View style={s.modalBar}>
            {hasMultiple ? (
              <>
                <TouchableOpacity accessibilityRole="button"
                  style={s.modalNavBtn}
                  onPress={() =>
                    switchView(
                      (selectedViewIdx - 1 + availableViews.length) %
                        availableViews.length,
                    )
                  }
                  activeOpacity={0.8}
                >
                  <Text style={s.modalNavText}>‹ Prev</Text>
                </TouchableOpacity>

                <View style={{ alignItems: "center" }}>
                  <Text style={s.modalViewLabel}>
                    {currentView?.label || ""} View
                  </Text>
                  <Text style={s.modalCounter}>
                    {selectedViewIdx + 1} / {availableViews.length}
                  </Text>
                </View>

                <TouchableOpacity accessibilityRole="button"
                  style={s.modalNavBtn}
                  onPress={() =>
                    switchView((selectedViewIdx + 1) % availableViews.length)
                  }
                  activeOpacity={0.8}
                >
                  <Text style={s.modalNavText}>Next ›</Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={s.modalViewLabel}>
                {currentView?.label || ""} View
              </Text>
            )}
          </View>
        </View>
      </Modal>

      {/* ──────────────── AI MODEL PREVIEW MODAL ──────────────── */}
      <Modal
        visible={showPreviewModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPreviewModal(false)}
      >
        <View style={s.modal}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close"
            style={s.modalClose}
            onPress={() => setShowPreviewModal(false)}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={22} color={pgTheme.colors.onPrimary} />
          </TouchableOpacity>

          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            contentContainerStyle={[s.modalImgWrap, { minHeight: height }]}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            centerContent
          >
            {previewImageUrl ? (
              <ProductImage uri={previewImageUrl} style={{ width, height: height * 0.72 }} />
            ) : (
              <ActivityIndicator size="large" color={C.gold} />
            )}
          </ScrollView>

          <View style={s.modalBar}>
            <View style={{ alignItems: "center", flex: 1 }}>
              <Text style={s.modalViewLabel}>AI Model Preview</Text>
              <Text style={s.modalCounter}>Generated with AI</Text>
            </View>
          </View>
        </View>
      </Modal>

      <GuestLoginSheet
        visible={showGuestSheet}
        onClose={() => {
          setShowGuestSheet(false);
          pendingActionRef.current = null;
        }}
        onSuccess={() => setShowGuestSheet(false)}
      />

    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: pgTheme.colors.page },
  scroll: { paddingTop: pgTheme.space.sm, paddingBottom: pgTheme.space.xl },

  hero: {
    alignSelf: "center",
    aspectRatio: 1.12,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  heroImageWrap: {
    position: "absolute",
    top: pgTheme.space.sm,
    left: pgTheme.space.sm,
    right: pgTheme.space.sm,
    bottom: pgTheme.space.sm,
  },

  arrow: {
    position: "absolute",
    top: "50%",
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: pgTheme.colors.translucentCard,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  arrowLeft: { left: 12 },
  arrowRight: { right: 12 },

  shareOnImage: {
    position: "absolute",
    top: pgTheme.space.sm,
    right: pgTheme.space.sm,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: pgTheme.colors.translucentCard,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },

  // Dots
  dotBar: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    marginTop: pgTheme.space.sm,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: pgTheme.colors.border,
  },
  dotActive: { width: 16, backgroundColor: C.gold },

  // Coin fallback
  coinFallback: {
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: C.goldLight,
    borderWidth: 2,
    borderColor: C.gold,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  coinWeight: {
    fontSize: pgTheme.type.heroLarge.fontSize,
    fontWeight: "600",
    color: C.gold,
    lineHeight: 36,
  },
  coinLine: {
    width: 44,
    height: 1,
    backgroundColor: pgTheme.colors.goldEdge,
    marginVertical: pgTheme.space.xs,
  },
  coinSub: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500", color: C.gold },

  // ── Body ─────────────────────────────────────────────────────────────────
  body: { width: "100%", maxWidth: 592, alignSelf: "center", paddingHorizontal: pgTheme.layout.gutter, paddingTop: pgTheme.space.lg },
  name: {
    fontSize: pgTheme.type.priceLarge.fontSize,
    fontWeight: "700",
    color: C.navy,
    lineHeight: 25,
    letterSpacing: -0.3,
    marginBottom: pgTheme.space.xs,
  },
  desc: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight, lineHeight: 21 },
  productMetadata: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, marginTop: pgTheme.space.xs },
  infoCard: { paddingTop: pgTheme.space.xs },
  infoTabs: { marginBottom: pgTheme.space.sm },
  infoBody: { paddingTop: pgTheme.space.xs },
  infoDescription: { marginTop: pgTheme.space.md, gap: 6 },
  infoHeading: { fontSize: 14, fontWeight: "600", color: C.navy },
  shipList: { gap: 10 },
  shipItem: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: pgTheme.colors.cardBorder,
  },
  shipIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.goldWash,
  },
  shipText: { flex: 1, gap: 3 },
  shipTitle: { fontSize: 14, fontWeight: "600", color: C.navy },
  shipDesc: { fontSize: 13, lineHeight: 18, color: C.navyLight },

  // ── Title + Price row ──────────────────────────────────────────────────────
  titleRow: {
    marginBottom: pgTheme.space.md,
  },
  priceBlock: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: pgTheme.space.sm,
    marginTop: pgTheme.space.xs,
  },
  priceValue: {
    fontSize: pgTheme.type.display.fontSize,
    fontWeight: "700",
    color: pgTheme.colors.checkoutCta,
    fontVariant: ["tabular-nums"],
    letterSpacing: -0.5,
  },
  taxNote: { marginTop: 2, fontSize: pgTheme.type.small.fontSize, color: C.navyLight },
  priceStrikeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: pgTheme.space.sm,
  },
  priceStrike: {
    fontSize: pgTheme.type.body.fontSize,
    color: pgTheme.colors.textMuted,
    textDecorationLine: "line-through",
    fontWeight: "500",
  },

  // ── Trust icons strip ──────────────────────────────────────────────────────
  trustGrid: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: pgTheme.colors.bgSubtle,
    borderRadius: pgTheme.radius.md,
    paddingVertical: pgTheme.space.md,
    marginBottom: pgTheme.space.md,
  },
  trustGridItem: { flex: 1, alignItems: "center", gap: 6, paddingHorizontal: pgTheme.space.xs },
  trustGridLabel: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "500",
    color: C.navyMid,
    textAlign: "center",
    lineHeight: 16,
  },
  trustGridDivider: { width: 1, height: 30, backgroundColor: C.divider },

  // ── Delivery note + variant selector ──────────────────────────────────────
  deliveryVariantWrap: { marginBottom: pgTheme.space.md },
  freeDeliveryNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  freeDeliveryNote: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.green },

  // Variant selector
  variantInPrice: {
    marginTop: pgTheme.space.lg,
    paddingTop: pgTheme.space.md,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  variantInPriceLabel: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: C.navyMid,
    marginBottom: pgTheme.space.sm,
  },

  // Total charges row

  // ── Card ─────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: C.card,
    borderRadius: pgTheme.radius.lg,
    padding: pgTheme.space.md,
    ...pgTheme.shadow.card,
    marginBottom: pgTheme.space.sm,
  },
  disclosureCard: { padding: 0, marginBottom: pgTheme.space.md },

  // ── Section Header ────────────────────────────────────────────────────────
  secHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    marginBottom: pgTheme.space.sm,
  },
  secTitle: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "700",
    color: C.navy,
  },

  // ── Similar Products — horizontal scroll, Flipkart-style ──
  // ── Compact Similar Product card — image + name + price only ──
  // ── Specifications Dropdown ───────────────────────────────────────────────
  specDropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: pgTheme.layout.touchTarget,
    padding: pgTheme.space.md,
    gap: pgTheme.space.sm,
  },
  specDropdownTitle: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "700",
    flexShrink: 1,
    color: C.navy,
  },
  specViewMoreWrap: { flexDirection: "row", alignItems: "center", gap: 3 },
  specViewMoreText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.navyMid },
  specDropdownContent: {
    padding: pgTheme.space.md,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  priceBreakupRetry: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.gold },
  priceBreakupState: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    padding: pgTheme.space.md,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  priceBreakupStateText: { flex: 1, fontSize: pgTheme.type.small.fontSize, color: C.navyLight },
  priceBreakupErrorText: { flex: 1, fontSize: pgTheme.type.small.fontSize, color: C.navyLight },

  // ── Variant Chips ─────────────────────────────────────────────────────────
  chipScroll: { paddingRight: pgTheme.space.xs, paddingTop: 2, paddingBottom: pgTheme.space.xs },
  chip: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
    marginRight: pgTheme.space.sm,
    alignItems: "center",
    minWidth: 70,
    backgroundColor: C.bg,
    overflow: "hidden",
  },
  chipActive: { borderColor: pgTheme.colors.primaryBorder, backgroundColor: pgTheme.colors.primaryTint },
  chipOos: { opacity: 0.45 },
  chipWeight: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.navy },
  chipWeightActive: { color: C.navy },
  chipPurity: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, marginTop: 1 },
  chipPurityActive: { color: C.gold },
  chipPrice: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "600",
    color: C.navyMid,
    marginTop: 3,
  },
  chipPriceActive: { color: C.navy },
  chipOosText: { fontSize: pgTheme.type.caption.fontSize, color: C.red, marginTop: 3, fontWeight: "600" },

  // ── Spec Rows ─────────────────────────────────────────────────────────────
  specRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: pgTheme.space.sm,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },
  specLast: { borderBottomWidth: 0, paddingBottom: 0 },
  specLabel: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight, flexShrink: 1 },
  specVal: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: C.navy,
    flex: 1,
    textAlign: "right",
  },
  specAccent: { color: C.gold },
  breakupTotalRow: { paddingVertical: pgTheme.space.sm },
  breakupTotalValue: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "700", fontVariant: ["tabular-nums"] },

  // ── Cart Message ──────────────────────────────────────────────────────────
  cartMsg: { flexDirection: "row", alignItems: "center", borderRadius: pgTheme.radius.md, padding: pgTheme.space.md, marginBottom: pgTheme.space.sm, borderWidth: 1 },
  cartMsgOk: { backgroundColor: pgTheme.colors.successTint, borderColor: pgTheme.colors.successTint },
  cartMsgErr: { backgroundColor: pgTheme.colors.dangerTint, borderColor: pgTheme.colors.dangerTint },
  cartMsgText: { flex: 1, fontSize: pgTheme.type.body.fontSize, fontWeight: "500" },
  cartMsgOkText: { color: C.green },
  cartMsgErrText: { color: C.red },
  viewCartLink: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.gold, marginLeft: pgTheme.space.sm },

  // ── AI Model Preview ──────────────────────────────────────────────────────
  previewDesc: {
    fontSize: pgTheme.type.small.fontSize,
    color: C.navyLight,
    marginBottom: 14,
    lineHeight: 18,
  },
  previewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: C.goldLight,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: pgTheme.radius.md,
    paddingVertical: 14,
    paddingHorizontal: pgTheme.space.lg,
  },
  previewBtnLoading: {
    opacity: 0.6,
  },
  previewBtnText: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "500",
    color: C.navy,
  },
  previewNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 10,
  },
  previewNote: {
    fontSize: pgTheme.type.caption.fontSize,
    color: C.navyLight,
  },

  // ── Footer ────────────────────────────────────────────────────────────────
  footer: {
    backgroundColor: pgTheme.colors.footerBg,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingBottom: pgTheme.space.md,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: -2 },
    elevation: 3,
  },
  footerPriceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: pgTheme.space.sm,
    paddingHorizontal: pgTheme.layout.gutter,
    paddingTop: pgTheme.space.sm,
  },
  footerLabel: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "500",
    color: C.navyLight,
    letterSpacing: 0.3,
  },
  footerPrice: {
    fontSize: pgTheme.type.priceLarge.fontSize,
    fontWeight: "700",
    color: pgTheme.colors.checkoutCta,
    letterSpacing: -0.5,
  },

  footerActions: {
    flexDirection: "row",
    paddingHorizontal: pgTheme.layout.gutter,
    paddingTop: pgTheme.space.sm,
    gap: pgTheme.space.sm,
  },
  actionFace: {
    minHeight: pgTheme.layout.cardActionHeight,
    borderRadius: 10,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  outOfStockBtn: {
    flexDirection: "row",
    backgroundColor: C.border,
    borderRadius: 10,
    height: 46,
    marginHorizontal: pgTheme.space.lg,
    marginTop: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  cartBtnText: {
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.onPrimary,
    letterSpacing: 0.2,
  },
  cartBtnTextDis: { color: C.navyLight },

  // ── Empty State ───────────────────────────────────────────────────────────
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 90,
    paddingHorizontal: 28,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.goldLight,
    borderWidth: 1,
    borderColor: C.goldMid,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: pgTheme.type.heading.fontSize,
    fontWeight: "500",
    color: C.navy,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.navyLight,
    textAlign: "center",
    marginBottom: 26,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: pgTheme.colors.buyNowBg,
    borderRadius: 10,
    paddingHorizontal: 28,
    minHeight: pgTheme.layout.buttonHeight,
    justifyContent: "center",
  },
  emptyBtnText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: pgTheme.colors.buyNowInk},

  // ── Fullscreen Modal ──────────────────────────────────────────────────────
  modal: {
    flex: 1,
    backgroundColor: pgTheme.colors.imageBackdrop,
    justifyContent: "center",
    alignItems: "center",
  },
  modalClose: {
    position: "absolute",
    top: 52,
    right: 18,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: pgTheme.colors.onDarkWash,
    borderWidth: 1,
    borderColor: pgTheme.colors.onDarkBorder,
    justifyContent: "center",
    alignItems: "center",
  },
  modalImgWrap: {
    justifyContent: "center",
    alignItems: "center",
  },
  modalBar: {
    position: "absolute",
    bottom: 38,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  modalNavBtn: {
    backgroundColor: pgTheme.colors.onDarkWash,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: pgTheme.colors.onDarkBorder,
  },
  modalNavText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary },
  modalViewLabel: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.translucentCard,
  },
  modalCounter: {
    fontSize: pgTheme.type.caption.fontSize,
    color: pgTheme.colors.onDarkText,
    marginTop: 2,
    textAlign: "center",
  },
  pincodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  pincodeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: pgTheme.colors.text,
    backgroundColor: pgTheme.colors.bg,
  },
  pincodeBtn: {
    backgroundColor: pgTheme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: pgTheme.radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  pincodeBtnText: { fontSize: 12, fontWeight: "700", color: pgTheme.colors.onPrimary },
  pincodeStatus: { fontSize: 12, fontWeight: "500", marginTop: 5 },
  reviewFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  reviewFilterChipActive: {
    backgroundColor: pgTheme.colors.primary,
    borderColor: pgTheme.colors.primary,
  },
  reviewFilterText: { fontSize: 12, fontWeight: "600", color: pgTheme.colors.textMuted },
  reviewFilterTextActive: { color: pgTheme.colors.onPrimary },
  reviewCard: { paddingVertical: 10, gap: 4 },
  reviewCardBorder: { borderTopWidth: 1, borderTopColor: pgTheme.colors.divider },
  ratingBadge: {
    backgroundColor: pgTheme.colors.success,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  ratingBadgeText: { fontSize: 11, fontWeight: "700", color: pgTheme.colors.onPrimary },
  reviewTitle: { fontSize: 13, fontWeight: "600", color: pgTheme.colors.text, flexShrink: 1 },
  verifiedTag: { fontSize: 11, fontWeight: "600", color: pgTheme.colors.success },
  reviewBody: { fontSize: 13, color: pgTheme.colors.textSecondary, lineHeight: 18 },
  reviewAuthor: { fontSize: 11, color: pgTheme.colors.textMuted },
  helpfulBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  helpfulText: { fontSize: 11, fontWeight: "600", color: pgTheme.colors.primary },
});

export default PgProductDetailsScreen;
