import { getProductVariants } from "../api/sharedCatalogReads";
import * as pgTheme from "../theme";
import React, { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Image,
  Animated,
  Platform,
  TextInput,
  BackHandler,
  RefreshControl,
  Alert,
  useWindowDimensions,
} from "react-native";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectUserId, selectAccessToken } from "../../store/authSlice";
import {
  incrementWishlistCount,
  decrementWishlistCount,
  setCartCount,
} from "../../store/cartSlice";
import LivePricesCard from "../components/LivePricesCard";
import CampaignSpotlightCard from "../components/CampaignSpotlightCard";
import useLiveMetalRates from "../hooks/useLiveMetalRates";
import ProductCard from "../components/ProductCard";
import FilterChips from "../components/FilterChips";
import useGridColumns from "../hooks/useGridColumns";
import { filterProducts, formatGrams, getHomeSearchProducts, getWeightOptions } from "../utils/productCardContent";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import ProductQuickViewSheet from "../components/ProductQuickViewSheet";
import HomeFooter from "../components/HomeFooter";
import LeadershipMarquee from "../components/LeadershipMarquee";
import { showCartActionError } from "../utils/cartErrors";
import useCartQuantities from "../hooks/useCartQuantities";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import { withPrice } from "../utils/productPrice";
import {
  getMainCategories,
  getSubCategories,
  getProducts,
  searchAllProducts,
  getCategoryImages,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  getUserAddresses,
  addToCart,
  getCart,
  fetchCampaigns,
} from "../api/physicalGoldApi";
import { performanceMonitor } from "../../utils/performanceMonitor";
import { keyExtractor } from "../../utils/flatListOptimizations";


const CELL_GAP = 12; // gap between product cards
const HOME_HEADER = pgTheme.colors.chromeSoft;

const BrandBanner = memo(({ onPress }) => {
  const { width } = useWindowDimensions();
  const portraitWidth = Math.min(220, (width - pgTheme.layout.gutter * 2) * 0.42);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.brandBanner, pressed && styles.brandBannerPressed]}
    >
      <View style={styles.brandText}>
        <Text style={styles.brandEyebrow}>24K GOLD · 999 SILVER</Text>
        <Text accessibilityRole="header" style={styles.brandTitle}>Pure Gold &amp; Silver</Text>
        <Text style={styles.brandSub}>Delivered home · fully insured</Text>
        <View style={styles.brandBtn}>
          <Text style={styles.brandBtnText}>Shop Now</Text>
          <Ionicons name="arrow-forward" size={13} color={pgTheme.colors.goldInk} />
        </View>
      </View>

      <Image
        source={require("../../../assets/founders-hero.png")}
        style={[styles.brandPortrait, { width: portraitWidth, height: portraitWidth * (426 / 521) }]}
        resizeMode="contain"
        fadeDuration={0}
      />
    </Pressable>
  );
});

// ─── Design Tokens — Physical Gold palette (matches oxygold web app) ──
const C = {
  bg: pgTheme.colors.bg,
  bgCard: pgTheme.colors.bg,
  bgElevated: pgTheme.colors.bg,
  bgGlass: pgTheme.colors.translucentCard,
  gold: pgTheme.colors.primary,
  goldBright: pgTheme.colors.primaryLight,
  goldSoft: pgTheme.colors.primary,
  goldMuted: pgTheme.colors.goldWash,
  goldBorder: pgTheme.colors.goldEdge,
  goldText: pgTheme.colors.primary,
  white: pgTheme.colors.bg,
  textPrimary: pgTheme.colors.text,
  textSecondary: pgTheme.colors.textMuted,
  textMuted: pgTheme.colors.textDisabled,
  green: pgTheme.colors.successDark,
  greenBg: pgTheme.colors.successTint,
  red: pgTheme.colors.danger,
  border: pgTheme.colors.border,
  borderStrong: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
  shadowGold: pgTheme.colors.goldWash,
  shadowDark: pgTheme.colors.goldWash,
  shimmer: pgTheme.colors.bgSubtle,
};

const Placeholder = ({ width, height, borderRadius = 8, style }) => (
  <View style={[{ width, height, borderRadius, backgroundColor: C.shimmer }, style]} />
);

// ─── Global image cache (persists across renders) ─────────────────────────────
const IMAGE_CACHE = {};

// Extract image URL from category/subcat data without API call
const extractDirectImageUrl = (item) =>
  resolveImageUrl(item?.imageUrl || item?.image || item?.categoryImage);

// ─── Shimmer ──────────────────────────────────────────────────────────────────
const ShimmerBox = memo(({ width, height, borderRadius = 8, style }) => {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true, isInteraction: false,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true, isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const opacity = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.06, 0.2],
  });
  return (
    <View style={[{ width, height }, style]}>
      <Animated.View
        style={{ flex: 1, borderRadius, backgroundColor: C.goldText, opacity }}
      />
    </View>
  );
});

// ─── Lazy Image — shows shimmer until loaded, then fades in ───────────────────
const LazyImage = memo(
  ({ uri, style, resizeMode = "cover", fallbackText = "G" }) => {
    const [loaded, setLoaded] = useState(false);
    const [errored, setErrored] = useState(false);
    const fade = useRef(new Animated.Value(0)).current;

    const onLoad = useCallback(() => {
      setLoaded(true);
      Animated.timing(fade, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true, isInteraction: false,
      }).start();
    }, [fade]);

    const onError = useCallback(() => {
      setErrored(true);
    }, []);

    // No image at all, or the real one failed to load — an in-app icon,
    // not a placeholder fetched from an external service (via.placeholder.com
    // has been unreliable, leaving these blank whenever it's unreachable).
    if (!uri || errored) {
      return (
        <View style={[style, styles.categoryImgFallback]}>
          <Ionicons name="diamond-outline" size={26} color={pgTheme.colors.brandGold} />
        </View>
      );
    }

    return (
      <View style={[style, { overflow: "hidden", backgroundColor: C.shimmer }]}>
        {!loaded && (
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: C.shimmer }]}
          />
        )}
        <Animated.Image
          source={{ uri, cache: "force-cache" }}
          style={[style, { opacity: fade }]}
          resizeMode={resizeMode}
          onLoad={onLoad}
          onError={onError}
          fadeDuration={0}
        />
      </View>
    );
  },
);

// ─── Section Header ───────────────────────────────────────────────────────────
const SectionHeader = memo(({ title, eyebrow, count, onViewAll, onBack, showBack, titleStyle, linkColor = C.gold }) => (
  <View style={styles.sectionHeader}>
    <View style={{ flex: 1 }}>
    {!!eyebrow && <Text style={styles.sectionEyebrow}>{eyebrow}</Text>}
    <View style={styles.sectionTitleRow}>
      {showBack && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous"
          onPress={onBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-back" size={18} color={C.textPrimary} />
        </TouchableOpacity>
      )}
      <Text accessibilityRole="header" style={[styles.sectionTitle, titleStyle]}>{title}</Text>
      {count != null && count > 0 && (
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{count}</Text>
        </View>
      )}
    </View>
    </View>
    {onViewAll && (
      <TouchableOpacity accessibilityRole="button"
        onPress={onViewAll}
        style={styles.viewAllBtn}
        activeOpacity={0.6}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={[styles.viewAllText, { color: linkColor }]}>View all</Text>
        <Ionicons name="chevron-forward" size={14} color={linkColor} />
      </TouchableOpacity>
    )}
  </View>
));

// "2 mins ago" / "3 hrs ago" style relative time, for the last real price move.

// ─── Main Component ───────────────────────────────────────────────────────────
const PgHomeScreen = ({ navigation, route }) => {
  const isHomeRoute = route?.name === "PgHome";
  const productColumns = useGridColumns(); // 2 phones · 3 small tablets · 4 large tablets
  const productCell = { width: `${100 / productColumns}%` };
  // Separate little cards with a small, even gap (CELL_GAP) between them.
  const joinedCell = () => ({ width: `${100 / productColumns}%`, paddingHorizontal: CELL_GAP / 2, paddingBottom: 18 });
  const { bottom } = useSafeAreaInsets();
  // Opened as the separate "PgCategory" screen (a category's products) when a
  // category is passed in — own screen, so the header back arrow, Android
  // back and the iOS swipe-back all return to Home.
  const routeCategory = route?.params?.category || null;
  const isCategoryScreen = !!routeCategory;
  const userId = useSelector(selectUserId);
  const accessToken = useSelector(selectAccessToken);
  const dispatch = useDispatch();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState({
    categories: true,
    products: isCategoryScreen,
  });
  const [viewMode, setViewMode] = useState(isCategoryScreen ? "products" : "categories");
  const [featuredCampaign, setFeaturedCampaign] = useState(null);

  useEffect(() => {
    if (!isHomeRoute) return;
    let alive = true;
    fetchCampaigns(0, 6)
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res?.content) ? res.content : [];
        const pick =
          list.find((c) => String(c.displayStatus || c.status).toUpperCase() === "ACTIVE") ||
          list.find((c) => String(c.displayStatus || c.status).toUpperCase() === "UPCOMING") ||
          list[0] ||
          null;
        setFeaturedCampaign(pick);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [isHomeRoute]);
  const [activeCategory, setActiveCategory] = useState(routeCategory?.id ?? null);
  const [activeCategoryName, setActiveCategoryName] = useState(routeCategory?.name || "");

  // ── Image maps — keyed by id → url ────────────────────────────────────────
  const [categoryImages, setCategoryImages] = useState({});
  const [categoriesError, setCategoriesError] = useState(false);

  // We track which IDs are currently being fetched so we don't double-fetch
  const fetchingRef = useRef(new Set());
  const variantCache = useRef({});

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const searchTerm = searchQuery.trim();
  const isSearchActive = searchTerm.length > 0;
  const [homeSearchOpen, setHomeSearchOpen] = useState(false);
  const [searchResponse, setSearchResponse] = useState(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [allProductsCache, setAllProductsCache] = useState([]);
  const searchInputRef = useRef(null);

  // Wishlist
  const [wishlistMap, setWishlistMap] = useState({});
  const [wishlistLoading, setWishlistLoading] = useState({});
  const [wishlistToast, setWishlistToast] = useState({
    visible: false,
    text: "",
    added: true,
  });
  const toastTimeoutRef = useRef(null);

  // Cart — which variants are already in the cart, for the product cards'
  // Add to Cart / In Cart button state
  const {
    cartQtyMap,
    cartVariantIds,
    refreshCart,
    clearCart,
    changeCartQty,
    cartBusyVariant,
  } = useCartQuantities(userId);
  const [cartLoadingId, setCartLoadingId] = useState(null);

  // Gold Products / Silver Products — two separate sections below
  // Categories, each pulling that metal's real products.
  const [goldProducts, setGoldProducts] = useState([]);
  const [silverProducts, setSilverProducts] = useState([]);
  const [metalProductsLoading, setMetalProductsLoading] = useState(false);
  // Home "All Products" filters
  const [homeMetal, setHomeMetal] = useState("all");
  const [homeWeight, setHomeWeight] = useState(null);

  const { goldRate, gold22kRate, silverRate, ratesUpdatedAt, ratesUnavailable, refreshRates } =
    useLiveMetalRates(isCategoryScreen);
  const openAllRates = useCallback(() => navigation.navigate("PgAllRates"), [navigation]);

  // Pull-to-refresh
  const [refreshing, setRefreshing] = useState(false);

  // Delivery location — shown up top like Amazon/Swiggy, reuses whichever
  // saved address the Cart/Checkout screens treat as the default (first one
  // with lat/long, else the first saved address) so it always agrees with
  // what delivery fees are actually computed against.
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const [addressLoading, setAddressLoading] = useState(true);

  const scrollViewRef = useRef(null);
  const productsOffset = useRef(0); // "Shop Now" scrolls to All Products
  // True once the banner band has scrolled up under the search bar — the bar
  // then lifts off the content with a soft shadow.
  const [topBarRaised, setTopBarRaised] = useState(false);
  const topBarRaisedRef = useRef(false);

  const handleScroll = useCallback((e) => {
    const raised = e.nativeEvent.contentOffset.y > 4;
    if (raised !== topBarRaisedRef.current) {
      topBarRaisedRef.current = raised;
      setTopBarRaised(raised);
    }
  }, []);

  // ── Toast ──────────────────────────────────────────────────────────────────
  const showToast = useCallback((text, added) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setWishlistToast({ visible: true, text, added, kind: "wishlist" });
    toastTimeoutRef.current = setTimeout(
      () => setWishlistToast({ visible: false, text: "", added: true }),
      2500,
    );
  }, []);
  // Simple notice at the top: "Item added to cart".
  const showCartToast = useCallback(() => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setWishlistToast({ visible: true, text: "Item added to cart", added: true, kind: "cart" });
    toastTimeoutRef.current = setTimeout(
      () => setWishlistToast({ visible: false, text: "", added: true }),
      2500,
    );
  }, []);

  useEffect(
    () => () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    },
    [],
  );

  // ── Initial load ──────────────────────────────────────────────────────────
  // Guests can browse Home too — categories/products/rates all work without
  // a userId (guest read key). Login is only required for cart/wishlist/
  // checkout actions, gated at the point each of those is used.
  useEffect(() => {
    performanceMonitor.startMeasure("PgHomeScreen");
    fetchCategories();
  }, [userId]);

  // ── Gold Products / Silver Products — two separate sections below
  // Categories, each pulling that metal's real products. ──
  useEffect(() => {
    if (!categories.length) return;
    let alive = true;
    const goldCat = categories.find((c) => detectMetal(c?.name) === "gold");
    const silverCat = categories.find((c) => detectMetal(c?.name) === "silver");
    setMetalProductsLoading(true);
    Promise.allSettled([
      goldCat ? fetchProductsForCategory(goldCat.id) : Promise.resolve([]),
      silverCat ? fetchProductsForCategory(silverCat.id) : Promise.resolve([]),
    ])
      .then(([goldRes, silverRes]) => {
        if (!alive) return;
        // ₹0 / unpriced products are hidden everywhere on Home. Home now
        // shows every priced product (filterable by metal and weight).
        setGoldProducts(goldRes.status === "fulfilled" ? withPrice(goldRes.value) : []);
        setSilverProducts(silverRes.status === "fulfilled" ? withPrice(silverRes.value) : []);
      })
      .finally(() => { if (alive) setMetalProductsLoading(false); });
    return () => { alive = false; };
  }, [categories]);

  useFocusEffect(
    useCallback(() => {
      // Wishlist/addresses/cart are per-account — a guest just sees empty
      // state for these instead of being bounced to Login.
      if (!userId) {
        setWishlistMap({});
        setDeliveryAddress(null);
        setAddressLoading(false);
        clearCart();
        return;
      }

      getWishlist(userId)
        .then((items) => {
          const map = {};
          items.forEach((w) => {
            const pid = String(w.productId || w.product?.id);
            if (pid) map[pid] = w.id || w.wishlistId;
          });
          setWishlistMap(map);
        })
        .catch(() => {});

      getUserAddresses(userId)
        .then((list) => {
          const addresses = Array.isArray(list) ? list : [];
          const preferred =
            addresses.find((a) => a.latitude && a.longitude) ||
            addresses[0] ||
            null;
          setDeliveryAddress(preferred);
        })
        .catch(() => setDeliveryAddress(null))
        .finally(() => setAddressLoading(false));

      refreshCart();
    }, [userId, navigation]),
  );

  // ── Guest gate — Add to Cart / Buy Now / Wishlist all need an account.
  // A guest gets a half-screen login sheet instead of being bounced to a
  // full Login screen; whatever they were doing resumes automatically once
  // they're logged in. ──
  const [showGuestSheet, setShowGuestSheet] = useState(false);
  const pendingActionRef = useRef(null);

  const requireAuth = useCallback((type, product, variant) => {
    pendingActionRef.current = { type, product, variant };
    setShowGuestSheet(true);
  }, []);

  // ── Add to Cart from a product card — always adds that card's resolved
  // default variant; if already in cart, jumps straight to Cart instead. ──
  const handleCardAddToCart = useCallback(
    async (product, variant) => {
      if (!userId) {
        requireAuth("cart", product, variant);
        return;
      }
      const variantId = variant?.id;
      const pid = String(product?.id);
      if (cartVariantIds.has(String(variantId))) {
        navigation.navigate("PgCart");
        return;
      }
      if (!product?.id || !variantId) return;
      setCartLoadingId(pid);
      try {
        await addToCart(userId, product.id, variantId, 1);
        await refreshCart(); // card turns into the − qty + stepper
        showCartToast();
      } catch (e) {
        showCartActionError(e, navigation);
      } finally {
        setCartLoadingId(null);
      }
    },
    [userId, cartVariantIds, dispatch, navigation, requireAuth, refreshCart, showCartToast],
  );

  // ── Buy Now from a product card — adds the card's resolved default
  // variant to the cart (if not already there) then jumps straight to
  // Checkout, same as the Buy Now button on Product Details. ──
  const [buyNowLoadingId, setBuyNowLoadingId] = useState(null);
  const handleCardBuyNow = useCallback(
    async (product, variant) => {
      const variantId = variant?.id;
      if (!product?.id || !variantId) return;
      if (!userId) {
        requireAuth("buyNow", product, variant);
        return;
      }
      setBuyNowLoadingId(String(product.id));
      try {
        if (!cartVariantIds.has(String(variantId))) {
          await addToCart(userId, product.id, variantId, 1);
          refreshCart();
        }
        const cart = await getCart(userId);
        const cartItems = cart?.itemsInCart || [];
        if (!cartItems.length) {
          Alert.alert("Cart Empty", "Could not add this item. Please try again.");
          return;
        }
        dispatch(setCartCount(cart?.totalItemsInCart || cartItems.length));
        navigation.navigate("PgCheckout", {
          cartTotal: cart?.totalPayableAmount || 0,
          cartItems,
        });
      } catch (e) {
        showCartActionError(e, navigation);
      } finally {
        setBuyNowLoadingId(null);
      }
    },
    [userId, cartVariantIds, dispatch, navigation, requireAuth, refreshCart],
  );

  // ── Fetch categories ──────────────────────────────────────────────────────
  // Works for guests too — getMainCategories falls back to the guest read
  // key when there's no userId.
  const fetchCategories = async () => {
    try {
      setLoading((p) => ({ ...p, categories: true }));
      const data = await getMainCategories(userId);
      setCategories(data || []);
      setCategoriesError(false);
      performanceMonitor.endMeasure("PgHomeScreen");
    } catch (_) {
      setCategoriesError(true);
    } finally {
      setLoading((p) => ({ ...p, categories: false }));
    }
  };

  // /search/products embeds each product's first variant — price, mrp,
  // stockQuantity, sku — right on the result, so cards get offer badges
  // without a separate per-card fetch.
  const fetchProductsViaSearch = async (categoryId) => {
    try {
      const res = await searchAllProducts({
        categoryId,
        productType: "PHYSICAL",
        sortBy: "NEWEST",
        pageSize: 12,
      });
      return res?.results || [];
    } catch (_) {
      return [];
    }
  };

  // Fetches a category's products, trying /search/products first (against
  // the category itself, then each sub-category — products are often tagged
  // on sub-categories, not the parent Gold/Silver id), falling back to the
  // older getProducts/getSubCategories chain only if search comes up empty.
  const fetchProductsForCategory = async (categoryId) => {
    const viaSearch = await fetchProductsViaSearch(categoryId);
    if (viaSearch.length) return viaSearch;

    const subsForSearch = await getSubCategories(categoryId).catch(() => []);
    if (subsForSearch?.length) {
      const subResults = await Promise.allSettled(
        subsForSearch.map((s) => fetchProductsViaSearch(s.id)),
      );
      const merged = [];
      const seen = new Set();
      subResults.forEach((r) => {
        if (r.status !== "fulfilled") return;
        r.value.forEach((p) => {
          if (p?.id && !seen.has(p.id)) {
            seen.add(p.id);
            merged.push(p);
          }
        });
      });
      if (merged.length) return merged;
    }

    const data = await getProducts(categoryId);
    let items = data?.items || data || [];
    if (!items.length) {
      const subs = await getSubCategories(categoryId).catch(() => []);
      if (subs?.length) {
        const results = await Promise.allSettled(
          subs.map((s) => getProducts(s.id)),
        );
        const merged = [];
        const seen = new Set();
        results.forEach((r) => {
          if (r.status !== "fulfilled") return;
          const subItems = r.value?.items || r.value || [];
          subItems.forEach((p) => {
            if (p?.id && !seen.has(p.id)) {
              seen.add(p.id);
              merged.push(p);
            }
          });
        });
        items = merged;
      }
    }
    return items;
  };

  // Some categories have products tagged directly on them; others only have
  // products tagged on their (hidden) sub-categories. Try the category itself
  // first, and if that comes back empty, silently pull products from every
  // sub-category underneath it and merge — the user never sees a sub-category screen.
  const fetchProductsData = async (categoryId) => {
    try {
      setLoading((p) => ({ ...p, products: true }));
      setProducts([]);

      const data = await getProducts(categoryId);
      let items = data?.items || data || [];

      if (!items.length) {
        const subs = await getSubCategories(categoryId).catch(() => []);
        if (subs?.length) {
          const results = await Promise.allSettled(
            subs.map((s) => getProducts(s.id)),
          );
          const merged = [];
          const seen = new Set();
          results.forEach((r) => {
            if (r.status !== "fulfilled") return;
            const subItems = r.value?.items || r.value || [];
            subItems.forEach((p) => {
              if (p?.id && !seen.has(p.id)) {
                seen.add(p.id);
                merged.push(p);
              }
            });
          });
          items = merged;
        }
      }

      setAllProductsCache((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev, ...items.filter((p) => !ids.has(p.id))];
      });

      setProducts(withPrice(items)); // hide ₹0 / unpriced products
    } catch (_) {
    } finally {
      setLoading((p) => ({ ...p, products: false }));
    }
  };

  // ── Pull-to-refresh — reloads live rates plus whatever the current view shows ──
  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshRates(),
        viewMode === "products" && activeCategory
          ? fetchProductsData(activeCategory)
          : fetchCategories(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  // ── Navigation helpers ─────────────────────────────────────────────────────
  // Categories jump straight to Products now — the Sub-Categories screen is skipped.
  const detectMetal = (name) => {
    const n = (name || "").toLowerCase();
    if (n.includes("gold")) return "gold";
    if (n.includes("silver")) return "silver";
    return null;
  };

  // Tapping a category (or a sub-category, cross-sell "View All", search
  // category) opens its own screen.
  const handleCategoryPress = (cat) => {
    if (!cat?.id) return;
    navigation.push("PgCategory", { category: { id: cat.id, name: cat.name || "" } });
  };

  // Loads a category's products into this screen (used by PgCategory).
  const showCategory = (cat) => {
    setActiveCategory(cat.id);
    setActiveCategoryName(cat.name || "");
    setViewMode("products");
    fetchProductsData(cat.id);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleBackToCategories = () => {
    if (isCategoryScreen) {
      navigation.goBack();
      return;
    }
    setViewMode("categories");
    setActiveCategory(null);
    setActiveCategoryName("");
    setProducts([]);
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  // PgCategory: load products straight away. A category page shows only its
  // own products (the "Explore <other metal>" strip with a second "View all"
  // was removed — it confused customers).
  const categoryLoadedRef = useRef(false);
  useEffect(() => {
    if (!isCategoryScreen || categoryLoadedRef.current) return;
    categoryLoadedRef.current = true;
    fetchProductsData(routeCategory.id);
  }, []);

  // ── Home "All Products": metal + weight filters from real product data ──
  const homeItems = useMemo(() => [
    ...goldProducts.map((product) => ({ product, metal: "gold" })),
    ...silverProducts.map((product) => ({ product, metal: "silver" })),
  ], [goldProducts, silverProducts]);
  const metalOptions = useMemo(() => [
    { key: "all", label: "All" },
    ...(goldProducts.length ? [{ key: "gold", label: "Gold" }] : []),
    ...(silverProducts.length ? [{ key: "silver", label: "Silver" }] : []),
  ], [goldProducts.length, silverProducts.length]);
  const weightValues = useMemo(
    () => getWeightOptions(filterProducts(homeItems, homeMetal, null)),
    [homeItems, homeMetal],
  );
  // A weight that doesn't exist for the chosen metal falls back to "Any".
  const activeWeight = weightValues.includes(homeWeight) ? homeWeight : null;
  const weightOptions = useMemo(() => [
    { key: "any", label: "Any weight" },
    ...weightValues.map((g) => ({ key: g, label: formatGrams(g) })),
  ], [weightValues]);
  const visibleHomeItems = useMemo(
    () => filterProducts(homeItems, homeMetal, activeWeight),
    [homeItems, homeMetal, activeWeight],
  );
  const onSelectMetal = useCallback((key) => setHomeMetal(key), []);
  const onSelectWeight = useCallback((key) => setHomeWeight(key === "any" ? null : key), []);


  const shopCategories = categories.filter((category) => category?.id);

  // ── Hardware back ──────────────────────────────────────────────────────────
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!navigation.isFocused()) return false;
      if (homeSearchOpen || isSearchActive) {
        clearSearch();
        return true;
      }
      if (viewMode === "products") {
        handleBackToCategories();
        return true;
      }
      return false;
    });
    return () => h.remove();
  }, [navigation, viewMode, homeSearchOpen, isSearchActive]);

  // ── OPTIMIZED image loading ────────────────────────────────────────────────
  // Strategy:
  //  1. If the item already has an imageUrl field → use it immediately, no API call
  //  2. Otherwise check global IMAGE_CACHE
  //  3. Only then fire an API call, and guard with fetchingRef so we don't double-fetch
  //  4. Batch-update state once per effect run via a local accumulator
  //  5. Use Promise.allSettled instead of Promise.all to prevent one failure from blocking others

  const loadImagesForList = useCallback((items, setImageMap) => {
    if (!items?.length) return;

    const toFetch = [];
    const immediate = {};

    items.forEach((item) => {
      if (!item?.id) return;
      const id = String(item.id);
      const url = extractDirectImageUrl(item);

      if (url) {
        IMAGE_CACHE[id] = url;
        immediate[id] = url;
      } else if (IMAGE_CACHE[id]) {
        immediate[id] = IMAGE_CACHE[id];
      } else if (!fetchingRef.current.has(id)) {
        toFetch.push(item);
        fetchingRef.current.add(id);
      }
    });

    // Apply everything we already have in one synchronous setState call
    if (Object.keys(immediate).length) {
      setImageMap((prev) => ({ ...prev, ...immediate }));
    }

    // Fetch missing ones — fire all requests in parallel, then batch-update state
    if (!toFetch.length) return;

    // Use Promise.allSettled to handle failures gracefully
    const promises = toFetch.map((item) =>
      getCategoryImages(item.id)
        .then((imgObj) => {
          // null (not an external placeholder URL) — LazyImage renders its
          // own in-app icon fallback when there's genuinely no image.
          const url = imgObj?.frontViewUrl || null;
          IMAGE_CACHE[String(item.id)] = url;
          return { id: String(item.id), url, success: true };
        })
        .catch(() => {
          IMAGE_CACHE[String(item.id)] = null;
          return { id: String(item.id), url: null, success: false };
        })
        .finally(() => fetchingRef.current.delete(String(item.id))),
    );

    // Batch all resolved URLs into a single setState
    Promise.allSettled(promises).then((results) => {
      const batch = {};
      results.forEach((result) => {
        if (result.status === "fulfilled" && result.value) {
          const { id, url } = result.value;
          batch[id] = url;
        }
      });
      if (Object.keys(batch).length) {
        setImageMap((prev) => ({ ...prev, ...batch }));
      }
    });
  }, []);

  useEffect(() => {
    loadImagesForList(categories, setCategoryImages);
  }, [categories]);

  // ── Search ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!searchTerm) return;
    let active = true;
    const timeout = setTimeout(async () => {
      try {
        const response = await searchAllProducts({ q: searchTerm });
        if (active) setSearchResponse({ term: searchTerm, products: response.results, failed: false });
      } catch {
        if (active) setSearchResponse({ term: searchTerm, products: [], failed: true });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [searchTerm, searchAttempt]);

  const handleSearchChange = (text) => {
    if (text.trim() !== searchTerm) {
      setSearchResponse(null);
      if (text.trim()) scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    }
    setSearchQuery(text);
  };

  const retrySearch = () => {
    setSearchResponse(null);
    setSearchAttempt((attempt) => attempt + 1);
  };

  const clearSearch = () => {
    handleSearchChange("");
    setHomeSearchOpen(false);
    searchInputRef.current?.blur();
  };

  // ── Wishlist ───────────────────────────────────────────────────────────────
  const handleWishlistToggle = useCallback(
    async (item) => {
      if (!userId) {
        requireAuth("wishlist", item, null);
        return;
      }
      const pid = String(item?.id);
      if (wishlistLoading[pid]) return;
      setWishlistLoading((p) => ({ ...p, [pid]: true }));
      try {
        if (wishlistMap[pid]) {
          await removeFromWishlist(wishlistMap[pid]);
          setWishlistMap((p) => {
            const n = { ...p };
            delete n[pid];
            return n;
          });
          dispatch(decrementWishlistCount());
          showToast("Removed from wishlist", false);
        } else {
          let v = variantCache.current[pid];
          if (!v) {
            const r = await getProductVariants(item.id);
            const inner = r?.data || r;
            const list =
              inner?.listVariantResponse ||
              inner?.variants ||
              (Array.isArray(inner) ? inner : []);
            v = list[0];
            if (v) variantCache.current[pid] = v;
          }
          if (!v?.id) {
            showToast("No variant found for this product", false);
            return;
          }
          const res = await addToWishlist(userId, item.id, v.id);
          setWishlistMap((p) => ({
            ...p,
            [pid]: res?.id || res?.wishlistId || pid,
          }));
          dispatch(incrementWishlistCount());
          showToast("Added to wishlist", true);
        }
      } catch (e) {
        showToast(e?.message || "Wishlist update failed", false);
      }
      setWishlistLoading((p) => ({ ...p, [pid]: false }));
    },
    [wishlistMap, wishlistLoading, userId, dispatch, showToast, requireAuth],
  );

  // Resume whatever a guest was doing once they've logged in.
  useEffect(() => {
    if (!userId || !pendingActionRef.current) return;
    const { type, product, variant } = pendingActionRef.current;
    pendingActionRef.current = null;
    if (type === "cart") handleCardAddToCart(product, variant);
    else if (type === "buyNow") handleCardBuyNow(product, variant);
    else if (type === "wishlist") handleWishlistToggle(product);
    else if (type === "orders") navigation.navigate("PgOrders");
  }, [userId, handleCardAddToCart, handleCardBuyNow, handleWishlistToggle]);

  // Stable reference so every ProductCard in a list gets the same function
  // instead of a fresh closure per item per render (which defeats its
  // React.memo — see the note in ProductCard.js).
  const handleProductPress = useCallback(
    (item) =>
      navigation.navigate("PgProductDetails", {
        productId: item?.id,
        product: item,
      }),
    [navigation],
  );

  // ── Quick view — tapping a product card on Home opens a details popup
  // instead of leaving Home. Its Add to Cart reuses the card's Add to Cart
  // flow; "View Details" opens the full screen. ──
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const openQuickView = useCallback((item) => setQuickViewProduct(item), []);
  const closeQuickView = useCallback(() => setQuickViewProduct(null), []);
  // Close the sheet before moving on — iOS can only present one Modal at a
  // time, so the guest login sheet (or navigation) would otherwise stall.
  const quickViewAddToCart = useCallback(
    (product, variant) => {
      setQuickViewProduct(null);
      setTimeout(() => handleCardAddToCart(product, variant), 350);
    },
    [handleCardAddToCart],
  );
  const quickViewFullDetails = useCallback(
    (product) => {
      setQuickViewProduct(null);
      handleProductPress(product);
    },
    [handleProductPress],
  );

  // A category page is already the "View all" destination, so it lists every
  // product — no second "View All N Products" / "Show Less" step.
  const visibleProducts = products;
  const totalProducts = products.length;

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  const renderSearchFailure = () => (
    <View style={styles.stateBox}>
      <Text style={styles.stateText}>Couldn't search the full catalogue.</Text>
      <TouchableOpacity accessibilityRole="button" onPress={retrySearch} style={styles.stateBtn} activeOpacity={0.8}>
        <Text style={styles.stateBtnText}>Try again</Text>
      </TouchableOpacity>
    </View>
  );

  const renderCategoryStrip = (items, onSelect, onHome = false) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps={onHome ? "handled" : undefined}
      contentContainerStyle={onHome ? styles.homeCategoryRow : styles.searchCatScroll}
    >
      {items.map((cat) => (
        <TouchableOpacity
          accessibilityRole="button"
          key={cat.id}
          style={onHome ? styles.homeCategoryItem : styles.searchCatItem}
          onPress={() => onSelect(cat)}
          activeOpacity={0.75}
        >
          <View style={onHome ? styles.homeCategoryImage : styles.searchCatImgWrap}>
            <LazyImage
              uri={categoryImages[cat.id]}
              style={onHome ? styles.homeCategoryThumbnail : styles.searchCatImg}
              resizeMode={onHome ? "contain" : "cover"}
              fallbackText={cat.name}
            />
          </View>
          <Text style={onHome ? styles.homeCategoryLabel : styles.searchCatLabel} numberOfLines={2}>
            {cat.name}
          </Text>
          {onHome && <Ionicons name="chevron-forward" size={14} color={pgTheme.colors.goldInk} />}
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderSearchResults = () => {
    if (isSearchActive && searchResponse?.term !== searchTerm) {
      return <PgLoader label="Searching…" fullscreen={false} />;
    }

    const rCats = isSearchActive
      ? shopCategories.filter((category) => category?.name?.toLowerCase().includes(searchTerm.toLowerCase()))
      : shopCategories;
    const rProds = isSearchActive
      ? getHomeSearchProducts(searchResponse.products, [...goldProducts, ...silverProducts, ...allProductsCache], searchTerm)
      : [];
    const searchFailed = isSearchActive && searchResponse.failed;
    if (!rCats.length && !rProds.length) {
      if (!isSearchActive) return null;
      if (searchFailed) return renderSearchFailure();
      return (
        <View style={styles.searchEmptyState}>
          <View style={styles.searchEmptyIconWrap}>
            <Ionicons name="search" size={28} color={C.textMuted} />
          </View>
          <Text style={styles.searchEmptyTitle}>
            No results for "{searchQuery}"
          </Text>
          <Text style={styles.searchEmptySubtitle}>
            Try searching by product name or category
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.searchResultsWrap}>
        {searchFailed && renderSearchFailure()}
        {rCats.length > 0 && (
          <View>
            <Text style={styles.searchGroupLabel}>Categories</Text>
            {renderCategoryStrip(rCats, (cat) => {
              clearSearch();
              handleCategoryPress(cat);
            })}
          </View>
        )}
        {rProds.length > 0 && (
          <View style={{ marginTop: rCats.length ? 12 : 0 }}>
            <Text style={styles.searchGroupLabel}>
              Products ({rProds.length})
            </Text>
            <View style={styles.joinedGrid}>
              {rProds.map((item) => (
                <View key={item.id} style={joinedCell()}>
                  <ProductCard
                    homeStyle={isHomeRoute}
                    lightActions={isHomeRoute}
                    product={item}
                    isInWishlist={!!wishlistMap[String(item?.id)]}
                    onWishlistToggle={handleWishlistToggle}
                    onAddToCart={handleCardAddToCart}
                    onBuyNow={handleCardBuyNow}
                    buyingNow={buyNowLoadingId === String(item?.id)}
                    addingCart={cartLoadingId === String(item?.id)}
                    cartVariantIds={cartVariantIds}
                    cartQtyMap={cartQtyMap}
                    onChangeQty={changeCartQty}
                    qtyBusyVariant={cartBusyVariant}
                    onPress={handleProductPress}
                  />
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    );
  };


  // Product skeleton for the collections while they load.
  const renderProductsSkeleton = () => (
    <View style={styles.homeSection}>
      <View style={{ marginHorizontal: pgTheme.space.lg, marginBottom: 14 }}>
        <Placeholder width={150} height={18} borderRadius={4} />
      </View>
      <View style={styles.grid}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.gridItem, productCell]}>
            <Placeholder width="100%" height={140} borderRadius={12} />
            <Placeholder width="85%" height={11} borderRadius={4} style={{ marginTop: 10 }} />
            <Placeholder width="45%" height={13} borderRadius={4} style={{ marginTop: pgTheme.space.sm }} />
          </View>
        ))}
      </View>
    </View>
  );

  const renderProductsGrid = () => {
    if (loading.products) {
      return (
        <View style={styles.grid}>
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.gridItem, productCell]}>
              <View style={styles.productShimmerCard}>
                <ShimmerBox width="100%" height={160} borderRadius={0} />
                <View style={styles.productShimmerHeartWrap}>
                  <ShimmerBox width={28} height={28} borderRadius={14} />
                </View>
                <View style={styles.productShimmerBody}>
                  <ShimmerBox width="78%" height={11} borderRadius={4} />
                  <ShimmerBox
                    width="52%"
                    height={11}
                    borderRadius={4}
                    style={{ marginTop: 6 }}
                  />
                  <ShimmerBox
                    width="40%"
                    height={14}
                    borderRadius={4}
                    style={{ marginTop: 10 }}
                  />
                  <ShimmerBox
                    width="100%"
                    height={34}
                    borderRadius={10}
                    style={{ marginTop: pgTheme.space.md }}
                  />
                </View>
              </View>
            </View>
          ))}
        </View>
      );
    }
    if (!totalProducts) {
      return (
        <View style={styles.emptyState}>
          <View style={styles.searchEmptyIconWrap}>
            <Ionicons name="cube-outline" size={28} color={C.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>No Products Found</Text>
          <Text style={styles.emptySubtitle}>Try a different sub-category</Text>
        </View>
      );
    }
    return (
      <>
        {/* Plain flex-wrap grid, not a nested FlatList — a VirtualizedList
            nested inside this screen's outer ScrollView can't actually
            window its rendering, so scrollEnabled={false} bought nothing
            but overhead; this matches the Categories grid below it. */}
        {/* Same rounded product cards as Home. */}
        <View style={styles.joinedGrid}>
          {visibleProducts.map((item, index) => (
            <View
              key={keyExtractor(item)}
              style={joinedCell(index, visibleProducts.length)}



            >
              <ProductCard
                homeStyle={isCategoryScreen}
                product={item}
                isInWishlist={!!wishlistMap[String(item?.id)]}
                onWishlistToggle={handleWishlistToggle}
                onAddToCart={handleCardAddToCart}
                onBuyNow={handleCardBuyNow}
                buyingNow={buyNowLoadingId === String(item?.id)}
                addingCart={cartLoadingId === String(item?.id)}
                cartVariantIds={cartVariantIds}
                cartQtyMap={cartQtyMap}
                onChangeQty={changeCartQty}
                qtyBusyVariant={cartBusyVariant}
                onPress={handleProductPress}
              />
            </View>
          ))}
        </View>
      </>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────
  // MAIN RENDER
  // ─────────────────────────────────────────────────────────────────────────
  // No more "loading while checking auth" gate here — guests render the
  // real Home screen straight away; login is only asked for at the point
  // a cart/wishlist/checkout action needs it (see requireAuth above).

  const searchMode = homeSearchOpen || isSearchActive;
  const showHome = !isCategoryScreen && !searchMode && viewMode === "categories";
  const addressType = deliveryAddress?.type || "Home";
  const pinCode = deliveryAddress?.pincode || deliveryAddress?.pinCode;
  // Short locality for the one-line header: area → city → landmark → last
  // part of the street address (e.g. "Kukatpally").
  const shortAddress = String(
    deliveryAddress?.area ||
      deliveryAddress?.city ||
      deliveryAddress?.landMark ||
      String(deliveryAddress?.address || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .pop() ||
      "",
  ).trim();
  const fullAddress = [
    addressType,
    deliveryAddress?.flatNo,
    deliveryAddress?.address,
    deliveryAddress?.area,
    deliveryAddress?.city,
    pinCode,
  ].filter(Boolean).join(", ");

  return (
    <>
    {/* Inside a category's products (or search) the header shows a real back
        arrow — iOS has no hardware back button, and the small in-page
        "‹ Categories" link was easy to miss. */}
    <PgLayout
      title={
        searchMode
          ? "Search"
          : viewMode === "products"
            ? activeCategoryName || "Products"
            : "GoldMart"
      }
      showBack={isCategoryScreen || searchMode || viewMode === "products"}
      onBack={searchMode ? clearSearch : handleBackToCategories}
      onSearchPress={showHome ? () => setHomeSearchOpen(true) : undefined}
      contentBg={pgTheme.colors.background}
      headerBg={isHomeRoute ? HOME_HEADER : undefined}
      hideBottomBar={homeSearchOpen}
      hideCart
      compactHeader={showHome}
    >
      <View
        style={[
          styles.combinedTopBar,
          showHome && styles.homeTopBar,
          // Separate the pinned controls from content as it scrolls underneath.
          (topBarRaised || searchMode || viewMode !== "categories") &&
            (showHome ? styles.homeTopBarScrolled : styles.combinedTopBarRaised),
        ]}
      >
        {!homeSearchOpen && (
          <TouchableOpacity
            style={[styles.locationBar, showHome && styles.homeLocationBar]}
            hitSlop={{ top: 7, bottom: 7 }}
            accessibilityRole="button"
            accessibilityLabel={showHome && deliveryAddress ? `Deliver to ${fullAddress}` : undefined}
            activeOpacity={0.7}
            onPress={() => navigation.navigate("PgAddress")}
          >
            {showHome ? (
              <View style={styles.homeLocationIcon}>
                <Ionicons name="location" size={16} color={pgTheme.colors.goldInk} />
              </View>
            ) : (
              <Ionicons name="location" size={14} color={pgTheme.colors.metallicGold} />
            )}
            {showHome ? (
              <View style={styles.locationTextWrap}>
                <Text style={styles.locationLabel}>Deliver to</Text>
                <Text style={styles.locationValue} numberOfLines={1}>
                  {deliveryAddress
                    ? `${addressType}${shortAddress || pinCode ? " · " : ""}${[shortAddress, pinCode].filter(Boolean).join(", ")}`
                    : addressLoading
                      ? "Loading address…"
                      : "Add a delivery address"}
                </Text>
              </View>
            ) : (
              <Text style={styles.locationLine} numberOfLines={1}>
                <Text style={styles.locationLabel}>Deliver to </Text>
                <Text style={styles.locationValue}>
                  {addressLoading
                    ? "Loading address..."
                    : deliveryAddress
                      ? `${addressType} · ${[deliveryAddress.flatNo, deliveryAddress.address || deliveryAddress.area]
                          .filter(Boolean)
                          .join(", ")}${pinCode ? ` - ${pinCode}` : ""}`
                      : "Add a delivery address"}
                </Text>
              </Text>
            )}
            <Ionicons name="chevron-down" size={14} color={pgTheme.colors.textMuted} />
          </TouchableOpacity>
        )}

        {!showHome && (
          <View style={[styles.searchBarWrap, styles.searchBarWrapFixed]}>
            <Ionicons name="search" size={17} color={C.gold} />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              placeholder="Search gold, coins, jewellery..."
              placeholderTextColor={C.textMuted}
              value={searchQuery}
              onChangeText={handleSearchChange}
              autoFocus={homeSearchOpen}
              accessibilityLabel="Search products"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={homeSearchOpen ? () => handleSearchChange("") : clearSearch}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Ionicons name="close-circle" size={17} color={C.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={[styles.scrollFlex, searchMode && styles.searchScroll]}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          showHome && styles.homeScrollContent,
          // The light footer band is the last element — let it run to the
          // bottom edge instead of leaving a strip of page colour under it.
          !searchMode && styles.footerFlush,
          homeSearchOpen && { paddingBottom: bottom + 16 },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={C.gold}
            colors={[C.gold]}
          />
        }
      >

        {searchMode ? (
          renderSearchResults()
        ) : (
          <>
            {/* ── CATEGORIES VIEW ── */}
            {viewMode === "categories" && (
              <View>
                <LivePricesCard
                  goldRate={goldRate}
                  gold22kRate={gold22kRate}
                  silverRate={silverRate}
                  ratesUpdatedAt={ratesUpdatedAt}
                  ratesUnavailable={ratesUnavailable}
                  onPress={openAllRates}
                />

                {isHomeRoute && (
                  <CampaignSpotlightCard
                    campaign={featuredCampaign}
                    onPress={() =>
                      navigation.navigate(
                        "PgCampaigns",
                        featuredCampaign
                          ? { campaignId: featuredCampaign.campaignId || featuredCampaign.id }
                          : undefined,
                      )
                    }
                  />
                )}

                <BrandBanner
                  onPress={() => scrollViewRef.current?.scrollTo({ y: productsOffset.current, animated: true })}
                />

                {isHomeRoute && shopCategories.length > 0 && (
                  <View style={styles.homeSection}>
                    <SectionHeader title="Categories" />
                    {renderCategoryStrip(shopCategories, handleCategoryPress, true)}
                  </View>
                )}

                {/* Products come from the Gold/Silver categories — if those
                    can't load, offer a retry instead of an empty screen. */}
                {!loading.categories && !shopCategories.length && (
                  <View style={styles.stateBox}>
                    <Ionicons
                      name={categoriesError ? "cloud-offline-outline" : "grid-outline"}
                      size={26}
                      color={C.textMuted}
                    />
                    <Text style={styles.stateText}>
                      {categoriesError ? "Couldn't load products." : "Products will appear here soon."}
                    </Text>
                    {categoriesError && (
                      <TouchableOpacity accessibilityRole="button" onPress={fetchCategories} style={styles.stateBtn} activeOpacity={0.8}>
                        <Text style={styles.stateBtnText}>Try again</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Gold Products / Silver Products — direct Buy Now on Home,
                    each card gets its offer badge from the embedded search
                    variant data when available. */}
                {metalProductsLoading && renderProductsSkeleton()}
                {!metalProductsLoading &&
                  !goldProducts.length &&
                  !silverProducts.length &&
                  !!categories.length && (
                    <View style={styles.stateBox}>
                      <Ionicons name="cube-outline" size={26} color={C.textMuted} />
                      <Text style={styles.stateText}>Products will appear here soon.</Text>
                    </View>
                  )}
                {!metalProductsLoading && homeItems.length > 0 && (
                  <View
                    style={styles.homeSection}
                    onLayout={(event) => { productsOffset.current = event.nativeEvent.layout.y; }}
                  >
                    <SectionHeader title="All Products" count={visibleHomeItems.length} />
                    {(metalOptions.length > 2 || weightValues.length > 1) && (
                      <View style={styles.homeFilters}>
                        {metalOptions.length > 2 && (
                          <FilterChips
                            accessibilityLabel="Metal"
                            light={isHomeRoute}
                            options={metalOptions}
                            selected={homeMetal}
                            onSelect={onSelectMetal}
                          />
                        )}
                        {weightValues.length > 1 && (
                          <FilterChips
                            accessibilityLabel="Weight"
                            light={isHomeRoute}
                            options={weightOptions}
                            selected={activeWeight ?? "any"}
                            onSelect={onSelectWeight}
                          />
                        )}
                      </View>
                    )}
                    {visibleHomeItems.length === 0 ? (
                      <View style={styles.stateBox}>
                        <Text style={styles.stateText}>No products match this filter.</Text>
                      </View>
                    ) : (
                      <View style={[styles.joinedGrid, styles.homeFilteredGrid]}>
                        {visibleHomeItems.map(({ product: item }, index) => (
                          <View key={item?.id} style={joinedCell(index, visibleHomeItems.length)}>
                            <ProductCard
                              homeStyle={isHomeRoute}
                              lightActions={isHomeRoute}
                              product={item}
                              isInWishlist={!!wishlistMap[String(item?.id)]}
                              onWishlistToggle={handleWishlistToggle}
                              onAddToCart={handleCardAddToCart}
                              onBuyNow={handleCardBuyNow}
                              buyingNow={buyNowLoadingId === String(item?.id)}
                              addingCart={cartLoadingId === String(item?.id)}
                              cartVariantIds={cartVariantIds}
                              cartQtyMap={cartQtyMap}
                              onChangeQty={changeCartQty}
                              qtyBusyVariant={cartBusyVariant}
                              onPress={openQuickView}
                              onViewDetails={handleProductPress}
                            />
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}

              </View>
            )}

            {/* ── PRODUCTS VIEW ── */}
            {viewMode === "products" && (
              <FadeSlideIn key="products">
                {!loading.products && totalProducts > 0 && (
                  <Text style={styles.catCountText}>
                    {totalProducts} product{totalProducts === 1 ? "" : "s"}
                  </Text>
                )}
                {renderProductsGrid()}

              </FadeSlideIn>
            )}
          </>
        )}

        {/* Leadership Team — auto-scrolling strip, main Home page only */}
        {!searchMode && !isCategoryScreen && <LeadershipMarquee />}

        {!searchMode && (
          <HomeFooter onNavigate={(route) => navigation.navigate(route)} showTrust={!isCategoryScreen} />
        )}

      </ScrollView>

      {/* Toast */}
      {wishlistToast.visible && (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[styles.toast, styles.toastTop]}
        >
          <View
            style={[
              styles.toastIcon,
              wishlistToast.kind === "cart" ? styles.toastIconCart : styles.toastIconWishlist,
            ]}
          >
            <Ionicons
              name={wishlistToast.kind === "cart" ? "checkmark" : wishlistToast.added ? "heart" : "heart-dislike-outline"}
              size={14}
              color={wishlistToast.kind === "cart" ? pgTheme.colors.success : pgTheme.colors.wishlist}
            />
          </View>
          <View style={styles.toastCopy}>
            <Text style={styles.toastText} numberOfLines={1}>{wishlistToast.text}</Text>
          </View>
        </Animated.View>
      )}
    </PgLayout>

    <ProductQuickViewSheet
      lightActions={isHomeRoute}
      visible={!!quickViewProduct}
      product={quickViewProduct}
      onClose={closeQuickView}
      onAddToCart={quickViewAddToCart}
      cartVariantIds={cartVariantIds}
      onViewFull={quickViewFullDetails}
    />

    <GuestLoginSheet
      lightActions={isHomeRoute}
      visible={showGuestSheet}
      onClose={() => {
        setShowGuestSheet(false);
        pendingActionRef.current = null;
      }}
      onSuccess={() => setShowGuestSheet(false)}
    />
    </>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scrollFlex: { flex: 1, backgroundColor: pgTheme.colors.background },
  searchScroll: { backgroundColor: pgTheme.colors.bg },
  scrollContent: { paddingBottom: pgTheme.space.lg, backgroundColor: pgTheme.colors.background },
  homeScrollContent: { paddingBottom: 20, paddingTop: pgTheme.space.md },
  footerFlush: { paddingBottom: 0 },

  combinedTopBar: {
    paddingTop: 2,
    paddingBottom: 2,
    backgroundColor: pgTheme.colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: pgTheme.colors.divider,
    zIndex: 2,
  },
  homeTopBar: { backgroundColor: pgTheme.colors.bgSubtle, paddingTop: 0, paddingBottom: 0 },
  homeTopBarScrolled: {
    borderBottomColor: pgTheme.colors.border,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  combinedTopBarRaised: {
    zIndex: 2,
  },
  locationBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    marginHorizontal: pgTheme.space.lg,
    paddingHorizontal: pgTheme.space.xs,
    paddingVertical: 2,
    minHeight: 30,
  },
  homeLocationBar: { minHeight: 48, paddingHorizontal: 0, paddingVertical: pgTheme.space.xs },
  homeLocationIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: pgTheme.colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  locationTextWrap: { flex: 1, minWidth: 0 },
  locationSummary: { fontSize: pgTheme.type.small.fontSize, lineHeight: 16, color: pgTheme.colors.onChromeMuted },
  locationLine: { flex: 1, fontSize: pgTheme.type.body.fontSize },
  locationLabel: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "500",
    color: pgTheme.colors.textMuted,
    letterSpacing: 0.2,
  },
  locationValue: {
    fontSize: 13,
    fontWeight: "600",
    color: pgTheme.colors.text,
    marginTop: 1,
  },

  searchBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: pgTheme.space.lg,
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    paddingHorizontal: pgTheme.space.md,
    minHeight: 38,
    paddingVertical: pgTheme.space.xs,
    gap: 10,
  },
  searchBarWrapFixed: { marginTop: 2, marginBottom: 6 },
  searchIcon: { fontSize: pgTheme.type.title.fontSize },
  searchInput: {
    flex: 1,
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "500",
    color: C.textPrimary,
    padding: 0,
  },
  searchClearBtn: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.textMuted,
    fontWeight: "600",
    paddingHorizontal: pgTheme.space.xs,
  },

  searchResultsWrap: { paddingBottom: 20 },
  searchGroupLabel: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: C.textSecondary,
    marginHorizontal: pgTheme.space.lg,
    marginBottom: 10,
    marginTop: pgTheme.space.xs,
    letterSpacing: 0.2,
  },
  searchCatScroll: { paddingHorizontal: pgTheme.space.lg, gap: 14, paddingBottom: pgTheme.space.xs },
  searchCatItem: { alignItems: "center", width: 72 },
  searchCatImgWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: pgTheme.colors.primaryTint,
    borderWidth: 1.5,
    borderColor: C.goldBorder,
    overflow: "hidden",
    marginBottom: 6,
  },
  searchCatImg: { width: 56, height: 56, borderRadius: 28 },
  searchCatLabel: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "500",
    color: C.textSecondary,
    textAlign: "center",
    lineHeight: 13,
  },
  searchEmptyState: {
    alignItems: "center",
    paddingVertical: 56,
    paddingHorizontal: pgTheme.space.xl,
  },
  searchEmptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: pgTheme.colors.border,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: pgTheme.space.lg,
  },
  searchEmptyTitle: {
    fontSize: pgTheme.type.title.fontSize,
    fontWeight: "600",
    color: C.textPrimary,
    marginBottom: 6,
  },
  searchEmptySubtitle: {
    fontSize: pgTheme.type.body.fontSize,
    color: C.textMuted,
    textAlign: "center",
  },

  homeSection: { marginTop: pgTheme.space.xl },
  homeCategoryRow: {
    paddingHorizontal: pgTheme.layout.gutter,
    paddingBottom: pgTheme.space.xs,
    gap: pgTheme.space.sm,
  },
  homeCategoryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    minHeight: pgTheme.layout.touchTarget,
    maxWidth: 186,
    padding: pgTheme.space.sm,
    paddingEnd: pgTheme.space.md,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.cardBorder,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  homeCategoryImage: { borderRadius: pgTheme.radius.sm, overflow: "hidden" },
  homeCategoryThumbnail: { width: 34, height: 34 },
  homeCategoryLabel: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: C.textPrimary },
  homeCollectionGrid: { marginBottom: 0, paddingHorizontal: pgTheme.layout.gutter - pgTheme.space.xs },
  homeFilters: {
    marginHorizontal: pgTheme.layout.gutter,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  homeFilteredGrid: { paddingTop: pgTheme.space.md },

  // Bigger/bolder than the original 12.5/700 so it reads clearly; shrinks to
  // fit rather than cutting off with "…".
  ratesLinkRow: {
    borderTopWidth: 1,
    borderTopColor: C.divider,
    marginTop: pgTheme.space.md,
    paddingTop: 10,
  },
  ratesLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: pgTheme.space.xs,
  },
  ratesLinkText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.gold },
  brandBanner: {
    backgroundColor: pgTheme.colors.chrome,
    marginHorizontal: pgTheme.layout.gutter,
    marginTop: pgTheme.space.lg,
    minHeight: 152,
    borderRadius: pgTheme.radius.lg,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.13,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  brandBannerPressed: { opacity: 0.92 },
  brandText: { flex: 1, paddingStart: pgTheme.space.lg, paddingVertical: pgTheme.space.lg },
  brandEyebrow: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", letterSpacing: 0.8, color: pgTheme.colors.goldSoft },
  brandTitle: { fontSize: pgTheme.type.display.fontSize, lineHeight: 28, fontWeight: "700", color: pgTheme.colors.onPrimary, marginTop: pgTheme.space.xs },
  brandSub: { fontSize: pgTheme.type.small.fontSize, lineHeight: 17, color: pgTheme.colors.onChromeMuted, marginTop: pgTheme.space.xs },
  brandBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: pgTheme.space.xs,
    marginTop: pgTheme.space.md,
    backgroundColor: pgTheme.colors.champagne,
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
  },
  brandBtnText: { flexShrink: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "700", color: pgTheme.colors.goldInk },
  brandPortrait: { alignSelf: "flex-end", marginEnd: pgTheme.space.sm },

  trustSection: {
    marginTop: 22,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 20,
    paddingBottom: pgTheme.space.lg,
    backgroundColor: pgTheme.colors.bg,
  },
  trustTitle: { color: pgTheme.colors.text, fontSize: pgTheme.type.heading.fontSize, fontWeight: "700" },
  trustSub: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.body.fontSize, lineHeight: 18, marginTop: pgTheme.space.xs, marginBottom: 14 },
  homeLinks: { marginHorizontal: pgTheme.space.lg, marginTop: pgTheme.space.lg, gap: 10 },
  aboutLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.md,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: pgTheme.space.md,
    borderRadius: 14,
    backgroundColor: pgTheme.colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    overflow: "hidden",
  },
  aboutIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  aboutLabel: { color: pgTheme.colors.text, fontSize: pgTheme.type.price.fontSize, fontWeight: "700" },
  aboutSub: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.small.fontSize, lineHeight: 16, marginTop: 2 },
  helpLinks: { flexDirection: "row", gap: 10 },
  helpLink: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 46,
    padding: pgTheme.space.sm,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    overflow: "hidden",
  },
  helpLinkDivider: { borderStartWidth: StyleSheet.hairlineWidth, borderStartColor: pgTheme.colors.border },
  helpLabel: { flexShrink: 1, color: pgTheme.colors.primary, fontSize: pgTheme.type.body.fontSize, fontWeight: "600" },
  infoPressed: { backgroundColor: pgTheme.colors.primaryTint },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.md,
  },
  sectionEyebrow: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.goldDeep,
    letterSpacing: 1.4,
    marginBottom: pgTheme.space.xs,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm },
  sectionTitle: {
    fontSize: pgTheme.type.priceLarge.fontSize,
    fontWeight: "700",
    color: C.textPrimary,
    letterSpacing: -0.3,
  },
  goldProductsTitle: {
    color: pgTheme.colors.warning,
    fontSize: pgTheme.type.heading.fontSize,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  silverProductsTitle: {
    color: pgTheme.colors.silverInk,
    fontSize: pgTheme.type.heading.fontSize,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  countPill: {
    backgroundColor: pgTheme.colors.primaryTint,
    borderRadius: pgTheme.radius.pill,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: pgTheme.space.xs,
  },
  countPillText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: pgTheme.colors.goldInk },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: pgTheme.space.xs,
  },
  viewAllText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.gold },

  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: C.bgCard,
    borderWidth: 1,
    borderColor: C.border,
    justifyContent: "center",
    alignItems: "center",
  },

  breadcrumb: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.sm,
    marginTop: 2,
    flexWrap: "wrap",
    gap: 2,
  },
  breadcrumbBackBtn: { flexDirection: "row", alignItems: "center", gap: 1 },
  breadcrumbLink: { fontSize: pgTheme.type.body.fontSize, color: C.gold, fontWeight: "600" },
  breadcrumbSep: { fontSize: pgTheme.type.body.fontSize, color: C.textMuted, marginHorizontal: 2 },
  breadcrumbCurrent: {
    fontSize: pgTheme.type.caption.fontSize,
    color: C.textSecondary,
    fontWeight: "500",
  },

  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: pgTheme.space.md,
    marginBottom: pgTheme.space.xs,
  },
  categoryGridItem: { width: "50%", padding: 6 },
  categoryCard: {
    backgroundColor: C.bgCard,
    borderRadius: 18,
    overflow: "hidden",
  },
  categoryCardShimmer: {
    backgroundColor: C.bgCard,
    borderRadius: 18,
    overflow: "hidden",
  },
  categoryCardImgWrap: {
    width: "100%",
    aspectRatio: 1.5,
    backgroundColor: C.shimmer,
  },
  categoryCardShimmerImg: { width: "100%", aspectRatio: 1 },
  categoryCardImg: { width: "100%", height: "100%" },
  categoryImgFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.goldWash,
  },
  categoryCardLabel: {
    fontSize: pgTheme.type.price.fontSize,
    fontWeight: "600",
    color: C.textPrimary,
    textAlign: "left",
    lineHeight: 19,
    paddingTop: pgTheme.space.md,
    paddingHorizontal: pgTheme.space.md,
  },
  categoryCardExploreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: pgTheme.space.md,
    paddingBottom: pgTheme.space.md,
    paddingTop: pgTheme.space.xs,
  },
  categoryCardExploreText: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.bronze,
  },

  exploreSection: { paddingTop: 14, paddingBottom: 0 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: pgTheme.layout.gutter - pgTheme.space.xs,
    marginBottom: pgTheme.space.sm,
  },
  gridItem: { width: "50%", padding: pgTheme.space.xs },
  // Near-full-width grid of separate cards: CELL_GAP between cards and at the edges.
  joinedGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: pgTheme.space.lg - CELL_GAP / 2,
    paddingTop: pgTheme.space.sm,
    marginBottom: pgTheme.space.sm,
  },
  // Home collections — 3 smaller cards per row.
  homeGridItem: { width: "50%", padding: pgTheme.space.xs },
  gridFlat: { paddingHorizontal: pgTheme.space.md },
  gridItemFlat: { padding: 0 },

  // ── Live price dashboard ──
  // Violet band behind the card's top half — continues the header.
  dashDivider: { height: 1, backgroundColor: pgTheme.colors.divider, marginHorizontal: -14 },
  dashFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingTop: 10,
    marginHorizontal: -14,
    borderTopWidth: 1,
    borderTopColor: pgTheme.colors.divider,
  },
  dashFooterText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: pgTheme.colors.primary },
  dashCols: { flexDirection: "row" },
  dashCol: { flex: 1, gap: 3 },
  dashColSplit: { borderLeftWidth: 1, borderLeftColor: pgTheme.colors.divider, paddingLeft: pgTheme.space.md },
  dashLabelRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  dashDot: { width: 6, height: 6, borderRadius: 3 },
  dashLabel: { fontSize: pgTheme.type.small.fontSize, color: C.textSecondary },
  dashPrice: { fontSize: pgTheme.type.title.fontSize, fontWeight: "600", color: C.textPrimary },
  dashUnit: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "400", color: C.textMuted },
  dashChange: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500" },

  stateBox: { alignItems: "center", paddingVertical: 22, gap: pgTheme.space.sm },
  stateText: { fontSize: pgTheme.type.body.fontSize, color: C.textSecondary },
  stateBtn: {
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.sm,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.gold,
  },
  stateBtnText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.gold },

  // ── Banner carousel ──

  // ── Live rate hero (previous) ──
  // Same dark violet as the header and top bar — one block, edge to edge.
  heroWrap: {
    marginTop: -1, // overlap the pinned top bar by 1px — no light seam between them
    // (brighter brand-violet band — distinct from the dark violet top bar)
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 7,
    paddingBottom: 18,
  },
  // Refined: fine gold edge, compact, no boxed tiles.
  // No card of its own — sits straight on the violet band (full cover);
  // a violet hairline above it separates it from the search bar.
  heroCard: { paddingTop: pgTheme.space.sm, gap: pgTheme.space.md },
  // Three even columns, split by faint gold hairlines.
  heroCols: { flexDirection: "row" },
  heroCol: { flex: 1, gap: 3 },
  heroColSplit: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: pgTheme.colors.onDarkBorder,
    paddingLeft: pgTheme.space.md,
  },
  heroColLabel: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600" },
  heroColPrice: { fontSize: pgTheme.type.title.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary },
  heroColUnit: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "400", color: pgTheme.colors.onChromeMuted },
  heroColChange: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500" },
  heroAllRates: { flexDirection: "row", alignItems: "center", gap: 2 },
  heroLoadingRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm, height: 36 },
  heroLoadingText: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.primaryBorder },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  heroLiveRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroLiveText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.onDarkSuccess },
  heroUpdated: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.onChromeMuted },
  heroMainRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  heroMainLabel: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.onChromeMuted },
  heroMainPrice: { fontSize: pgTheme.type.hero.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary, marginTop: 2, letterSpacing: -0.5 },
  heroChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: pgTheme.colors.successTint,
    marginBottom: pgTheme.space.xs,
  },
  heroChipDown: { backgroundColor: pgTheme.colors.dangerTint },
  heroChipText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: pgTheme.colors.onDarkSuccess },
  // Two columns split by a gold hairline, under a gold hairline.
  heroTiles: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.goldEdge,
    paddingTop: pgTheme.space.md,
  },
  heroTile: { flex: 1, gap: 3 },
  heroTileSplit: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: pgTheme.colors.goldEdge,
    paddingLeft: pgTheme.space.lg,
  },
  heroTileLabel: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600" },
  heroTilePrice: { fontSize: pgTheme.type.title.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary },
  heroTileUnit: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "400", color: pgTheme.colors.primaryBorder },
  heroTileChange: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500" },
  heroLinkRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  heroLink: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: pgTheme.colors.goldSoft },

  // ── Shop by Category — photo tiles ──
  catGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 11 },
  // ── Shop by Category — round animated orbs ──
  categoryTiles: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 11, rowGap: 10 },
  categoryTileCell: { width: "50%", paddingHorizontal: 5 },
  categoryTile: {
    flex: 1,
    minHeight: 100,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  categoryTileCopy: { flex: 1 },
  categoryTileName: { color: pgTheme.colors.text, fontWeight: "700", fontSize: pgTheme.type.title.fontSize, lineHeight: 20 },
  categoryTileDescription: { color: pgTheme.colors.textMuted, fontSize: pgTheme.type.caption.fontSize, lineHeight: 15, marginTop: 2 },
  categoryTileAction: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 3, marginTop: 6 },
  categoryTileActionText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "700" },
  categoryTileImage: { width: "43%", maxWidth: 78, aspectRatio: 1, borderRadius: 7 },

  catTileWrap: { width: "33.333%", padding: 5 },
  catTile: {
    width: "100%",
    aspectRatio: 0.95,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  catTileImg: { width: "100%", height: "100%" },
  catTileFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "50%" },
  catTileText: { position: "absolute", left: 8, right: 8, bottom: 8 },
  catTileName: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.onPrimary },
  catTileExploreRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2 },
  catTileExplore: { fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: pgTheme.colors.goldSoft },
  // (round-image row, no longer used)
  catRow: { paddingHorizontal: pgTheme.space.md, gap: 6 },
  catItem: { width: 84, alignItems: "center", paddingHorizontal: pgTheme.space.xs },
  catCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: "hidden",
    backgroundColor: pgTheme.colors.warningTint,
    borderWidth: 1,
    borderColor: pgTheme.colors.goldSoft,
  },
  catCircleImg: { width: "100%", height: "100%" },
  catName: {
    marginTop: pgTheme.space.sm,
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "500",
    color: C.textPrimary,
    textAlign: "center",
    lineHeight: 16,
  },

  // ── Collections — side-scrolling product rails ──
  rail: { paddingHorizontal: pgTheme.space.lg, gap: pgTheme.space.md, paddingBottom: 6 },
  railItem: { width: 160 },

  catCountText: { fontSize: pgTheme.type.body.fontSize, color: C.textSecondary, marginHorizontal: pgTheme.space.lg, marginTop: 14, marginBottom: 10 },

  productShimmerCard: {
    backgroundColor: C.bgCard,
    borderRadius: 18,
    overflow: "hidden",
    minHeight: 280,
  },
  productShimmerHeartWrap: { position: "absolute", top: 10, right: 10 },
  productShimmerBody: { padding: pgTheme.space.md },

  loadMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.sm,
    backgroundColor: C.bgCard,
    borderRadius: pgTheme.radius.lg,
    paddingVertical: pgTheme.space.lg,
    gap: pgTheme.space.xs,
    borderWidth: 1,
    borderColor: C.border,
  },
  loadMoreText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: C.textPrimary },
  loadMoreArrow: { fontSize: pgTheme.type.priceLarge.fontSize, color: C.textPrimary, lineHeight: 22 },
  collapseBtn: {
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.xl,
    paddingVertical: 13,
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bgCard,
  },
  collapseBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.textSecondary },

  emptyState: {
    alignItems: "center",
    paddingVertical: 52,
    paddingHorizontal: pgTheme.space.xl,
  },
  emptyTitle: {
    fontSize: pgTheme.type.price.fontSize,
    fontWeight: "500",
    color: C.textPrimary,
    marginBottom: 5,
  },
  emptySubtitle: { fontSize: pgTheme.type.small.fontSize, color: C.textMuted },

  // Light notice card (cart / wishlist confirmations).
  toast: {
    position: "absolute",
    left: pgTheme.layout.gutter,
    right: pgTheme.layout.gutter,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: pgTheme.colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.cardBorder,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 99,
  },
  toastTop: { top: pgTheme.space.md },
  toastIcon: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  toastIconCart: { backgroundColor: pgTheme.colors.successTint },
  toastIconWishlist: { backgroundColor: pgTheme.colors.dangerTint },
  toastCopy: { flex: 1 },
  toastText: { fontSize: 13, fontWeight: "500", color: pgTheme.colors.cardInk },
});

export default PgHomeScreen;
