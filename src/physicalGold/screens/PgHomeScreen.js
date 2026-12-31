import { getProductVariants } from "../api/sharedCatalogReads";
import * as pgTheme from "../theme";
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  memo,
} from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Animated,
  TextInput,
  BackHandler,
  RefreshControl,
  Alert,
  useWindowDimensions,
} from "react-native";
import { useSelector, useDispatch } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { selectUserId } from "../../store/authSlice";
import {
  incrementWishlistCount,
  decrementWishlistCount,
  setCartCount,
} from "../../store/cartSlice";
import LivePricesCard from "../components/LivePricesCard";
import HomeFlowBackground, {
  HOME_BG_BASE,
  useFlowClock,
} from "../components/HomeFlowBackground";
import CampaignSpotlightCard from "../components/CampaignSpotlightCard";
import LuckyDrawHub from "../components/campaigns/LuckyDrawHub";
import HomeWalletPromo from "../components/HomeWalletPromo";
import LuckyDrawGlow from "../components/LuckyDrawGlow";
import { FadeInView } from "../components/campaigns/motion";
import UnclaimedPrizeBanner, {
  useUnclaimedPrize,
} from "../components/campaigns/UnclaimedPrizeBanner";
import useLiveMetalRates from "../hooks/useLiveMetalRates";
import useHomeCampaigns from "../hooks/useHomeCampaigns";
import ProductCard from "../components/ProductCard";
import FilterChips from "../components/FilterChips";
import { LinearGradient } from "expo-linear-gradient";
import useGridColumns from "../hooks/useGridColumns";
import {
  filterProducts,
  formatGrams,
  getHomeSearchProducts,
  getWeightOptions,
} from "../utils/productCardContent";
import PgLayout from "../components/PgLayout";
import PgEmptyState from "../components/PgEmptyState";
import PgLoader from "../components/PgLoader";
import FadeSlideIn from "../components/FadeSlideIn";
import GuestLoginSheet from "../components/GuestLoginSheet";
import ProductQuickViewSheet from "../components/ProductQuickViewSheet";
import HomeFooter from "../components/HomeFooter";
import { showNewYearHeader } from "../components/NewYearHeader";
import NewYearIntro from "../components/NewYearIntro";
import LeadershipMarquee from "../components/LeadershipMarquee";
import { showCartActionError } from "../utils/cartErrors";
import useCartQuantities from "../hooks/useCartQuantities";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import { withPrice } from "../utils/productPrice";
import { unsignedUrl } from "../utils/stableData";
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
} from "../api/physicalGoldApi";
import { performanceMonitor } from "../../utils/performanceMonitor";
import { keyExtractor } from "../../utils/flatListOptimizations";

const CELL_GAP = 12; // gap between product cards
// Hidden for now (code kept): the brown "Pure Gold & Silver" banner and the All/Gold/Silver metal chips.
const SHOW_BRAND_BANNER = false;
const SHOW_METAL_FILTER = false;
const HOME_HEADER = pgTheme.colors.chromeSoft;

// "Campaign Coming Soon" banner for the Lucky Draw spot (no campaigns). The
// height is set from the width so the whole artwork shows (1200×675).
const ComingSoonBanner = memo(function ComingSoonBanner() {
  const { width } = useWindowDimensions();
  const w = width - pgTheme.space.lg * 2;
  return (
    <View
      style={styles.comingSoonCard}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Lucky Draw campaign coming soon"
    >
      <Image
        source={COMING_SOON_BANNER}
        style={{ width: w, height: Math.round((w * 675) / 1200) }}
        resizeMode="cover"
      />
    </View>
  );
});

const BrandBanner = memo(({ onPress }) => {
  const { width } = useWindowDimensions();
  const portraitWidth = Math.min(
    220,
    (width - pgTheme.layout.gutter * 2) * 0.42,
  );

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.brandBanner,
        pressed && styles.brandBannerPressed,
      ]}
    >
      <View style={styles.brandText}>
        <Text style={styles.brandEyebrow}>24K GOLD · 999 SILVER</Text>
        <Text accessibilityRole="header" style={styles.brandTitle}>
          Pure Gold &amp; Silver
        </Text>
        <Text style={styles.brandSub}>Delivered home · fully insured</Text>
        <View style={styles.brandBtn}>
          <Text style={styles.brandBtnText}>Shop Now</Text>
          <Ionicons
            name="arrow-forward"
            size={13}
            color={pgTheme.colors.goldInk}
          />
        </View>
      </View>

      <Image
        source={require("../../../assets/founders-hero.png")}
        style={[
          styles.brandPortrait,
          { width: portraitWidth, height: portraitWidth * (426 / 521) },
        ]}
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
  // Home-only three-level text colours (the global theme is unchanged).
  textPrimary: "#30271D", // titles, names, prices
  textSecondary: "#5C4A3A", // body text, labels
  textMuted: "#786A58", // captions, counts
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
  <View
    style={[{ width, height, borderRadius, backgroundColor: C.shimmer }, style]}
  />
);

// ─── Global image cache (persists across renders) ─────────────────────────────
const IMAGE_CACHE = {};

// Extract image URL from category/subcat data without API call
const extractDirectImageUrl = (item) =>
  resolveImageUrl(item?.imageUrl || item?.image || item?.categoryImage);

// ─── Skeleton block — static, no looping animation ────────────────────────────
const ShimmerBox = memo(({ width, height, borderRadius = 8, style }) => (
  <View
    style={[{ width, height, borderRadius, backgroundColor: C.shimmer }, style]}
  />
));

// ─── Lazy Image — shows shimmer until loaded, then fades in ───────────────────
// Category images: expo-image (memory + disk cache, keyed by the link without
// its signature, so a re-signed link shows the cached picture at once instead
// of downloading and fading in again). React Native's Image only when an older
// dev client lacks expo-image.
const ExpoImage = (() => {
  try {
    return require("expo-image").Image;
  } catch (_error) {
    return null;
  }
})();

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
        useNativeDriver: true,
        isInteraction: false,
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
          <Ionicons
            name="diamond-outline"
            size={26}
            color={pgTheme.colors.brandGold}
          />
        </View>
      );
    }

    if (ExpoImage) {
      const cacheKey = unsignedUrl(uri);
      return (
        <View
          style={[style, { overflow: "hidden", backgroundColor: C.shimmer }]}
        >
          <ExpoImage
            source={cacheKey && cacheKey !== uri ? { uri, cacheKey } : uri}
            style={style}
            contentFit={resizeMode === "contain" ? "contain" : "cover"}
            cachePolicy="memory-disk"
            recyclingKey={cacheKey}
            transition={150}
            onError={onError}
          />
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
// ── Maroon accents on Home (champagne gold + warm cream stay the main colours) ──
// 0 = none · 1 = small accents (header trim line, Deliver pin, section title
// bar, count badge, selected weight chip) · 2 = accents + one faint maroon glow
// drifting in the champagne background.
const MAROON_LEVEL = 1;
const MAROON = pgTheme.colors.checkoutCta; // #8A2F2B, same as prices / Buy now
const MAROON_ACCENTS = MAROON_LEVEL >= 1;
const MAROON_GLOW = MAROON_LEVEL >= 2;
const MAROON_TRIM = ["#E8D29A", "#C9A24A", "#E8D29A"]; // header trim: thin champagne-gold line (premium Home)
const HOME_PAGE_BG = "#FFFFFF"; // Home page background: white from Categories down to the footer
// Light cream behind the "All Products" section only.
const PAPER_BASE = pgTheme.colors.appBg; // very light cream (cream + white)
// Light cream paper texture from the top of Home down to All Products (1x/2x/3x tiles).
const TOP_PAPER = require("../../../assets/paper-cream.jpg");
const PAPER_TILE = 256; // dp; the @2x/@3x files keep it sharp
// Android does not tile resizeMode="repeat" reliably (only the first square showed),
// so the texture is laid out as a plain grid of tiles. Each tile overlaps the next by
// 1dp so no hairline gap can appear on screens with fractional pixel density.
const PaperTiles = memo(function PaperTiles({ height }) {
  const { width } = useWindowDimensions();
  const cols = Math.ceil(width / PAPER_TILE);
  const rows = Math.ceil(height / PAPER_TILE);
  const tiles = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      tiles.push(
        <Image
          key={`${r}-${c}`}
          source={TOP_PAPER}
          fadeDuration={0}
          accessible={false}
          style={{ position: "absolute", left: c * PAPER_TILE, top: r * PAPER_TILE, width: PAPER_TILE + 1, height: PAPER_TILE + 1 }}
        />,
      );
    }
  }
  return tiles;
});
const HOME_FLOW_BG = false; // animated champagne backdrop behind the top cards (off: plain ivory page)

const SectionHeader = memo(
  ({
    title,
    eyebrow,
    count,
    onViewAll,
    onBack,
    showBack,
    titleStyle,
    linkColor = C.gold,
  }) => (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        {!!eyebrow && <Text style={styles.sectionEyebrow}>{eyebrow}</Text>}
        <View style={styles.sectionTitleRow}>
          {showBack && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous"
              onPress={onBack}
              style={styles.backBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-back" size={18} color={C.textPrimary} />
            </TouchableOpacity>
          )}
          {MAROON_ACCENTS && !showBack ? (
            <View style={styles.titleAccent} />
          ) : null}
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, titleStyle]}
          >
            {title}
          </Text>
          {count != null && count > 0 && (
            <View
              style={[
                styles.countPill,
                MAROON_ACCENTS && styles.countPillMaroon,
              ]}
            >
              <Text
                style={[
                  styles.countPillText,
                  MAROON_ACCENTS && styles.countPillTextMaroon,
                ]}
              >
                {count}
              </Text>
            </View>
          )}
        </View>
      </View>
      {onViewAll && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onViewAll}
          style={styles.viewAllBtn}
          activeOpacity={0.6}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={[styles.viewAllText, { color: linkColor }]}>
            View all
          </Text>
          <Ionicons name="chevron-forward" size={14} color={linkColor} />
        </TouchableOpacity>
      )}
    </View>
  ),
);

// "2 mins ago" / "3 hrs ago" style relative time, for the last real price move.

// ─── Main Component ───────────────────────────────────────────────────────────
const PgHomeScreen = ({ navigation, route }) => {
  const isHomeRoute = route?.name === "PgHome";
  const isFocused = useIsFocused();
  const [flowTopH, setFlowTopH] = useState(0); // pinned Deliver to bar height
  const [flowHeroH, setFlowHeroH] = useState(0); // Live prices + Lucky Draw block height
  const productColumns = useGridColumns(); // 2 phones · 3 small tablets · 4 large tablets
  const productCell = { width: `${100 / productColumns}%` };
  // Separate little cards with a small, even gap (CELL_GAP) between them.
  // One grid-cell style per column count (not a new object for every card on every render).
  const joinedCellStyle = useMemo(
    () => ({
      width: `${100 / productColumns}%`,
      paddingHorizontal: CELL_GAP / 2,
      paddingBottom: 18,
    }),
    [productColumns],
  );
  const joinedCell = () => joinedCellStyle;
  const { bottom } = useSafeAreaInsets();
  // Opened as the separate "PgCategory" screen (a category's products) when a
  // category is passed in — own screen, so the header back arrow, Android
  // back and the iOS swipe-back all return to Home.
  const routeCategory = route?.params?.category || null;
  const isCategoryScreen = !!routeCategory;
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState({
    categories: true,
    products: isCategoryScreen,
  });
  const [viewMode, setViewMode] = useState(
    isCategoryScreen ? "products" : "categories",
  );
  // Lucky Draw banner: cached + de-duplicated, refreshed on focus, pull-to-refresh and expiry.
  // Guests (no userId) also load LIVE campaigns using the guest key.
  const {
    groups: campaignGroups,
    counts: campaignCounts,
    loaded: campaignsLoaded,
    refreshCampaigns,
  } = useHomeCampaigns(isHomeRoute, userId ?? "guest");
  const hasHubCampaigns = Object.values(campaignGroups).some(
    (g) => g.length > 0,
  );
  const [activeCategory, setActiveCategory] = useState(
    routeCategory?.id ?? null,
  );
  const [activeCategoryName, setActiveCategoryName] = useState(
    routeCategory?.name || "",
  );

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
  // Paging for Home "All Products": next /search/products page per metal (filters stay client-side).
  const productPagingRef = useRef({ gold: null, silver: null }); // { categoryId, page, totalPages }
  const [hasMoreProducts, setHasMoreProducts] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const morePagesLeft = () =>
    ["gold", "silver"].some((m) => {
      const pg = productPagingRef.current[m];
      return pg && pg.page + 1 < pg.totalPages;
    });
  // Home "All Products" filters
  const [homeMetal, setHomeMetal] = useState("all");
  const [homeWeight, setHomeWeight] = useState(null);

  const {
    goldRate,
    gold22kRate,
    silverRate,
    ratesUpdatedAt,
    ratesUnavailable,
    refreshRates,
  } = useLiveMetalRates(isCategoryScreen);
  // Stable Lucky Draw handlers: a rates refresh re-renders Home but not the banner carousel.
  // Guest-gate handlers are defined below `requireAuth` (same component scope).
  const unclaimedPrize = useUnclaimedPrize(userId);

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
    setWishlistToast({
      visible: true,
      text: "Item added to cart",
      added: true,
      kind: "cart",
    });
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
    productPagingRef.current = { gold: null, silver: null };
    Promise.allSettled([
      goldCat
        ? fetchProductsForCategory(goldCat.id, "gold")
        : Promise.resolve([]),
      silverCat
        ? fetchProductsForCategory(silverCat.id, "silver")
        : Promise.resolve([]),
    ])
      .then(([goldRes, silverRes]) => {
        if (!alive) return;
        // ₹0 / unpriced products are hidden everywhere on Home. Home now
        // shows every priced product (filterable by metal and weight).
        setGoldProducts(
          goldRes.status === "fulfilled" ? withPrice(goldRes.value) : [],
        );
        setSilverProducts(
          silverRes.status === "fulfilled" ? withPrice(silverRes.value) : [],
        );
        setHasMoreProducts(morePagesLeft());
      })
      .finally(() => {
        if (alive) setMetalProductsLoading(false);
      });
    return () => {
      alive = false;
    };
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

  // "Load Wallet" promo: guests log in first, then land on the Wallet.
  const openWallet = useCallback(() => {
    if (!userId) {
      requireAuth("wallet");
      return;
    }
    navigation.navigate("PgWallet", { userId });
  }, [navigation, userId, requireAuth]);

  const openHubCampaign = useCallback(
    (c, drawId) => {
      if (!userId) {
        requireAuth("campaignDetail", c, drawId);
        return;
      }
      navigation.navigate("PgCampaigns", {
        campaignId: c.campaignId || c.id,
        drawId,
        openAt: Date.now(),
      });
    },
    [navigation, userId, requireAuth],
  );
  const openHubEntries = useCallback(() => {
    if (!userId) {
      requireAuth("rewards", "entries");
      return;
    }
    navigation.navigate("PgRewards", { tab: "entries" });
  }, [navigation, userId, requireAuth]);
  const openHubPrizes = useCallback(() => {
    if (!userId) {
      requireAuth("rewards", "prizes");
      return;
    }
    navigation.navigate("PgRewards", { tab: "prizes" });
  }, [navigation, userId, requireAuth]);

  // Latest cart variants through a ref, so the card handlers below keep one
  // identity and a cart change doesn't re-render every product card.
  const cartVariantIdsRef = useRef(cartVariantIds);
  cartVariantIdsRef.current = cartVariantIds;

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
      if (cartVariantIdsRef.current.has(String(variantId))) {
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
    [userId, dispatch, navigation, requireAuth, refreshCart, showCartToast],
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
        if (!cartVariantIdsRef.current.has(String(variantId))) {
          await addToCart(userId, product.id, variantId, 1);
          refreshCart();
        }
        const cart = await getCart(userId);
        const cartItems = cart?.itemsInCart || [];
        if (!cartItems.length) {
          Alert.alert(
            "Cart Empty",
            "Could not add this item. Please try again.",
          );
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
    [userId, dispatch, navigation, requireAuth, refreshCart],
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
  const HOME_PAGE_SIZE = 12;
  const searchCategoryPage = async (categoryId, page = 0) => {
    try {
      const res = await searchAllProducts({
        categoryId,
        productType: "PHYSICAL",
        sortBy: "NEWEST",
        page,
        pageSize: HOME_PAGE_SIZE,
      });
      return { results: res?.results || [], totalPages: res?.totalPages || 0 };
    } catch (_) {
      return { results: [], totalPages: 0 };
    }
  };
  const fetchProductsViaSearch = async (categoryId) =>
    (await searchCategoryPage(categoryId)).results;

  // "Load more products": next page of each metal that has one; appended
  // without duplicates, so the metal/weight filters keep working on everything loaded.
  const loadMoreProducts = async () => {
    if (loadingMoreProducts) return;
    setLoadingMoreProducts(true);
    try {
      const append = (setter) => (items) =>
        setter((prev) => {
          const ids = new Set(prev.map((p) => String(p.id)));
          return [
            ...prev,
            ...withPrice(items).filter((p) => !ids.has(String(p.id))),
          ];
        });
      await Promise.all(
        [
          ["gold", append(setGoldProducts)],
          ["silver", append(setSilverProducts)],
        ].map(async ([metal, add]) => {
          const pg = productPagingRef.current[metal];
          if (!pg || pg.page + 1 >= pg.totalPages) return;
          const next = await searchCategoryPage(pg.categoryId, pg.page + 1);
          productPagingRef.current[metal] = {
            ...pg,
            page: pg.page + 1,
            totalPages: next.totalPages || pg.totalPages,
          };
          add(next.results);
        }),
      );
    } finally {
      setHasMoreProducts(morePagesLeft());
      setLoadingMoreProducts(false);
    }
  };

  // Fetches a category's products, trying /search/products first (against
  // the category itself, then each sub-category — products are often tagged
  // on sub-categories, not the parent Gold/Silver id), falling back to the
  // older getProducts/getSubCategories chain only if search comes up empty.
  const fetchProductsForCategory = async (categoryId, metal) => {
    const first = await searchCategoryPage(categoryId);
    if (first.results.length) {
      if (metal)
        productPagingRef.current[metal] = {
          categoryId,
          page: 0,
          totalPages: first.totalPages,
        };
      return first.results;
    }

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
  const productsRequestRef = useRef(0); // ignore responses from an older request
  const fetchProductsData = async (categoryId) => {
    const req = ++productsRequestRef.current;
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

      if (req !== productsRequestRef.current) return;
      setAllProductsCache((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev, ...items.filter((p) => !ids.has(p.id))];
      });

      setProducts(withPrice(items)); // hide ₹0 / unpriced products
    } catch (_) {
    } finally {
      if (req === productsRequestRef.current)
        setLoading((p) => ({ ...p, products: false }));
    }
  };

  // ── Pull-to-refresh — reloads live rates plus whatever the current view shows ──
  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshRates(),
        isHomeRoute ? refreshCampaigns(true) : null,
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
    navigation.push("PgCategory", {
      category: { id: cat.id, name: cat.name || "" },
    });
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
  const homeItems = useMemo(
    () => [
      ...goldProducts.map((product) => ({ product, metal: "gold" })),
      ...silverProducts.map((product) => ({ product, metal: "silver" })),
    ],
    [goldProducts, silverProducts],
  );
  const metalOptions = useMemo(
    () => [
      { key: "all", label: "All" },
      ...(goldProducts.length ? [{ key: "gold", label: "Gold" }] : []),
      ...(silverProducts.length ? [{ key: "silver", label: "Silver" }] : []),
    ],
    [goldProducts.length, silverProducts.length],
  );
  const weightValues = useMemo(
    () => getWeightOptions(filterProducts(homeItems, homeMetal, null)),
    [homeItems, homeMetal],
  );
  // A weight that doesn't exist for the chosen metal falls back to "Any".
  const activeWeight = weightValues.includes(homeWeight) ? homeWeight : null;
  const weightOptions = useMemo(
    () => [
      { key: "any", label: "Any weight" },
      ...weightValues.map((g) => ({ key: g, label: formatGrams(g) })),
    ],
    [weightValues],
  );
  const visibleHomeItems = useMemo(
    () => filterProducts(homeItems, homeMetal, activeWeight),
    [homeItems, homeMetal, activeWeight],
  );
  // With a weight chosen: the rest of the products (same metal filter) below.
  const otherHomeItems = useMemo(() => {
    if (activeWeight == null) return [];
    const shown = new Set(
      visibleHomeItems.map(({ product }) => String(product?.id)),
    );
    return filterProducts(homeItems, homeMetal, null).filter(
      ({ product }) => !shown.has(String(product?.id)),
    );
  }, [homeItems, homeMetal, activeWeight, visibleHomeItems]);
  const onSelectMetal = useCallback((key) => setHomeMetal(key), []);
  const onSelectWeight = useCallback(
    (key) => setHomeWeight(key === "any" ? null : key),
    [],
  );

  // Home product grid (filtered list, and "Other products" below it).
  const renderHomeGrid = (list) => (
    <View style={[styles.joinedGrid, styles.homeFilteredGrid]}>
      {list.map(({ product: item }, index) => (
        <View key={item?.id} style={joinedCell(index, list.length)}>
          <ProductCard
            homeStyle
            lightActions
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
  );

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
        if (active)
          setSearchResponse({
            term: searchTerm,
            products: response.results,
            failed: false,
          });
      } catch {
        if (active)
          setSearchResponse({ term: searchTerm, products: [], failed: true });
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
      if (text.trim())
        scrollViewRef.current?.scrollTo({ y: 0, animated: false });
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
  // Latest wishlist state through refs: the toggle keeps one identity, so a
  // wishlist reload doesn't re-render every product card.
  const wishlistMapRef = useRef(wishlistMap);
  wishlistMapRef.current = wishlistMap;
  const wishlistLoadingRef = useRef(wishlistLoading);
  wishlistLoadingRef.current = wishlistLoading;
  const handleWishlistToggle = useCallback(
    async (item) => {
      if (!userId) {
        requireAuth("wishlist", item, null);
        return;
      }
      const pid = String(item?.id);
      if (wishlistLoadingRef.current[pid]) return;
      setWishlistLoading((p) => ({ ...p, [pid]: true }));
      try {
        if (wishlistMapRef.current[pid]) {
          await removeFromWishlist(wishlistMapRef.current[pid]);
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
            return; // the finally below still clears the loading state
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
      } finally {
        setWishlistLoading((p) => ({ ...p, [pid]: false }));
      }
    },
    [userId, dispatch, showToast, requireAuth],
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
    else if (type === "wallet") navigation.navigate("PgWallet", { userId });
    else if (type === "campaigns") {
      navigation.navigate("PgCampaigns", {
        filter: "upcoming",
        listAt: Date.now(),
        campaignId: undefined,
        drawId: undefined,
      });
    } else if (type === "campaignDetail" && product) {
      navigation.navigate("PgCampaigns", {
        campaignId: product.campaignId || product.id,
        drawId: variant,
        openAt: Date.now(),
      });
    } else if (type === "rewards") {
      navigation.navigate("PgRewards", { tab: product || "entries" });
    }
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
    <PgEmptyState
      compact
      icon="cloud-offline-outline"
      tone="error"
      title="Couldn't search the full catalogue"
      text="Check your connection and try again."
      actionLabel="Try again"
      onAction={retrySearch}
    />
  );

  const renderCategoryStrip = (items, onSelect, onHome = false) =>
    onHome && items.length <= 3 ? (
      // Few categories (Gold, Silver): equal tiles across the full width.
      // Three tiles are too narrow for image + text + arrow side by side, so
      // they stack (image above the name) and the full name fits.
      <View
        style={[
          styles.homeCategoryGrid,
          items.length === 3 && styles.homeCategoryGrid3,
        ]}
      >
        {items.map((cat) => {
          const stacked = items.length === 3;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${cat.name}, shop now`}
              key={cat.id}
              style={[
                styles.homeCategoryTile,
                stacked && styles.homeCategoryTileStacked,
              ]}
              onPress={() => onSelect(cat)}
              activeOpacity={0.75}
            >
              <LazyImage
                uri={categoryImages[cat.id]}
                style={[
                  styles.homeCategoryTileImg,
                  stacked && styles.homeCategoryTileImgStacked,
                ]}
                resizeMode="cover"
                fallbackText={cat.name}
              />
              <View
                style={[
                  styles.homeCategoryTileCopy,
                  stacked && styles.homeCategoryTileCopyStacked,
                ]}
              >
                <Text
                  style={[
                    styles.homeCategoryTileLabel,
                    stacked && styles.homeCategoryTileLabelStacked,
                  ]}
                  numberOfLines={stacked ? 2 : 1}
                  maxFontSizeMultiplier={1.2}
                >
                  {cat.name}
                </Text>
                <Text
                  style={styles.homeCategoryTileSub}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  Shop now
                </Text>
              </View>
              {stacked ? null : (
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={pgTheme.colors.goldAccent}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    ) : (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps={onHome ? "handled" : undefined}
        contentContainerStyle={
          onHome ? styles.homeCategoryRow : styles.searchCatScroll
        }
      >
        {items.map((cat) => (
          <TouchableOpacity
            accessibilityRole="button"
            key={cat.id}
            style={onHome ? styles.homeCategoryItem : styles.searchCatItem}
            onPress={() => onSelect(cat)}
            activeOpacity={0.75}
          >
            <View
              style={
                onHome ? styles.homeCategoryImage : styles.searchCatImgWrap
              }
            >
              <LazyImage
                uri={categoryImages[cat.id]}
                style={
                  onHome ? styles.homeCategoryThumbnail : styles.searchCatImg
                }
                resizeMode="cover"
                fallbackText={cat.name}
              />
            </View>
            <Text
              style={onHome ? styles.homeCategoryLabel : styles.searchCatLabel}
              numberOfLines={2}
            >
              {cat.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    );

  const renderSearchResults = () => {
    if (isSearchActive && searchResponse?.term !== searchTerm) {
      return <PgLoader label="Searching…" fullscreen={false} />;
    }

    const rCats = isSearchActive
      ? shopCategories.filter((category) =>
          category?.name?.toLowerCase().includes(searchTerm.toLowerCase()),
        )
      : shopCategories;
    const rProds = isSearchActive
      ? getHomeSearchProducts(
          searchResponse.products,
          [...goldProducts, ...silverProducts, ...allProductsCache],
          searchTerm,
        )
      : [];
    const searchFailed = isSearchActive && searchResponse.failed;
    if (!rCats.length && !rProds.length) {
      if (!isSearchActive) return null;
      if (searchFailed) return renderSearchFailure();
      return (
        <PgEmptyState
          icon="search-outline"
          title={`No results for "${searchQuery}"`}
          text="Try searching by product name or category."
        />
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
                    homeStyle
                    lightActions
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
            <Placeholder
              width="85%"
              height={11}
              borderRadius={4}
              style={{ marginTop: 10 }}
            />
            <Placeholder
              width="45%"
              height={13}
              borderRadius={4}
              style={{ marginTop: pgTheme.space.sm }}
            />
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
        <PgEmptyState
          icon="cube-outline"
          title="No products found"
          text="Try a different sub-category."
        />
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
                homeStyle
                lightActions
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
  const showHome =
    !isCategoryScreen && !searchMode && viewMode === "categories";
  // Flowing cream/champagne backdrop behind Deliver to · Live prices · Lucky Draw
  // (Home root only). One clock drives both windows so they read as one surface.
  // Premium Home: plain soft-ivory page (the animated champagne backdrop is off).
  const flowOn = HOME_FLOW_BG && showHome && isHomeRoute;
  const flowClock = useFlowClock(flowOn && isFocused);
  const flowField = flowTopH + FLOW_TOP_PAD + flowHeroH + FLOW_FADE;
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
  ]
    .filter(Boolean)
    .join(", ");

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
        contentBg={HOME_PAGE_BG}
        paper={false}
        headerBg={isHomeRoute ? HOME_HEADER : undefined}
        hideBottomBar={homeSearchOpen}
        hideCart
        compactHeader={showHome}
        // New Year 2027: the video plays inside the main header (seasonal).
        headerVideo={isHomeRoute && showHome && showNewYearHeader()}
      >
        <View
          style={[
            styles.combinedTopBar,
            showHome && styles.homeTopBar,
            // Separate the pinned controls from content as it scrolls underneath.
            flowOn && styles.homeTopBarFlow,
            (topBarRaised || searchMode || viewMode !== "categories") &&
              (showHome
                ? styles.homeTopBarScrolled
                : styles.combinedTopBarRaised),
          ]}
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h !== flowTopH) setFlowTopH(h);
          }}
        >
          {showHome && MAROON_ACCENTS ? (
            // Thin maroon → gold → maroon trim between the brown header and the champagne area.
            <LinearGradient
              colors={MAROON_TRIM}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.headerTrim}
              pointerEvents="none"
            />
          ) : null}
          {!homeSearchOpen && (
            <FadeInView distance={8} duration={450}>
              <TouchableOpacity
                style={[styles.locationBar, showHome && styles.homeLocationBar]}
                hitSlop={{ top: 7, bottom: 7 }}
                accessibilityRole="button"
                accessibilityLabel={
                  showHome && deliveryAddress
                    ? `Deliver to ${fullAddress}`
                    : undefined
                }
                activeOpacity={0.7}
                onPress={() => navigation.navigate("PgAddress")}
              >
                {showHome ? (
                  <View style={styles.homeLocationIcon}>
                    <Ionicons name="location" size={13} color={DELIVER_ICON} />
                  </View>
                ) : (
                  <Ionicons
                    name="location"
                    size={14}
                    color={pgTheme.colors.metallicGold}
                  />
                )}
                {showHome ? (
                  // One slim line: "Deliver to  Home · Hyd, 500085".
                  <Text
                    style={styles.homeLocationLine}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.25}
                  >
                    <Text
                      style={[styles.locationLabel, styles.homeLocationLabel]}
                    >
                      Deliver to{" "}
                    </Text>
                    <Text style={styles.homeLocationValue}>
                      {deliveryAddress
                        ? `${addressType}${shortAddress || pinCode ? " · " : ""}${[shortAddress, pinCode].filter(Boolean).join(", ")}`
                        : addressLoading
                          ? "Loading address…"
                          : "Add a delivery address"}
                    </Text>
                  </Text>
                ) : (
                  <Text style={styles.locationLine} numberOfLines={1}>
                    <Text style={styles.locationLabel}>Deliver to </Text>
                    <Text style={styles.locationValue}>
                      {addressLoading
                        ? "Loading address..."
                        : deliveryAddress
                          ? `${addressType} · ${[
                              deliveryAddress.flatNo,
                              deliveryAddress.address || deliveryAddress.area,
                            ]
                              .filter(Boolean)
                              .join(", ")}${pinCode ? ` - ${pinCode}` : ""}`
                          : "Add a delivery address"}
                    </Text>
                  </Text>
                )}
                <Ionicons
                  name="chevron-down"
                  size={14}
                  color={showHome ? DELIVER_TEXT : pgTheme.colors.textMuted}
                />
              </TouchableOpacity>
            </FadeInView>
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
                  onPress={
                    homeSearchOpen ? () => handleSearchChange("") : clearSearch
                  }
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
                // Home: plain light cream under the textured top, Categories and All Products.
                <View style={isHomeRoute ? styles.homeCream : undefined}>
                  {/* Cream paper texture behind the top block only (live prices → Lucky Draw
                      banner), fading softly into the plain cream before Categories. */}
                  {isHomeRoute && flowHeroH > 0 ? (
                    <View pointerEvents="none" style={[styles.topPaper, { height: flowHeroH + FLOW_TOP_PAD + PAPER_FADE }]}>
                      <PaperTiles height={flowHeroH + FLOW_TOP_PAD + PAPER_FADE} />
                      <LinearGradient colors={[`${PAPER_BASE}00`, PAPER_BASE]} style={styles.topPaperFade} />
                    </View>
                  ) : null}
                  {flowOn && flowHeroH > 0 && (
                    <HomeFlowBackground
                      clock={flowClock}
                      offsetY={flowTopH}
                      height={FLOW_TOP_PAD + flowHeroH + FLOW_EDGE}
                      fieldHeight={flowField}
                      // Ends cleanly in the gap above Categories (no fade, no line):
                      // Lucky Draw sits fully on champagne, Categories on plain cream.
                      maroonGlow={MAROON_GLOW}
                      style={styles.flowHero}
                    />
                  )}
                  <View
                    style={isHomeRoute ? styles.homeTopBlock : undefined}
                    onLayout={(e) => {
                      const h = Math.round(e.nativeEvent.layout.height);
                      if (h !== flowHeroH) setFlowHeroH(h);
                    }}
                  >
                    {/* Opening: sections rise in one after another (once, on app open). */}
                    <FadeInView
                      delay={ENTER_STEP}
                      distance={16}
                      scaleFrom={0.98}
                      duration={520}
                    >
                      <LivePricesCard
                        shineOnOpen
                        goldRate={goldRate}
                        gold22kRate={gold22kRate}
                        silverRate={silverRate}
                        ratesUpdatedAt={ratesUpdatedAt}
                        ratesUnavailable={ratesUnavailable}
                      />
                    </FadeInView>

                    {/* Wallet promo: "Save 2% with OXYGOLD Wallet" + Load Wallet. */}
                    {isHomeRoute && (
                      <FadeInView
                        delay={ENTER_STEP * 2}
                        distance={14}
                        duration={500}
                      >
                        <HomeWalletPromo
                          onLoadWallet={openWallet}
                          style={styles.walletPromo}
                        />
                      </FadeInView>
                    )}

                    {/* Unclaimed Lucky Draw prize: just above the Lucky Draw section. */}
                    {isHomeRoute && (
                      <UnclaimedPrizeBanner
                        prize={unclaimedPrize}
                        onPress={openHubPrizes}
                        style={styles.unclaimedPrize}
                      />
                    )}

                    {isHomeRoute && (
                      <FadeInView
                        delay={ENTER_STEP * 3}
                        distance={18}
                        duration={560}
                      >
                        {/* One continuous ivory page: no gold glow block behind Lucky Draw. */}
                        <LuckyDrawGlow />
                        {!campaignsLoaded && !hasHubCampaigns ? (
                          // First load: a static placeholder the size of the hub (no card swap / jump).
                          <View
                            style={styles.hubSkeleton}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          >
                            <View style={styles.hubSkeletonHead}>
                              <Placeholder
                                width={110}
                                height={18}
                                borderRadius={4}
                              />
                              <Placeholder
                                width={130}
                                height={14}
                                borderRadius={4}
                              />
                            </View>
                            <Placeholder
                              width={220}
                              height={14}
                              borderRadius={4}
                              style={styles.hubSkeletonTabs}
                            />
                            <Placeholder
                              width="100%"
                              height={286}
                              borderRadius={16}
                            />
                          </View>
                        ) : hasHubCampaigns ? (
                          // Upcoming · Active · Live Draw · Winners (guests see LIVE only).
                          <View style={styles.hubTop}>
                            <LuckyDrawHub
                              groups={campaignGroups}
                              counts={campaignCounts}
                              active={isFocused}
                              // Live Draw opens by itself only when nothing else is open on Home.
                              autoOpen={
                                isFocused &&
                                !showGuestSheet &&
                                !quickViewProduct &&
                                !homeSearchOpen
                              }
                              userId={userId}
                              onOpenCampaign={openHubCampaign}
                              onOpenEntries={openHubEntries}
                              onOpenPrizes={openHubPrizes}
                            />
                          </View>
                        ) : (
                          // No campaigns available: show "Campaign Coming Soon" banner.
                          <ComingSoonBanner />
                        )}
                      </FadeInView>
                    )}

                    {SHOW_BRAND_BANNER && (
                      <BrandBanner
                        onPress={() =>
                          scrollViewRef.current?.scrollTo({
                            y: productsOffset.current,
                            animated: true,
                          })
                        }
                      />
                    )}
                  </View>

                  {isHomeRoute && shopCategories.length > 0 && (
                    <FadeInView
                      delay={ENTER_STEP * 4}
                      distance={18}
                      duration={560}
                      style={styles.homeSection}
                    >
                      <SectionHeader title="Categories" />
                      {renderCategoryStrip(
                        shopCategories,
                        handleCategoryPress,
                        true,
                      )}
                    </FadeInView>
                  )}

                  {/* Products come from the Gold/Silver categories — if those
                    can't load, offer a retry instead of an empty screen. */}
                  {!loading.categories && !shopCategories.length && (
                    <PgEmptyState
                      compact
                      icon={
                        categoriesError
                          ? "cloud-offline-outline"
                          : "grid-outline"
                      }
                      tone={categoriesError ? "error" : undefined}
                      title={
                        categoriesError
                          ? "Couldn't load products"
                          : "Products coming soon"
                      }
                      text={
                        categoriesError
                          ? "Check your connection and try again."
                          : "Products will appear here soon."
                      }
                      actionLabel={categoriesError ? "Try again" : undefined}
                      onAction={categoriesError ? fetchCategories : undefined}
                    />
                  )}

                  {/* Gold Products / Silver Products — direct Buy Now on Home,
                    each card gets its offer badge from the embedded search
                    variant data when available. */}
                  {metalProductsLoading && renderProductsSkeleton()}
                  {!metalProductsLoading &&
                    !goldProducts.length &&
                    !silverProducts.length &&
                    !!categories.length && (
                      <PgEmptyState
                        compact
                        icon="cube-outline"
                        title="Products coming soon"
                        text="Products will appear here soon."
                      />
                    )}
                  {!metalProductsLoading && homeItems.length > 0 && (
                    <View
                      style={[styles.homeSection, styles.paperSection]}
                      onLayout={(event) => {
                        productsOffset.current = event.nativeEvent.layout.y;
                      }}
                    >
                      <SectionHeader
                        title="All Products"
                        count={visibleHomeItems.length}
                      />
                      {((SHOW_METAL_FILTER && metalOptions.length > 2) ||
                        weightValues.length > 1) && (
                        <View style={styles.homeFilters}>
                          {SHOW_METAL_FILTER && metalOptions.length > 2 && (
                            <FilterChips
                              accessibilityLabel="Metal"
                              light
                              options={metalOptions}
                              selected={homeMetal}
                              onSelect={onSelectMetal}
                            />
                          )}
                          {weightValues.length > 1 && (
                            <FilterChips
                              accessibilityLabel="Weight"
                              light
                              maroon={MAROON_ACCENTS}
                              options={weightOptions}
                              selected={activeWeight ?? "any"}
                              onSelect={onSelectWeight}
                            />
                          )}
                        </View>
                      )}
                      {visibleHomeItems.length === 0 ? (
                        <View style={styles.stateBox}>
                          <Text style={styles.stateText}>
                            No products match this filter.
                          </Text>
                        </View>
                      ) : (
                        renderHomeGrid(visibleHomeItems)
                      )}
                      {otherHomeItems.length > 0 && (
                        <View style={styles.otherProducts}>
                          <SectionHeader
                            title="Other products"
                            count={otherHomeItems.length}
                          />
                          {renderHomeGrid(otherHomeItems)}
                        </View>
                      )}
                      {hasMoreProducts && (
                        <View style={styles.stateBox}>
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={loadMoreProducts}
                            disabled={loadingMoreProducts}
                            style={styles.stateBtn}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.stateBtnText}>
                              {loadingMoreProducts
                                ? "Loading…"
                                : "Load more products"}
                            </Text>
                          </TouchableOpacity>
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
                    <View style={styles.catHeader}>
                      <SectionHeader
                        title="All Products"
                        count={totalProducts}
                      />
                    </View>
                  )}
                  {renderProductsGrid()}
                </FadeSlideIn>
              )}
            </>
          )}

          {/* Leadership Team — auto-scrolling strip, main Home page only */}
          {!searchMode && !isCategoryScreen && <LeadershipMarquee />}

          {!searchMode && (
            <HomeFooter
              onNavigate={(route) => navigation.navigate(route)}
              showTrust={!isCategoryScreen}
            />
          )}
        </ScrollView>

        {/* New Year 2027: full-screen 10-second welcome when Home opens (once per app open, 31 Dec and 1 Jan only; Skip closes it). */}
        {isHomeRoute && showHome ? <NewYearIntro /> : null}

        {/* Toast */}
        {wishlistToast.visible && (
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[styles.toast, styles.toastTop]}
          >
            <View
              style={[
                styles.toastIcon,
                wishlistToast.kind === "cart"
                  ? styles.toastIconCart
                  : styles.toastIconWishlist,
              ]}
            >
              <Ionicons
                name={
                  wishlistToast.kind === "cart"
                    ? "checkmark"
                    : wishlistToast.added
                      ? "heart"
                      : "heart-dislike-outline"
                }
                size={14}
                color={
                  wishlistToast.kind === "cart"
                    ? pgTheme.colors.success
                    : pgTheme.colors.wishlist
                }
              />
            </View>
            <View style={styles.toastCopy}>
              <Text style={styles.toastText} numberOfLines={1}>
                {wishlistToast.text}
              </Text>
            </View>
          </Animated.View>
        )}
      </PgLayout>

      <ProductQuickViewSheet
        lightActions
        visible={!!quickViewProduct}
        product={quickViewProduct}
        onClose={closeQuickView}
        onAddToCart={quickViewAddToCart}
        cartVariantIds={cartVariantIds}
        onViewFull={quickViewFullDetails}
      />

      <GuestLoginSheet
        lightActions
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
// "Deliver to" bar on Home: light cream, orange pin.
// Shown in the Lucky Draw spot when there are no campaigns (1200×675).
const COMING_SOON_BANNER = require("../../../assets/campaign-coming-soon.jpg");

// Flow backdrop window: covers the scroll padding above Live prices and fades out
// over the gap before Categories.
const PAPER_FADE = 14; // top texture fades into plain cream over the gap above Categories
const FLOW_TOP_PAD = pgTheme.space.sm; // = homeScrollContent paddingTop (Deliver card → Live prices: 4 + 8 = 12)
const FLOW_FADE = pgTheme.spacing.betweenSections; // = homeSection marginTop (gap between sections)
const FLOW_EDGE = 10; // the champagne ends this far below Lucky Draw (inside that gap)
const HOME_GAP = 12; // one gap between the cards at the top of Home
const ENTER_STEP = 90; // ms between Home sections rising in on app open

// Deliver to: a rounded floating card on the champagne strip (same tone as the
// backdrop behind Live prices, so the top reads as one surface).
const DELIVER_BG = HOME_BG_BASE; // earlier champagne Deliver to strip
const DELIVER_BORDER = "#EAD39C";
const DELIVER_ICON = MAROON_ACCENTS ? MAROON : "#A8741A"; // earlier maroon pin
const DELIVER_TEXT = "#3E2A1C"; // dark brown, like the header
const DELIVER_MUTED = "#7A5C3E";

const styles = StyleSheet.create({
  scrollFlex: { flex: 1, backgroundColor: HOME_PAGE_BG },
  // All Products sits on light cream; the gap above becomes padding so the cream starts above the title.
  paperSection: { marginTop: 0, paddingTop: FLOW_FADE, paddingBottom: pgTheme.space.lg, backgroundColor: PAPER_BASE },
  // Deliver To → How to Participate keeps the light grey; white starts below it.
  // Paper texture behind Deliver To → Lucky Draw only; Categories onwards is plain cream.
  topPaper: { position: "absolute", top: -FLOW_TOP_PAD, left: 0, right: 0, width: "100%", overflow: "hidden" },
  homeCream: { backgroundColor: PAPER_BASE },
  topPaperFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: PAPER_FADE * 2 },
  homeTopBlock: {
    backgroundColor: "transparent", // the paper texture shows through
    marginTop: -FLOW_TOP_PAD,
    paddingTop: FLOW_TOP_PAD,
    paddingBottom: 12,
  },
  searchScroll: { backgroundColor: pgTheme.colors.bg },
  scrollContent: {
    paddingBottom: pgTheme.space.lg,
    backgroundColor: HOME_PAGE_BG,
  },
  homeScrollContent: { paddingBottom: 20, paddingTop: FLOW_TOP_PAD },
  footerFlush: { paddingBottom: 0 },

  combinedTopBar: {
    paddingTop: 2,
    paddingBottom: 2,
    backgroundColor: pgTheme.colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: pgTheme.colors.divider,
    zIndex: 2,
  },
  homeTopBar: {
    backgroundColor: DELIVER_BG,
    borderBottomWidth: 0,
    paddingTop: 4,
    paddingBottom: 2,
  },
  // Deliver to keeps its own champagne-gold bar above the flowing backdrop.
  homeTopBarFlow: { backgroundColor: DELIVER_BG },
  flowHero: { top: -FLOW_TOP_PAD },
  // Flat: no shadow under the pinned Deliver bar while scrolling.
  homeTopBarScrolled: {},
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
  // Open row on the champagne strip (no box): pin · address · chevron.
  homeLocationBar: {
    minHeight: 34,
    marginHorizontal: pgTheme.layout.gutter,
    paddingHorizontal: 0,
    paddingVertical: 2,
    gap: 7,
  },
  homeLocationIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  locationTextWrap: { flex: 1, minWidth: 0 },
  homeLocationLabel: { color: DELIVER_MUTED },
  homeLocationValue: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: DELIVER_TEXT },
  homeLocationLine: { flex: 1, minWidth: 0 },
  locationLine: { flex: 1, fontSize: pgTheme.type.body.fontSize },
  locationLabel: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "500",
    color: pgTheme.colors.textMuted,
    letterSpacing: 0.2,
  },
  locationValue: {
    fontSize: 14,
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
  searchInput: {
    flex: 1,
    fontSize: pgTheme.type.label.fontSize,
    fontWeight: "500",
    color: C.textPrimary,
    padding: 0,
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
  searchCatScroll: {
    paddingHorizontal: pgTheme.space.lg,
    gap: 14,
    paddingBottom: pgTheme.space.xs,
  },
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

  homeSection: { marginTop: FLOW_FADE }, // titled sections: 16 above each
  comingSoonCard: {
    marginHorizontal: pgTheme.space.lg,
    marginTop: HOME_GAP,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: pgTheme.colors.bg,
  },
  hubSkeleton: {
    marginTop: HOME_GAP,
    paddingHorizontal: pgTheme.space.lg,
    gap: 12,
  },
  unclaimedPrize: { marginTop: HOME_GAP, paddingHorizontal: pgTheme.space.lg },
  // Premium Home: white card with a soft warm border (Claim stays maroon).
  unclaimedCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#EEE4D2",
    shadowColor: "#5A4321",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  walletPromo: { marginTop: HOME_GAP },
  hubTop: { marginTop: 10 }, // breathing room between Save 2% / prize banner and the Lucky Draw title
  hubSkeletonHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hubSkeletonTabs: { marginBottom: 2 },
  // Home categories: round image with the name underneath (Gold · Silver).
  homeCategoryRow: {
    paddingHorizontal: pgTheme.layout.gutter,
    paddingBottom: pgTheme.space.xs,
    gap: 20,
  },
  homeCategoryItem: { alignItems: "center", width: 76, gap: 8 },
  homeCategoryGrid: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: pgTheme.layout.gutter,
  },
  homeCategoryTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 12,
    backgroundColor: "transparent", // tile sits on the one page background
  },
  homeCategoryTileImg: { width: 44, height: 44, borderRadius: 22 },
  homeCategoryTileCopy: { flex: 1, minWidth: 0 },
  homeCategoryGrid3: { gap: 10, alignItems: "stretch" },
  homeCategoryTileStacked: {
    flexDirection: "column",
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  homeCategoryTileImgStacked: { width: 36, height: 36, borderRadius: 18 },
  homeCategoryTileCopyStacked: {
    flex: 0,
    alignSelf: "stretch",
    alignItems: "center",
  },
  homeCategoryTileLabelStacked: { fontSize: 13, textAlign: "center" },
  homeCategoryTileLabel: pgTheme.textStyles.headline,
  homeCategoryTileSub: {
    marginTop: 1,
    fontSize: pgTheme.font.caption,
    fontWeight: pgTheme.weight.semibold,
    color: pgTheme.colors.goldInk,
  },
  homeCategoryImage: {
    width: 68,
    height: 68,
    borderRadius: 34,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: pgTheme.colors.goldEdge,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  homeCategoryThumbnail: { width: 68, height: 68, borderRadius: 34 },
  homeCategoryLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: C.textPrimary,
    textAlign: "center",
  },
  // Filters sit directly on the page (no grey box); chips line up with the section title.
  homeFilters: {
    marginHorizontal: pgTheme.layout.gutter - pgTheme.space.sm,
    marginTop: -pgTheme.space.sm,
  },
  homeFilteredGrid: { paddingTop: pgTheme.space.sm },
  otherProducts: { marginTop: pgTheme.space.xl },

  brandBanner: {
    backgroundColor: pgTheme.colors.chrome,
    marginHorizontal: pgTheme.layout.gutter,
    marginTop: pgTheme.space.lg,
    minHeight: 152,
    borderRadius: pgTheme.radius.lg,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  brandBannerPressed: { opacity: 0.92 },
  brandText: {
    flex: 1,
    paddingStart: pgTheme.space.lg,
    paddingVertical: pgTheme.space.lg,
  },
  brandEyebrow: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "600",
    letterSpacing: 0.8,
    color: pgTheme.colors.goldSoft,
  },
  brandTitle: {
    fontSize: pgTheme.type.display.fontSize,
    lineHeight: 28,
    fontWeight: "700",
    color: pgTheme.colors.onPrimary,
    marginTop: pgTheme.space.xs,
  },
  brandSub: {
    fontSize: pgTheme.type.small.fontSize,
    lineHeight: 17,
    color: pgTheme.colors.onChromeMuted,
    marginTop: pgTheme.space.xs,
  },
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
  brandBtnText: {
    flexShrink: 1,
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "700",
    color: pgTheme.colors.goldInk,
  },
  brandPortrait: { alignSelf: "flex-end", marginEnd: pgTheme.space.sm },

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
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
  },
  // Same size as the Lucky Draw heading, so Home's sections read as one set.
  sectionTitle: { ...pgTheme.textStyles.section, letterSpacing: -0.2 },
  countPill: {
    backgroundColor: pgTheme.colors.pillBg,
    borderRadius: pgTheme.radius.pill,
    minWidth: 22,
    alignItems: "center",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countPillMaroon: { backgroundColor: "#F8ECEA" },
  countPillTextMaroon: { color: MAROON },
  // Short maroon bar before each Home section title.
  titleAccent: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: MAROON,
    marginRight: -2,
  },
  headerTrim: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 2.5,
    zIndex: 3,
  },
  countPillText: {
    fontSize: pgTheme.font.micro,
    fontWeight: pgTheme.weight.semibold,
    color: pgTheme.colors.pillInk,
    fontVariant: ["tabular-nums"],
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: pgTheme.space.xs,
  },
  viewAllText: {
    fontSize: pgTheme.font.label,
    fontWeight: pgTheme.weight.semibold,
    color: C.gold,
  },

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

  categoryImgFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.goldWash,
  },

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

  stateBox: {
    alignItems: "center",
    paddingVertical: 22,
    gap: pgTheme.space.sm,
  },
  stateText: { fontSize: pgTheme.type.body.fontSize, color: C.textSecondary },
  // "Load more products": design-standard secondary button (flat champagne, 40dp).
  stateBtn: {
    height: pgTheme.button.height.md,
    paddingHorizontal: pgTheme.button.paddingX.md,
    borderRadius: pgTheme.button.radius,
    justifyContent: "center",
    backgroundColor: pgTheme.colors.actionSecondaryBg,
  },
  stateBtnText: {
    fontSize: pgTheme.button.fontSize.md,
    fontWeight: pgTheme.button.fontWeight,
    color: pgTheme.colors.onActionSecondary,
  },

  catHeader: { marginTop: pgTheme.space.lg },

  productShimmerCard: {
    backgroundColor: C.bgCard,
    borderRadius: 12,
    overflow: "hidden",
    minHeight: 280,
  },
  productShimmerHeartWrap: { position: "absolute", top: 10, right: 10 },
  productShimmerBody: { padding: pgTheme.space.md },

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
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 99,
  },
  toastTop: { top: pgTheme.space.md },
  toastIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  toastIconCart: { backgroundColor: pgTheme.colors.successTint },
  toastIconWishlist: { backgroundColor: pgTheme.colors.dangerTint },
  toastCopy: { flex: 1 },
  toastText: { fontSize: 13, fontWeight: "500", color: pgTheme.colors.cardInk },
});

export default PgHomeScreen;
