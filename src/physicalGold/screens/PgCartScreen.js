import * as pgTheme from "../theme";
import { formatPurity, getProductCardCopy } from "../utils/productCardContent";
import ProductImage from "../components/ProductImage";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Dimensions,
  useWindowDimensions,
  FlatList,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSelector, useDispatch } from "react-redux";
import { selectUserId } from "../../store/authSlice";
import { setCartCount } from "../../store/cartSlice";
import { apiPost, apiDelete } from "../../services/apiClient";
import { PHYSICAL_GOLD_BASE_URL } from "../../constants/api";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import PgGuestPrompt from "../components/PgGuestPrompt";
import FadeSlideIn from "../components/FadeSlideIn";
import GstWaiverModal from "../components/GstWaiverModal";
import BillDetailsCard from "../components/BillDetailsCard";
import { makingChargesPercent } from "../utils/makingCharges";
import PgQtyStepper from "../components/PgQtyStepper";
import { getCart, getProductImages, getUserAddresses } from "../api/physicalGoldApi";
import { performanceMonitor } from "../../utils/performanceMonitor";
import { FLATLIST_OPTIMIZATIONS, keyExtractor } from "../../utils/flatListOptimizations";

const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  goldLight: pgTheme.colors.primaryTint,
  goldMid: pgTheme.colors.primaryLight,
  goldDim: pgTheme.colors.goldWash,
  goldDimBorder: pgTheme.colors.goldEdge,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textMuted,
  navyLight: pgTheme.colors.textMuted,
  green: pgTheme.colors.success, // savings/FREE — ASKOXY.AI's softer green
  red: pgTheme.colors.danger,
  border: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
  surfaceAlt: pgTheme.colors.bg,
};


// ── Section Header ────────────────────────────────────────────────────────────
const toTitleCase = (text) =>
  String(text || "").toLowerCase().replace(/(^|\s|\()(\S)/g, (m, sep, ch) => sep + ch.toUpperCase());

const SAVE_GREEN = pgTheme.colors.success;

const SectionHeader = ({ title }) => (
  <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{toTitleCase(title)}</Text>
  </View>
);

// ── Summary Row ───────────────────────────────────────────────────────────────
const SummaryRow = ({ label, value, isFree }) => (
  <View style={styles.specRow}>
    <Text style={styles.specLabel}>{label}</Text>
    <Text style={isFree ? styles.specFree : styles.specValue}>{value}</Text>
  </View>
);

const getCartItemTotal = (item) => {
  const explicitTotal = Number(item?.totalPrice);
  if (item?.totalPrice != null && Number.isFinite(explicitTotal)) return explicitTotal;

  const unitPrice = Number(item?.price ?? item?.unitPrice ?? item?.variantPrice);
  if (!Number.isFinite(unitPrice)) return 0;
  const quantity = Number(item?.quantity);
  return unitPrice * (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
};

const getCartItemMrpTotal = (item) => Number(item?.mrp || 0) * (Number(item?.quantity) || 1);

// ── Cart Item Row — Image LEFT, Details RIGHT ─────────────────────────────────
// Size text for the subtitle — skipped when it just repeats the weight
// ("10 Gram" vs 10g), and "Gram" is only added to a bare number.
const getSizeLabel = (item) => {
  const size = String(item?.size ?? "").trim();
  if (!size) return null;
  const num = parseFloat(size);
  if (item?.weight != null && Number.isFinite(num) && num === Number(item.weight)) return null;
  return /[a-z]/i.test(size) ? size : `${size} Gram`;
};

const CartItemRow = ({ item, busy, imageUrl, onIncrement, onDecrement, onImagePress }) => {
  const { title, metadata } = getProductCardCopy(item.productName, item.weight, item.purity);
  const details = [metadata, getSizeLabel(item)].filter(Boolean).join(" · ");
  const lineTotal = getCartItemTotal(item);
  const mrpTotal = getCartItemMrpTotal(item);

  return (
    <View style={[styles.itemCard, busy && { opacity: 0.65 }]}>
      {busy && (
        <View style={styles.busyOverlay}>
          <ActivityIndicator size="small" color={C.gold} />
        </View>
      )}

      <TouchableOpacity
        accessibilityRole="button"
        style={styles.imageBox}
        onPress={imageUrl ? onImagePress : null}
        activeOpacity={imageUrl ? 0.8 : 1}
      >
        {imageUrl ? (
          <ProductImage uri={imageUrl} style={styles.productImage} />
        ) : (
          <View style={styles.imageFallback}>
            {item.weight ? (
              <>
                <Text style={styles.fallbackWeight}>{item.weight}g</Text>
                <View style={styles.fallbackDivider} />
                <Text style={styles.fallbackPurity}>{formatPurity(item.purity) || "—"}</Text>
              </>
            ) : (
              <Ionicons name="diamond-outline" size={20} color={pgTheme.colors.goldSoft} />
            )}
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.detailsCol}>
        <Text style={styles.itemName} numberOfLines={2}>{title}</Text>
        {details ? <Text style={styles.itemSubtitle}>{details}</Text> : null}

        <View style={styles.qtyTotalRow}>
          <PgQtyStepper
            qty={item.quantity ?? 1}
            loading={busy}
            onIncrement={onIncrement}
            onDecrement={onDecrement}
          />
          <View style={styles.lineTotal}>
            <Text style={styles.lineTotalValue}>₹{lineTotal.toLocaleString("en-IN")}</Text>
            {!!item.mrp && mrpTotal > lineTotal && (
              <View style={styles.offerRow}>
                <Text style={styles.offerStrike}>₹{mrpTotal.toLocaleString("en-IN")}</Text>
                <Text style={styles.offerPct}>
                  {Math.round(((mrpTotal - lineTotal) / mrpTotal) * 100)}% OFF
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

// ── Main Screen ───────────────────────────────────────────────────────────────
const PgCartScreen = ({ navigation }) => {
  const userId = useSelector(selectUserId);
  const dispatch = useDispatch();
  const { height } = useWindowDimensions();

  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [itemLoading, setItemLoading] = useState({});
  const [itemImages, setItemImages] = useState({});
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [billExpanded, setBillExpanded] = useState(false);

  const [totalCartValue, setTotalCartValue] = useState(0);
  const [totalGstCharges, setTotalGstCharges] = useState(0);
  const [totalMakingCharges, setTotalMakingCharges] = useState(0);
  const [totalHandlingCharges, setTotalHandlingCharges] = useState(null);
  const [totalPayableAmount, setTotalPayableAmount] = useState(0);
  const [totalDiscountAmount, setTotalDiscountAmount] = useState(0);
  const [totalDiscountPercentage, setTotalDiscountPercentage] = useState(0);

  // "100% GST Paid by OxyGold.ai" popup — same as the web cart: shown once
  // automatically when the cart has a discount, and again on tapping the
  // Discount row.
  const [showGstModal, setShowGstModal] = useState(false);
  const gstModalShownRef = useRef(false);

  // Distance-based delivery — mirrors the web cart: fetched by passing the
  // customer's default address (the first one with lat/long) as addressId
  // alongside the cart-info call. Falls back to 0/null when no address has
  // coordinates yet, same as web.
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(null);
  const [ratePerKm, setRatePerKm] = useState(null);
  const selectedAddressIdRef = useRef(null);

  useEffect(() => {
    cartItems.forEach((item) => {
      if (item.productId && !itemImages[item.productId]) {
        getProductImages(item.productId)
          .then((res) => setItemImages((p) => ({ ...p, [item.productId]: res?.frontViewUrl || null })))
          .catch(() => {});
      }
    });
  }, [cartItems]);

  const applyCartData = useCallback((data) => {
    setCartItems(data?.itemsInCart || []);
    setTotalCartValue(data?.totalCartValue || 0);
    setTotalGstCharges(data?.totalGstCharges || 0);
    setTotalMakingCharges(data?.totalMakingCharges ?? 0);
    setTotalHandlingCharges(data?.totalHandlingCharges ?? null);
    setTotalPayableAmount(data?.totalPayableAmount || 0);
    setTotalDiscountAmount(Number(data?.totalDiscountAmount ?? data?.discountAmount ?? 0) || 0);
    setTotalDiscountPercentage(Number(data?.totalDiscountPercentage ?? data?.discountPercentage ?? 0) || 0);
    setDeliveryFee(data?.deliveryFee || 0);
    setDeliveryDistanceKm(data?.deliveryDistanceKm ?? null);
    setRatePerKm(data?.ratePerKm ?? null);
    dispatch(setCartCount(data?.itemsInCart?.length || 0));
  }, [dispatch]);

  // Picks the same "preferred default" address the web cart uses: the first
  // address that actually has coordinates, falling back to the first address
  // overall (which then just won't produce a delivery fee).
  const resolveDefaultAddressId = useCallback(async () => {
    if (selectedAddressIdRef.current) return selectedAddressIdRef.current;
    try {
      const addresses = await getUserAddresses(userId);
      const preferred = addresses.find((a) => a.latitude && a.longitude) || addresses[0];
      selectedAddressIdRef.current = preferred?.id ?? null;
    } catch (e) {
      selectedAddressIdRef.current = null;
    }
    return selectedAddressIdRef.current;
  }, [userId]);

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    performanceMonitor.startMeasure("PgCartScreen");

    const load = async () => {
      try {
        const addressId = await resolveDefaultAddressId();
        if (!active) return;
        const data = await getCart(userId, addressId);
        if (active) applyCartData(data);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) {
          performanceMonitor.endMeasure("PgCartScreen");
          setLoading(false);
        }
      }
    };
    load();

    return () => { active = false; };
  }, [userId, applyCartData, resolveDefaultAddressId, loadAttempt]));

  const silentRefresh = async (cartId) => {
    try {
      const addressId = selectedAddressIdRef.current;
      const data = await getCart(userId, addressId);
      applyCartData(data);
    } catch {
      // Keep the last cart snapshot if the refresh fails.
    } finally {
      setItemLoading((p) => ({ ...p, [cartId]: false }));
    }
  };

  useEffect(() => {
    if (totalDiscountAmount <= 0 || cartItems.length === 0) {
      setShowGstModal(false);
      return;
    }
    if (gstModalShownRef.current) return;
    const timer = setTimeout(() => {
      setShowGstModal(true);
      gstModalShownRef.current = true;
    }, 600);
    return () => clearTimeout(timer);
  }, [totalDiscountAmount, cartItems.length]);

  const setBusy = (cartId, v) => setItemLoading((p) => ({ ...p, [cartId]: v }));

  const handleRemove = (item) => {
    Alert.alert("Remove Item", `Remove "${item.productName}" from cart?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove", style: "destructive",
        onPress: async () => {
          setBusy(item.cartId, true);
          try {
            await apiDelete(`${PHYSICAL_GOLD_BASE_URL}/cart/${item.cartId}`, { params: { userId } });
            await silentRefresh(item.cartId);
          } catch (err) {
            setBusy(item.cartId, false);
            Alert.alert("Error", err?.message || "Could not remove item. Please try again.");
          }
        },
      },
    ]);
  };

  const handleIncrement = async (item) => {
    setBusy(item.cartId, true);
    try {
      await apiPost(`${PHYSICAL_GOLD_BASE_URL}/cart/AddItemToCart`, {
        userId, productId: item.productId, productVariantId: item.productVariantId, quantity: 1,
      });
      await silentRefresh(item.cartId);
    } catch (err) {
      setBusy(item.cartId, false);
      Alert.alert("Error", err?.message || "Could not update quantity. Please try again.");
    }
  };

  const handleDecrement = async (item) => {
    if (item.quantity === 1) { handleRemove(item); return; }
    setBusy(item.cartId, true);
    try {
      await apiPost(`${PHYSICAL_GOLD_BASE_URL}/cart/decrementCartItems`, {
        userId, id: item.cartId, productId: item.productId, productVariantId: item.productVariantId, quantity: 1,
      });
      await silentRefresh(item.cartId);
    } catch (err) {
      setBusy(item.cartId, false);
      Alert.alert("Error", err?.message || "Could not update quantity. Please try again.");
    }
  };

  const handleCheckout = () => {
    if (!userId) {
      Alert.alert("Session Expired", "Please login again", [{ text: "OK", onPress: () => navigation.reset({ index: 0, routes: [{ name: "PgHome" }] }) }]);
      return;
    }
    navigation.navigate("PgCheckout", { cartTotal: grand, cartItems, cartHandling: totalHandlingCharges });
  };

  // ── Guest — needs login ──
  if (!userId) {
    return (
      <PgLayout title="My Cart" showBack onBack={() => navigation.goBack()} hideCart>
        <PgGuestPrompt
          icon="cart-outline"
          title="Login to see your cart"
          subtitle="Add gold & silver products to your cart and checkout securely."
        />
      </PgLayout>
    );
  }

  // ── Loading ──
  if (loading) {
    return (
      <PgLayout title="My Cart" showBack onBack={() => navigation.goBack()} hideCart>
        <PgLoader label="Loading cart..." />
      </PgLayout>
    );
  }

  // ── Empty state ──
  if (loadError || cartItems.length === 0) {
    return (
      <PgLayout title="My Cart" showBack onBack={() => navigation.goBack()} hideCart>
        <View style={styles.emptyState}>
          <View style={styles.emptyIconBox}>
            <Ionicons name={loadError ? "cloud-offline-outline" : "cart-outline"} size={32} color={C.gold} />
          </View>
          <Text style={styles.emptyTitle}>{loadError ? "Couldn't load your cart" : "Your Cart is Empty"}</Text>
          <Text style={styles.emptySubtitle}>
            {loadError ? "Check your connection and try again." : "Add gold products to get started"}
          </Text>
          <TouchableOpacity
            style={styles.browseBtn}
            accessibilityRole="button"
            onPress={loadError ? () => setLoadAttempt((attempt) => attempt + 1) : () => navigation.navigate("PgHome")}
            activeOpacity={0.85}
          >
            <Text style={styles.browseBtnText}>{loadError ? "Try again" : "Browse Store"}</Text>
          </TouchableOpacity>
        </View>
      </PgLayout>
    );
  }

  const subtotal = totalCartValue || cartItems.reduce((sum, item) => sum + getCartItemTotal(item), 0);
  const gst = totalGstCharges || 0;
  const making = Number(totalMakingCharges) || 0;
  const grand = totalPayableAmount || (
    Number(subtotal) + Number(gst) + making + (totalHandlingCharges ?? 0) + Number(deliveryFee) - totalDiscountAmount
  );
  // Cart displays the total before the handling charges applied at Checkout.
  const cartDisplayTotal = Math.max(0, Math.round((Number(grand) - Number(totalHandlingCharges ?? 0)) * 100) / 100);
  const isSilverCart = cartItems.some(
    (item) => /silver/i.test(String(item?.productName || "")) || /silver/i.test(String(item?.purity || "")),
  );

  return (
    <PgLayout title="My Cart" showBack onBack={() => navigation.goBack()} hideCart>
      <View style={styles.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
        >
        <FadeSlideIn>
          {/* ── Items list (heading inside the card) ── */}
          <View style={styles.listCard}>
            <SectionHeader title={`${cartItems.length} ITEM${cartItems.length > 1 ? "S" : ""} IN CART`} />
            <FlatList
              data={cartItems}
              keyExtractor={keyExtractor}
              scrollEnabled={false}
              renderItem={({ item, index }) => (
                <View>
                  <CartItemRow
                    item={item}
                    busy={!!itemLoading[item.cartId]}
                    imageUrl={itemImages[item.productId] || null}
                    onIncrement={() => handleIncrement(item)}
                    onDecrement={() => handleDecrement(item)}
                    onImagePress={() => { setSelectedImage(itemImages[item.productId]); setShowImageModal(true); }}
                  />
                  {index < cartItems.length - 1 && <View style={styles.itemDivider} />}
                </View>
              )}
              {...FLATLIST_OPTIMIZATIONS.cartList}
            />
          </View>
        </FadeSlideIn>
        </ScrollView>

        {/* ── Footer ── */}
        <View style={styles.footer}>
          {billExpanded && (
            <ScrollView style={[styles.billScroll, { maxHeight: height * 0.48 }]}>
              <BillDetailsCard
                style={styles.billCard}
                itemCount={cartItems.length}
                subtotal={subtotal}
                making={making}
                makingPercent={makingChargesPercent(cartItems, making, getCartItemTotal)}
                gst={gst}
                discount={totalDiscountAmount}
                deliveryFee={deliveryFee}
                deliveryDistanceKm={deliveryDistanceKm}
                ratePerKm={ratePerKm}
                total={cartDisplayTotal}
                onDiscountPress={() => setShowGstModal(true)}
              />
              <View style={styles.secureNoteRow}>
                <Ionicons name="shield-checkmark-outline" size={13} color={C.navyLight} />
                <Text style={styles.secureNoteText}>Secure & Encrypted Checkout</Text>
              </View>
            </ScrollView>
          )}
          <View style={styles.footerSummary}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={billExpanded ? "Hide bill details" : "View bill details"}
              accessibilityState={{ expanded: billExpanded }}
              style={styles.footerDetails}
              onPress={() => setBillExpanded((expanded) => !expanded)}
              activeOpacity={0.75}
            >
              <Text style={styles.footerLabel}>Grand Total</Text>
              <View style={styles.footerDetailsLink}>
                <Text style={styles.footerDetailsText}>Incl. taxes · {billExpanded ? "Hide details" : "View details"}</Text>
                <Ionicons name={billExpanded ? "chevron-up" : "chevron-forward"} size={13} color={C.gold} />
              </View>
            </TouchableOpacity>
            <Text style={styles.footerAmount}>
              ₹{cartDisplayTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
          <View style={styles.footerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.addMoreBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate("PgHome")}
            >
              <Text style={styles.addMoreText}>Add More</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.checkoutBtn}
              activeOpacity={0.85}
              onPress={handleCheckout}
            >
              <Text style={styles.checkoutBtnText}>Checkout</Text>
              <Ionicons name="arrow-forward" size={16} color={pgTheme.colors.onCheckoutCta} />
            </TouchableOpacity>
          </View>
        </View>

        <GstWaiverModal
          visible={showGstModal}
          onClose={() => setShowGstModal(false)}
          isSilver={isSilverCart}
          gstPercentage={totalDiscountPercentage}
          gstAmount={gst}
          waiverAmount={totalDiscountAmount}
          makingCharges={totalMakingCharges}
          basePrice={subtotal}
        />

        {/* ── Image Modal ── */}
        <Modal visible={showImageModal} transparent animationType="fade" onRequestClose={() => setShowImageModal(false)}>
          <View style={styles.modalOverlay}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" style={styles.modalClose} onPress={() => setShowImageModal(false)} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}>
              <Ionicons name="close" size={24} color={pgTheme.colors.onPrimary} />
            </TouchableOpacity>
            <ScrollView
              contentContainerStyle={styles.modalImageContainer}
              maximumZoomScale={3}
              minimumZoomScale={1}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
            >
              {selectedImage && <ProductImage uri={selectedImage} style={styles.modalImage} />}
            </ScrollView>
          </View>
        </Modal>
      </View>
    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Light grey page with white cards — same look as My Orders / Checkout.
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  scroll: { paddingTop: pgTheme.space.md, paddingBottom: pgTheme.space.xl },

  sectionHeader: { paddingHorizontal: pgTheme.space.md, paddingTop: pgTheme.space.md, paddingBottom: pgTheme.space.xs },
  sectionTitle: { fontSize: pgTheme.type.price.fontSize, fontWeight: "500", color: C.navy },

  // ── Items — flat full-width section (no boxed card) ──
  listCard: {
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: pgTheme.colors.divider,
  },
  itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: C.divider, marginHorizontal: pgTheme.space.md },

  // ── Item row: Image left + Details right ──
  itemCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: pgTheme.space.sm,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: pgTheme.space.sm,
    position: "relative",
  },

  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: pgTheme.colors.translucentCard,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },

  imageBox: {
    width: 64,
    aspectRatio: 1,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.bgSubtle,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    flexShrink: 0,
    position: "relative",
  },
  productImage: { width: "100%", height: "100%" },
  imageFallback: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: C.navy,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: pgTheme.colors.goldEdge,
  },
  fallbackWeight: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: pgTheme.colors.goldSoft },
  fallbackDivider: { width: 22, height: 1, backgroundColor: pgTheme.colors.goldEdge, marginVertical: 3 },
  fallbackPurity: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: pgTheme.colors.goldEdge, letterSpacing: 0.4 },

  // Details — right side, fills remaining width
  detailsCol: { flex: 1, minWidth: 0, gap: 2 },

  itemName: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navy },
  itemSubtitle: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight },

  // Qty stepper + line total — plain row, no boxed background
  qtyTotalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: pgTheme.space.sm,
    rowGap: pgTheme.space.xs,
  },
  qtyStepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: C.card,
    borderWidth: 1, borderColor: C.border,
    justifyContent: "center", alignItems: "center",
  },
  stepBtnOff: { backgroundColor: C.divider },
  stepBtnText: { fontSize: pgTheme.type.title.fontSize, fontWeight: "500", color: C.navy, lineHeight: 18 },
  qtyValue: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: C.navy, minWidth: 18, textAlign: "center" },

  lineTotal: { flexBasis: 72, flexGrow: 1, maxWidth: "100%", alignItems: "flex-end" },
  lineTotalValue: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.navy, textAlign: "right" },
  offerRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 5, marginTop: 2 },
  offerStrike: {
    fontSize: pgTheme.type.caption.fontSize,
    color: C.navyLight, // grey strike-through MRP (red was harsh)
    textDecorationLine: "line-through",
    fontWeight: "500",
  },
  offerPct: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: pgTheme.colors.success },

  // ── Summary card ──
  billScroll: { flexGrow: 0, marginBottom: pgTheme.space.xs },
  billCard: { marginHorizontal: pgTheme.layout.gutter },
  // Flat summary section; rows spaced rather than ruled.
  summaryCard: {
    backgroundColor: C.card,
    paddingBottom: 14,
  },
  priceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    paddingVertical: pgTheme.space.md,
    paddingHorizontal: pgTheme.space.lg,
    borderBottomWidth: 1,
    borderBottomColor: pgTheme.colors.divider,
  },
  priceHeaderText: { fontSize: pgTheme.type.title.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  priceBody: { paddingHorizontal: pgTheme.space.lg, paddingTop: 6 },
  priceDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: pgTheme.colors.border,
    marginVertical: pgTheme.space.sm,
  },
  savingsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: pgTheme.space.lg,
    marginTop: pgTheme.space.sm,
    paddingVertical: 9,
    paddingHorizontal: pgTheme.space.md,
    backgroundColor: pgTheme.colors.successTint,
    borderRadius: pgTheme.radius.sm,
  },
  savingsText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: SAVE_GREEN },
  specRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 7 },
  specDivider: { height: 0 },
  specLabel: { fontSize: pgTheme.type.label.fontSize, color: C.navyMid },
  specValue: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: C.navy },
  specFree: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: C.green },
  discountLabelRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs },
  discountText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: pgTheme.colors.offer },
  strikeValue: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, textDecorationLine: "line-through" },
  deliveryRateNote: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, textAlign: "right", marginTop: -3, marginBottom: 6 },
  grandRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: pgTheme.space.xs,
  },
  grandLabel: { fontSize: pgTheme.type.price.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  grandValue: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  secureNoteRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 5, marginTop: 14, marginBottom: 6,
  },
  secureNoteText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: C.navyLight },

  // ── Footer ──
  footer: {
    backgroundColor: pgTheme.colors.footerBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.border,
    borderTopLeftRadius: pgTheme.radius.lg,
    borderTopRightRadius: pgTheme.radius.lg,
    paddingVertical: pgTheme.space.sm,
  },
  footerSummary: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: pgTheme.layout.gutter,
    gap: pgTheme.space.sm,
  },
  footerDetails: { flex: 1, minHeight: pgTheme.layout.touchTarget, justifyContent: "center", gap: 2 },
  footerLabel: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navyLight },
  footerDetailsLink: { flexDirection: "row", alignItems: "center", gap: 2 },
  footerDetailsText: { flexShrink: 1, fontSize: pgTheme.type.caption.fontSize, fontWeight: "600", color: C.gold },
  footerAmount: {
    maxWidth: "55%",
    flexShrink: 1,
    textAlign: "right",
    fontSize: pgTheme.type.display.fontSize,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: C.navy,
  },
  footerActions: { flexDirection: "row", gap: pgTheme.space.sm, paddingHorizontal: pgTheme.layout.gutter, marginTop: pgTheme.space.xs },
  addMoreBtn: {
    flex: 1,
    minHeight: pgTheme.layout.touchTarget,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.primaryBorder,
    justifyContent: "center",
    alignItems: "center",
    padding: pgTheme.space.xs,
  },
  addMoreText: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.gold, textAlign: "center" },
  checkoutBtn: {
    minHeight: pgTheme.layout.touchTarget,
    flex: 1.4,
    flexDirection: "row",
    gap: pgTheme.space.xs,
    backgroundColor: pgTheme.colors.checkoutCta,
    borderRadius: pgTheme.radius.md,
    justifyContent: "center",
    alignItems: "center",
    padding: pgTheme.space.xs,
  },
  checkoutBtnText: { flexShrink: 1, fontSize: pgTheme.type.price.fontSize, fontWeight: "700", color: pgTheme.colors.onCheckoutCta, textAlign: "center" },

  // ── Empty state ──
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 80, paddingHorizontal: pgTheme.space.xl },
  emptyIconBox: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: C.goldLight,
    justifyContent: "center", alignItems: "center", marginBottom: pgTheme.space.lg,
  },
  emptyTitle: { fontSize: pgTheme.type.title.fontSize, fontWeight: "600", color: C.navy, marginBottom: 6 },
  emptySubtitle: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight, marginBottom: pgTheme.space.xl, textAlign: "center" },
  browseBtn: {
    backgroundColor: pgTheme.colors.buyNowBg, borderRadius: 13, paddingHorizontal: 28, paddingVertical: 14,
  },
  browseBtnText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: pgTheme.colors.buyNowInk, letterSpacing: 0.1 },

  // ── Image Modal ──
  modalOverlay: { flex: 1, backgroundColor: pgTheme.colors.imageBackdrop, justifyContent: "center", alignItems: "center" },
  modalClose: { position: "absolute", top: 50, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: pgTheme.colors.onDarkBorder, justifyContent: "center", alignItems: "center" },
  modalCloseText: { fontSize: pgTheme.type.display.fontSize, color: pgTheme.colors.onPrimary, fontWeight: "300" },
  modalImageContainer: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 80 },
  modalImage: { width: Dimensions.get("window").width * 0.9, height: Dimensions.get("window").height * 0.7 },
});

export default PgCartScreen;
