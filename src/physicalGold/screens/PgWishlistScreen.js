import * as pgTheme from "../theme";
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector, useDispatch } from "react-redux";
import { useFocusEffect } from "@react-navigation/native";
import { selectUserId } from "../../store/authSlice";
import { setWishlistCount, setCartCount } from "../../store/cartSlice";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import PgGuestPrompt from "../components/PgGuestPrompt";
import FadeSlideIn from "../components/FadeSlideIn";
import ProductCardFrame from "../components/ProductCardFrame";
import { getProductImages, getProductVariants } from "../api/sharedCatalogReads";
import { formatCardPrice, getCardOffer, isCardOutOfStock } from "../utils/productCardContent";
import CardAddControl from "../components/CardAddControl";
import useCartQuantities from "../hooks/useCartQuantities";
import useGridColumns from "../hooks/useGridColumns";
import {
  getWishlist,
  removeFromWishlist,
  addToCart,
  getCart,
} from "../api/physicalGoldApi";
import { resolveImageUrl } from "../utils/resolveImageUrl";

const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  goldBright: pgTheme.colors.primaryLight,
  goldMuted: pgTheme.colors.goldWash,
  goldBorder: pgTheme.colors.goldEdge,
  goldText: pgTheme.colors.primary,
  textPrimary: pgTheme.colors.text,
  textSecondary: pgTheme.colors.textMuted,
  textMuted: pgTheme.colors.textDisabled,
  border: pgTheme.colors.border,
  green: pgTheme.colors.success,
  red: pgTheme.colors.danger,
};

// ─── Resolve all possible field variations from API ───────────────────────────
const resolveItem = (raw) => ({
  wishlistId: raw.id || raw.wishlistId,
  productId:  raw.productId  || raw.product?.id,
  variantId:  raw.productVariantId || raw.productVariant?.id || raw.variantId,
  name: String(
    raw.product?.name ||
    raw.product?.productName ||
    raw.productName ||
    raw.name ||
    "Gold Product"
  ).trim(),
  price: raw.productVariant?.price || raw.product?.price || raw.price || 0,
  weight: raw.productVariant?.weight || raw.product?.weight || raw.weight || null,
  purity: raw.productVariant?.purity || raw.product?.purity || raw.purity || null,
  imageUrl: resolveImageUrl(raw.product?.imageUrl || raw.productVariant?.imageUrl || raw.imageUrl),
});

// ─── Single product card ──────────────────────────────────────────────────────
// Wrapped in memo, with every callback below a stable parent reference (see
// handleRemove/handleAddToCart/handleGoToCart/handleViewDetails) — that's
// what lets a wishlist action on one row skip re-rendering every other row.
const WishlistCard = React.memo(({ raw, onRemove, onAddToCart, onViewDetails, onChangeQty, removing, addingCart, inCart, cartQty, qtyBusy }) => {
  const item = resolveItem(raw);
  const { productId, variantId } = item;
  const [fetchedImage, setFetchedImage] = useState(null);
  const [lookup, setLookup] = useState(null);

  React.useEffect(() => {
    if (!productId || item.imageUrl) return;
    let active = true;
    getProductImages(productId).then((data) => {
      if (active) setFetchedImage({ productId, uri: resolveImageUrl(data?.frontViewUrl) });
    }).catch(() => {
      if (active) setFetchedImage({ productId, uri: null });
    });
    return () => { active = false; };
  }, [productId, item.imageUrl]);

  React.useEffect(() => {
    if (!productId) return;
    let active = true;
    getProductVariants(productId).then((response) => {
      const data = response?.data || response;
      const variants = data?.listVariantResponse || data?.variants || (Array.isArray(data) ? data : []);
      const variant = variantId ? variants.find((entry) => String(entry.id) === String(variantId)) : undefined;
      if (active) setLookup({ productId, variantId, variant });
    }).catch(() => {});
    return () => { active = false; };
  }, [productId, variantId]);

  const variant = lookup?.productId === productId && lookup?.variantId === variantId ? lookup.variant : raw.productVariant;
  const rawPrice = variant?.price || item.price;
  const outOfStock = isCardOutOfStock(variant?.status, variant?.stockQuantity)
    || isCardOutOfStock(raw.product?.status);

  return (
    <ProductCardFrame
      homeStyle
      name={item.name}
      weight={variant?.weight || item.weight}
      purity={variant?.purity || item.purity}
      price={formatCardPrice(rawPrice)}
      offer={getCardOffer(rawPrice, variant?.mrp)}
      status={outOfStock ? "Out of stock" : undefined}
      imageUri={item.imageUrl || (fetchedImage?.productId === productId ? fetchedImage.uri : null)}
      imageLoading={!item.imageUrl && !!productId && fetchedImage?.productId !== productId}
      onPress={() => onViewDetails?.(item, raw)}
      onWishlistPress={() => onRemove(item.wishlistId)}
      saved
      saving={removing}
    >
      <CardAddControl
        homeStyle
        name={item.name}
        outOfStock={outOfStock}
        disabled={removing}
        loading={addingCart}
        inCart={inCart}
        qty={cartQty || 1}
        qtyBusy={qtyBusy}
        onAdd={() => onAddToCart(raw, item)}
        onIncrement={() => onChangeQty(productId, variantId, 1)}
        onDecrement={() => onChangeQty(productId, variantId, -1)}
      />
    </ProductCardFrame>
  );
});

const PgWishlistScreen = ({ navigation }) => {
  const columns = useGridColumns();
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();
  const [items, setItems]                 = useState([]);
  const [loading, setLoading]             = useState(true);
  const [removingId, setRemovingId]       = useState(null);
  const [cartLoadingId, setCartLoadingId] = useState(null);
  const {
    cartQtyMap,
    cartVariantIds,
    refreshCart,
    changeCartQty,
    cartBusyVariant,
  } = useCartQuantities(userId);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      setLoading(true);
      getWishlist(userId)
        .then((data) => {
          if (!active) return;
          setItems(data || []);
          dispatch(setWishlistCount(data?.length || 0));
        })
        .catch(() => { if (active) setItems([]); })
        .finally(() => { if (active) setLoading(false); });

      refreshCart();
      return () => { active = false; };
    }, [userId, dispatch, refreshCart]),
  );

  // useCallback + stable references passed straight to WishlistCard below
  // (not wrapped in a fresh per-item arrow at the call site) is what lets
  // WishlistCard's React.memo actually skip re-rendering rows that didn't
  // change.
  const handleRemove = useCallback(
    async (wishlistId) => {
      setRemovingId(wishlistId);
      try {
        await removeFromWishlist(wishlistId);
        const updated = items.filter((w) => (w.id || w.wishlistId) !== wishlistId);
        setItems(updated);
        dispatch(setWishlistCount(updated.length));
      } catch (e) {
        Alert.alert("Error", e?.message || "Failed to remove");
      } finally {
        setRemovingId(null);
      }
    },
    [items, dispatch],
  );

  const handleAddToCart = useCallback(
    async (raw, item) => {
      if (!item.productId || !item.variantId) {
        Alert.alert("Error", "Product info missing");
        return;
      }
      setCartLoadingId(item.wishlistId);
      try {
        await addToCart(userId, item.productId, item.variantId, 1);
        await refreshCart(); // button turns into the − qty + stepper
      } catch (e) {
        Alert.alert("Error", e?.message || "Failed to add to cart");
      } finally {
        setCartLoadingId(null);
      }
    },
    [userId, refreshCart],
  );

  const handleGoToCart = useCallback(
    () => navigation.navigate("PgCart"),
    [navigation],
  );

  const handleViewDetails = useCallback(
    (item, raw) =>
      navigation.navigate("PgProductDetails", {
        productId: item.productId,
        product: raw.product || raw,
      }),
    [navigation],
  );

  // Group items into rows for the current screen width. Memoized so an unrelated re-render
  // (removingId/cartLoadingId/cartVariantIds changing for one row) doesn't
  // rebuild this array and force FlatList to re-render every row. Must run
  // before the early returns below — hooks can't be conditional. ──────────
  const rows = React.useMemo(() => {
    const r = [];
    for (let i = 0; i < items.length; i += columns) {
      const row = items.slice(i, i + columns);
      while (row.length < columns) row.push(null);
      r.push(row);
    }
    return r;
  }, [items, columns]);

  // ── Guest — needs login ──────────────────────────────────────────────────────
  if (!userId) {
    return (
      <PgLayout title="My Wishlist" showBack onBack={() => navigation.goBack()}>
        <PgGuestPrompt
          icon="heart-outline"
          title="Login to see your wishlist"
          subtitle="Save gold & silver items you love and find them here anytime."
        />
      </PgLayout>
    );
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <PgLayout title="My Wishlist" showBack onBack={() => navigation.goBack()}>
        <PgLoader label="Loading wishlist…" />
      </PgLayout>
    );
  }

  // ── Empty ────────────────────────────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <PgLayout title="My Wishlist" showBack onBack={() => navigation.goBack()}>
        <View style={s.center}>
          <View style={s.emptyCard}>
            <View style={s.emptyCircle}>
              <Ionicons name="heart-outline" size={34} color={C.gold} />
            </View>
            <Text style={s.emptyTitle}>Your Wishlist is Empty</Text>
            <Text style={s.emptySubtitle}>
              Save products you love to find them easily later
            </Text>
            <TouchableOpacity accessibilityRole="button"
              style={s.browseBtn}
              onPress={() => navigation.navigate("PgHome")}
              activeOpacity={0.8}
            >
              <Text style={s.browseBtnText}>Browse Products</Text>
            </TouchableOpacity>
          </View>
        </View>
      </PgLayout>
    );
  }

  return (
    <PgLayout title="My Wishlist" showBack onBack={() => navigation.goBack()}>
      <View style={s.container}>
        <FadeSlideIn style={{ flex: 1 }}>
        <FlatList
          data={rows}
          keyExtractor={(_, i) => String(i)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.listContent}
          ListHeaderComponent={
            <View style={s.header}>
              <Text accessibilityRole="header" style={s.headerTitle}>Saved Items</Text>
              <View style={s.countPill}>
                <Text style={s.countText}>{items.length}</Text>
              </View>
            </View>
          }
          renderItem={({ item: row }) => (
            <View style={s.row}>
              {row.map((raw, idx) => {
                if (!raw) return <View key="empty" style={s.col} />;
                const item = resolveItem(raw);
                return (
                  <View key={String(raw.id || raw.wishlistId || idx)} style={s.col}>
                    <WishlistCard
                      raw={raw}
                      removing={removingId === item.wishlistId}
                      addingCart={cartLoadingId === item.wishlistId}
                      inCart={cartVariantIds.has(String(item.variantId))}
                      cartQty={cartQtyMap[String(item.variantId)]?.qty}
                      qtyBusy={cartBusyVariant === String(item.variantId)}
                      onChangeQty={changeCartQty}
                      onRemove={handleRemove}
                      onAddToCart={handleAddToCart}
                      onGoToCart={handleGoToCart}
                      onViewDetails={handleViewDetails}
                    />
                  </View>
                );
              })}
            </View>
          )}
        />
        </FadeSlideIn>
      </View>
    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: pgTheme.colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: pgTheme.space.xl },
  listContent: {
    paddingHorizontal: pgTheme.layout.gutter,
    paddingTop: pgTheme.space.lg,
    paddingBottom: pgTheme.space.xl,
    backgroundColor: pgTheme.colors.background,
  },

  // ── Header ──────────────────────────────────────────────────────────────────
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    marginBottom: pgTheme.space.md,
  },
  headerTitle: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", color: C.textPrimary, letterSpacing: -0.3 },
  countPill: {
    backgroundColor: pgTheme.colors.primaryTint,
    borderRadius: pgTheme.radius.pill,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: pgTheme.space.xs,
  },
  countText: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: pgTheme.colors.goldInk },

  row: { flexDirection: "row", alignItems: "stretch", gap: pgTheme.space.md, marginBottom: pgTheme.space.lg },
  col: { flex: 1, minWidth: 0 },

  emptyCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    padding: pgTheme.space.xl,
    backgroundColor: C.card,
    borderRadius: pgTheme.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.cardBorder,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.11,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  emptyCircle: {
    width: 64,
    height: 64,
    borderRadius: pgTheme.radius.pill,
    backgroundColor: pgTheme.colors.primaryTint,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: pgTheme.space.lg,
  },
  emptyTitle: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "700", color: C.textPrimary, marginBottom: pgTheme.space.xs, textAlign: "center" },
  emptySubtitle: { fontSize: pgTheme.type.body.fontSize, color: C.textSecondary, textAlign: "center", marginBottom: pgTheme.space.xl, lineHeight: 20 },
  browseBtn: {
    backgroundColor: pgTheme.colors.buyNowBg,
    borderRadius: pgTheme.radius.md,
    minHeight: pgTheme.layout.touchTarget,
    justifyContent: "center",
    paddingHorizontal: pgTheme.space.xl,
    paddingVertical: pgTheme.space.sm,
  },
  browseBtnText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: pgTheme.colors.buyNowInk},
});

export default PgWishlistScreen;
