import * as pgTheme from "../theme";
import { getProductCardCopy } from "../utils/productCardContent";
import ProductImage from "../components/ProductImage";
/**
 * Physical Gold Checkout Screen
 * UI updated to match PgCartScreen design system exactly.
 * No functional changes — only styles updated.
 */

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { selectUserId, selectAccessToken } from "../../store/authSlice";
import CheckoutPaymentPanel, { PaymentMethodPicker } from "../components/CheckoutPaymentPanel";
import useCheckoutCoupons from "../hooks/useCheckoutCoupons";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import { apiPost, apiDelete } from "../../services/apiClient";
import { PHYSICAL_GOLD_BASE_URL } from "../../constants/api";
import {
  getUserProfile,
  getUserAddresses,
  createOrder,
  deleteAddress,
  getCart,
  getProductImages,
  getWalletBalance,
  fetchWalletUtrDetails,
  saveUserConsent,
  fetchCampaignDetail,
  fetchCampaignEligibleProducts,
  fetchMyParticipation,
  clearCartInflight,
} from "../api/physicalGoldApi";
import { analyzeCampaignCart, campaignCartProgress } from "../components/campaigns/campaignEntry";
import {
  confirmCampaignAvailability,
  formatDateTime,
  nextCampaignRefresh,
  sameId,
} from "../components/campaigns/campaignUi";
import { ProgressFill } from "../components/campaigns/motion";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import CouponsSheet from "../components/CouponsSheet";
import CouponAppliedToast from "../components/CouponAppliedToast";
import BillDetailsCard from "../components/BillDetailsCard";
import PaymentFeeNotice from "../components/PaymentFeeNotice";
import { PICKUP_CENTRE } from "../utils/pickupCentre";
import { ONLINE_FEE_PERCENT, onlinePaymentFee } from "../utils/onlinePaymentFee";
import { makingChargesPercent } from "../utils/makingCharges";
import PgQtyStepper from "../components/PgQtyStepper";
import { logger } from '../../utils/logger';
import useAppActive from "../hooks/useAppActive";

import DiscountBadge from "../components/DiscountBadge";
// Every eligible product of a campaign, read in normal-sized pages (the
// endpoint rejects one oversized page). Read-only; capped at 20 pages.
async function loadAllEligible(campaignId) {
  const all = [];
  for (let page = 0; page < 20; page += 1) {
    const res = await fetchCampaignEligibleProducts(campaignId, page, 50);
    const rows = Array.isArray(res?.content) ? res.content : [];
    all.push(...rows);
    if (res?.last !== false || rows.length === 0) break;
  }
  return all;
}

// ─── Design Tokens (mirrors PgCartScreen exactly) ────────────────────────────
// Same delivery notice as the website checkout (fixed text there too).
const DELIVERY_ETA = "10–14 days";

const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  goldLight: pgTheme.colors.primaryTint,
  goldMid: pgTheme.colors.primaryLight,
  goldDim: pgTheme.colors.goldWash,
  goldDimBorder: pgTheme.colors.goldEdge,
  navy: pgTheme.colors.text,
  navyMid: pgTheme.colors.textNeutral,
  navyLight: pgTheme.colors.textMuted,
  green: pgTheme.colors.success,
  greenBg: pgTheme.colors.successTint,
  greenBorder: pgTheme.colors.successTint,
  red: pgTheme.colors.danger,
  redBg: pgTheme.colors.dangerTint,
  redBorder: pgTheme.colors.dangerTint,
  border: pgTheme.colors.border,
  divider: pgTheme.colors.divider,
  surfaceAlt: pgTheme.colors.bg,
  grey: pgTheme.colors.border,
  warn: pgTheme.colors.warning,
  warnBg: pgTheme.colors.warningTint,
  warnBorder: pgTheme.colors.warning,
};

const PAGE_BG = "transparent"; // cream paper page (from PgLayout); cards stay white with a hairline outline
// Thin grey band between flat sections (instead of boxed cards).
const SECTION_GAP = pgTheme.colors.bgSubtle;
const SAVE = pgTheme.colors.offer;


// ─── Section Header (same as PgCartScreen) ───────────────────────────────────
const toTitleCase = (text) =>
  String(text || "").toLowerCase().replace(/(^|\s|\()(\S)/g, (m, sep, ch) => sep + ch.toUpperCase());

const SectionHeader = ({ title, sentence = false }) => (
  <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{sentence ? title : toTitleCase(title)}</Text>
  </View>
);

const getCheckoutItemTotal = (item) => {
  const total = Number(item?.totalPrice);
  if (item?.totalPrice != null && Number.isFinite(total)) return total;
  const price = Number(item?.price ?? item?.unitPrice ?? item?.variantPrice);
  if (!Number.isFinite(price)) return 0;
  const quantity = Number(item?.quantity);
  return price * (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
};

// Original price for the line (MRP × qty) — shown struck through, like the Cart.
const getCheckoutItemMrpTotal = (item) => Number(item?.mrp || 0) * (Number(item?.quantity) || 1);

// Display name only (never sent to the API): same clean title as the cards.
const getCheckoutItemName = (item) =>
  getProductCardCopy(
    item?.productName || item?.name || item?.product?.productName || item?.product?.name || "Gold product",
    item?.weight ?? item?.variant?.weight,
    item?.purity ?? item?.variant?.purity,
  ).title;

const getCheckoutItemDetails = (item) => {
  const weight = item?.weight ?? item?.variant?.weight;
  const purity = item?.purity ?? item?.variant?.purity;
  const rawSize = String(item?.size ?? item?.variant?.size ?? "").trim();
  // Skip a size that just repeats the weight ("10 Gram" vs 10g).
  const sizeNum = parseFloat(rawSize);
  const size =
    rawSize && !(weight != null && Number.isFinite(sizeNum) && sizeNum === Number(weight))
      ? (/[a-z]/i.test(rawSize) ? rawSize : `${rawSize} Gram`)
      : null;
  return [purity, weight != null ? `${weight}g` : null, size]
    .filter(Boolean)
    .join(" · ");
};

// ─── Main Component ───────────────────────────────────────────────────────────
const PgCheckoutScreen = ({ navigation, route }) => {
  const userId = useSelector(selectUserId);
  // Campaign re-checks run only while Checkout is on screen and the app is in
  // front (not behind the payment screen or in the background).
  const checkoutFocused = useIsFocused();
  const appActive = useAppActive();
  const campaignLive = checkoutFocused && appActive;
  const eligibleAtRef = useRef({ id: null, at: 0 }); // eligible list: reloaded at most every 5 min
  const accessToken = useSelector(selectAccessToken);
  const { cartTotal: routeCartTotal, cartItems: routeCartItems, cartHandling: routeCartHandling, campaignId: routeCampaignId } = route?.params || {};

  const [loading, setLoading] = useState(true);
  // Full-screen loader only on the first load; returning to Checkout (e.g. from
  // Manage address) refreshes in place. Place Order waits for that refresh.
  const loadedOnceRef = useRef(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  // Synchronous guard: two quick taps on "Place Order" can open two confirm
  // dialogs before checkoutLoading re-renders the button as disabled, and
  // confirming both would create two orders.
  const orderInFlightRef = useRef(false);
  const [addresses, setAddresses] = useState([]);
  const hadAddressesRef = useRef(false);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  // "DELIVERY" | "SELF_PICKUP" — how the customer receives the order (website checkout).
  const [collectionType, setCollectionType] = useState("DELIVERY");
  const pickup = collectionType === "SELF_PICKUP";
  const [showAllAddresses, setShowAllAddresses] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState(null);
  // Online payment (Cashfree) by default; Wallet as the other option (no COD, as on the website)
  // are also selectable.
  const [paymentMode, setPaymentMode] = useState("CASHFREE");
  const [walletBalance, setWalletBalance] = useState(null);
  const [consentTaken, setConsentTaken] = useState(true);
  const [consentModalVisible, setConsentModalVisible] = useState(false);
  const [mobileConsent, setMobileConsent] = useState(true);
  const [emailConsent, setEmailConsent] = useState(true);
  const [savingConsent, setSavingConsent] = useState(false);
  const [profileComplete, setProfileComplete] = useState(false);
  const [isTestUser, setIsTestUser] = useState(false);

  // Store cart data in state so it persists when navigating back
  const [cartTotal, setCartTotal] = useState(routeCartTotal || 0);
  const [cartItems, setCartItems] = useState(routeCartItems || []);
  const [cartSubtotal, setCartSubtotal] = useState(0);
  const [cartGst, setCartGst] = useState(0);
  const [cartMaking, setCartMaking] = useState(0);
  const [cartHandling, setCartHandling] = useState(routeCartHandling ?? null);
  const [cartDiscount, setCartDiscount] = useState(0);

  const {
    availableCoupons, couponsLoading, appliedCoupon, applyingCouponCode, couponError, setCouponError,
    showCouponsSheet, setShowCouponsSheet, couponInput, setCouponInput, couponDiscount, bestCouponSaving,
    loadCoupons, handleApplyCoupon, handleRemoveCoupon,
  } = useCheckoutCoupons({ userId, cartTotal, cartSubtotal });

  // "Coupon applied" confirmation: only after the customer taps Apply (not on
  // the silent re-check when the cart changes). Display only.
  const couponTapRef = useRef(null); // code the customer just tapped Apply on
  const [couponToast, setCouponToast] = useState(null);
  const applyCouponWithToast = useCallback((code) => {
    couponTapRef.current = String(code || "").trim().toUpperCase() || null;
    return handleApplyCoupon(code);
  }, [handleApplyCoupon]);
  useEffect(() => {
    if (!couponTapRef.current || applyingCouponCode) return undefined;
    const tapped = couponTapRef.current;
    couponTapRef.current = null;
    // Failed apply: the coupon shown (if any) is not the one just tapped — no popup.
    if (!appliedCoupon?.couponCode || String(appliedCoupon.couponCode).toUpperCase() !== tapped) return undefined;
    // Let the coupon sheet finish closing before the confirmation appears.
    const t = setTimeout(() => setCouponToast(appliedCoupon.couponCode), 300);
    return () => clearTimeout(t);
  }, [applyingCouponCode, appliedCoupon]);

  // ── Lucky draw checkout (website CartSlider campaign banner) ──
  const campaignId = routeCampaignId ? Number(routeCampaignId) : null;
  const [campaignDetail, setCampaignDetail] = useState(null);
  const [campaignEligible, setCampaignEligible] = useState(null);
  const [drawProgress, setDrawProgress] = useState(null);

  // Load the campaign + its eligible variants, then this draw's verified progress.
  // Re-checks at the next purchase-window boundary (at most every 30s).
  useEffect(() => {
    if (!campaignId) {
      setCampaignDetail(null);
      setCampaignEligible(null);
      setDrawProgress(null);
      return undefined;
    }
    if (!campaignLive) return undefined; // paused; refreshes again on return
    let active = true;
    let timer;
    const refresh = async () => {
      let delay = 30000;
      const started = Date.now();
      try {
        const last = eligibleAtRef.current;
        const eligibleStale = !sameId(last.id, campaignId) || Date.now() - last.at > 5 * 60 * 1000;
        const [detail, eligibleRes] = await Promise.all([
          fetchCampaignDetail(campaignId),
          eligibleStale ? loadAllEligible(campaignId).catch(() => null) : Promise.resolve(null),
        ]);
        if (!active) return;
        if (!detail || !sameId(detail.campaignId, campaignId)) throw new Error("Campaign mismatch");
        const parsed = Date.parse(detail.serverTime);
        const serverNow = Number.isFinite(parsed) ? parsed + Math.max(0, Date.now() - started) : Date.now();
        setCampaignDetail(detail);
        if (eligibleRes) {
          eligibleAtRef.current = { id: campaignId, at: Date.now() };
          setCampaignEligible(eligibleRes);
        }
        delay = nextCampaignRefresh(detail, serverNow);
        const drawId = detail.currentDrawId;
        // Same gate as the website cart (participationAvailability OPEN): the
        // stricter campaignPurchaseOpen check hid valid progress. Display only.
        if (!userId || !drawId || detail.participationAvailability !== "OPEN") {
          setDrawProgress(null);
        } else {
          const part = await fetchMyParticipation(campaignId, drawId).catch(() => null);
          if (!active) return;
          setDrawProgress(part && sameId(part.campaignId, campaignId) && sameId(part.drawId, drawId) ? part : null);
        }
      } catch {
        if (active) setDrawProgress(null);
      } finally {
        if (active) timer = setTimeout(refresh, delay);
      }
    };
    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [campaignId, userId, campaignLive]);

  const campaignAnalysis = useMemo(
    () => (campaignId && campaignEligible ? analyzeCampaignCart(cartItems, campaignEligible) : null),
    [campaignId, campaignEligible, cartItems],
  );
  const campaignProgress = campaignAnalysis?.canCheckout
    ? campaignCartProgress(drawProgress, campaignAnalysis.cartGrams)
    : null;

  // Leave the lucky draw flow and place a normal order instead.
  const exitCampaignCheckout = useCallback(() => {
    navigation.setParams({ campaignId: undefined });
  }, [navigation]);

  const [cartItemImages, setCartItemImages] = useState({});
  const [cartUpdating, setCartUpdating] = useState({});

  // Distance-based delivery — same as PgCartScreen: recomputed by the
  // backend whenever we pass the currently-selected address's id, so this
  // updates automatically if the user switches addresses.
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(null);
  const [ratePerKm, setRatePerKm] = useState(null);

  useEffect(() => {
    let active = true;
    cartItems.forEach((item) => {
      const productId = item?.productId ?? item?.product?.id;
      const inlineImage = item?.imageUrl || item?.productImage || item?.frontViewurl || item?.product?.imageUrl || item?.product?.image || item?.product?.frontViewurl;
      if (!productId || inlineImage) return;
      getProductImages(productId)
        .then((images) => {
          const imageUrl = images?.frontViewUrl || images?.topViewUrl || images?.backViewUrl || null;
          if (active && imageUrl) {
            setCartItemImages((current) => ({ ...current, [String(productId)]: imageUrl }));
          }
        })
        .catch(() => {});
    });
    return () => { active = false; };
  }, [cartItems]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadCheckoutData(() => active);
      loadCoupons();
      return () => { active = false; };
    }, [userId, loadCoupons]),
  );

  // What the user actually pays once the coupon is taken off.
  // Cart emptied (last item removed here, or emptied elsewhere) — there's
  // nothing to check out, so leave Checkout for the Cart, which shows its
  // "Your Cart is Empty" state. Goes back if we came from the Cart, otherwise
  // replaces this screen with it (e.g. Buy Now from Home).
  const leftEmptyRef = useRef(false);
  useEffect(() => {
    if (loading || leftEmptyRef.current) return;
    if (cartItems && cartItems.length > 0) return;
    leftEmptyRef.current = true;
    const routes = navigation.getState?.()?.routes || [];
    const prev = routes[routes.length - 2]?.name;
    if (prev === "PgCart") navigation.goBack();
    else navigation.replace("PgCart");
  }, [loading, cartItems]);

  const payableAmount = Math.max(0, Number(cartTotal || 0) - couponDiscount);
  // OXYGOLD.AI (website) offers no Cash on Delivery: Online and Wallet only.
  const codAvailable = false;
  // Online payment carries the 2% fee (website checkout); wallet and COD don't.
  // Lucky draw orders can be paid online or from the wallet too (website checkout).
  const effectiveMode = paymentMode;
  const onlineFee = onlinePaymentFee(payableAmount, effectiveMode);
  const totalToPay = Math.round((payableAmount + onlineFee) * 100) / 100;

  // COD is never offered: never leave it selected.
  useEffect(() => {
    if (!codAvailable && paymentMode === "COD") setPaymentMode("CASHFREE");
  }, [codAvailable, paymentMode]);
  const applyCartData = (cart) => {
    setCartItems(cart?.itemsInCart || []);
    setCartTotal(cart?.totalPayableAmount || 0);
    setCartSubtotal(cart?.totalCartValue || 0);
    setCartGst(cart?.totalGstCharges || 0);
    setCartMaking(cart?.totalMakingCharges || 0);
    setCartHandling(cart?.totalHandlingCharges ?? null);
    setCartDiscount(cart?.totalDiscountAmount || 0);
    setDeliveryFee(cart?.deliveryFee || 0);
    setDeliveryDistanceKm(cart?.deliveryDistanceKm ?? null);
    setRatePerKm(cart?.ratePerKm ?? null);
  };

  const refreshCartAfterEdit = async () => {
    // Self-pickup: cart without an address, so no delivery fee.
    applyCartData(await getCart(userId, pickup ? undefined : selectedAddressId));
  };

  const updateCheckoutItem = async (item, action) => {
    const itemKey = String(item?.cartId ?? item?.productVariantId ?? item?.id);
    const quantity = Number(item?.quantity) || 1;
    if (!itemKey || itemKey === "undefined") return;
    setCartUpdating((current) => ({ ...current, [itemKey]: true }));
    try {
      if (action === "remove") {
        if (!item?.cartId) throw new Error("This cart item cannot be removed right now.");
        clearCartInflight();
        await apiDelete(`${PHYSICAL_GOLD_BASE_URL}/cart/${item.cartId}`, { params: { userId } });
      } else if (action === "increment") {
        const productId = item?.productId ?? item?.product?.id;
        const variantId = item?.productVariantId ?? item?.variantId ?? item?.variant?.id;
        if (!productId || !variantId) throw new Error("Product details are missing. Please refresh the cart.");
        clearCartInflight();
        await apiPost(`${PHYSICAL_GOLD_BASE_URL}/cart/AddItemToCart`, {
          userId,
          productId,
          productVariantId: variantId,
          quantity: 1,
        });
      } else {
        if (quantity <= 1) return;
        clearCartInflight();
        await apiPost(`${PHYSICAL_GOLD_BASE_URL}/cart/decrementCartItems`, {
          userId,
          id: item.cartId,
          productId: item.productId ?? item?.product?.id,
          productVariantId: item.productVariantId ?? item.variantId ?? item?.variant?.id,
          quantity: 1,
        });
      }
      await refreshCartAfterEdit();
    } catch (error) {
      Alert.alert("Cart Update Failed", error?.message || "Please try again.");
    } finally {
      setCartUpdating((current) => ({ ...current, [itemKey]: false }));
    }
  };

  const confirmRemoveCheckoutItem = (item) => {
    Alert.alert(
      "Remove Item",
      `Remove "${getCheckoutItemName(item)}" from your cart?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => updateCheckoutItem(item, "remove") },
      ],
    );
  };

  const loadCheckoutData = async (isActive) => {
    if (!userId) {
      setLoading(false);
      return;
    }
    if (loadedOnceRef.current) setRefreshingData(true);
    else setLoading(true);
    try {
      const [profileRes, addrRes, cartRes, walletRes, utrRes] = await Promise.allSettled([
        getUserProfile(userId),
        getUserAddresses(userId),
        getCart(userId),
        getWalletBalance(userId),
        fetchWalletUtrDetails(userId),
      ]);
      if (!isActive()) return;

      // Same balance as the website checkout: the approved amount from the UTR
      // details (transactionAmount), else the getWallet balance.
      {
        const raw = utrRes.status === "fulfilled"
          ? utrRes.value?.transactionAmount ?? utrRes.value?.data?.transactionAmount
          : undefined;
        const approved = Number(raw);
        if (raw !== undefined && raw !== null && Number.isFinite(approved)) {
          setWalletBalance(Math.round(approved * 100) / 100);
        } else if (walletRes.status === "fulfilled") {
          setWalletBalance(Number(walletRes.value?.balance ?? walletRes.value ?? 0));
        }
      }

      if (profileRes.status === "fulfilled") {
        const p =
          profileRes.value?.body ||
          profileRes.value?.data?.body ||
          profileRes.value?.data ||
          profileRes.value;
        setConsentTaken(p?.consentTaken !== false);
        setIsTestUser(Boolean(p?.testUser));
        
        // Required: first name, last name, gender, WhatsApp number and email
        // (mobile is the login number). PAN is optional.
        const hasFirstName = !!p?.firstName;
        const hasLastName = !!p?.lastName;
        const hasEmail = !!p?.email;
        const hasGender = !!p?.gender;
        const hasWhatsapp = !!(p?.whatsappNumber || p?.whatsAppNumber);
        const isComplete = hasFirstName && hasLastName && hasEmail && hasGender && hasWhatsapp;
        
        setProfileComplete(isComplete);
        
        if (!isComplete) {
          Alert.alert(
            "Profile Incomplete",
            "Please complete your profile to proceed with checkout.",
            [{ text: "OK" }]
          );
        }
      }

      if (addrRes.status === "fulfilled") {
        const list = (addrRes.value || []).map((a) => ({
          id: String(a.id),
          type: a.type || "Home",
          flatNo: a.flatNo || "",
          landMark: a.landMark || "",
          address: a.address || "",
          city: a.city || "",
          area: a.area || "",
          pinCode: a.pincode || a.pinCode || "",
          state: a.state || "",
          latitude: a.latitude || "",
          longitude: a.longitude || "",
        }));

        if (list.length > 0) {
          hadAddressesRef.current = true;
          setAddresses(list);
          // Same "preferred default" as PgCartScreen — the first address that
          // actually has coordinates, not just list[0] — so both screens
          // compute delivery against the same address and show the same total.
          setSelectedAddressId((prev) => {
            if (prev && list.some((a) => a.id === prev)) return prev;
            const preferred = list.find((a) => a.latitude && a.longitude) || list[0];
            return preferred.id;
          });
        } else if (!hadAddressesRef.current) {
          // Only a genuinely new user (never had addresses loaded) hits the
          // empty-state prompt — a refetch that transiently returns empty
          // right after checkout must not wipe an already-known-good list.
          setAddresses([]);
          Alert.alert(
            "No Address Found",
            "Please add a delivery address to proceed with checkout.",
            [
              {
                text: "OK",
                onPress: () => navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" })
              }
            ]
          );
        } else {
        }
      }

      // Fetch cart data from API
      if (cartRes.status === "fulfilled") {
        applyCartData(cartRes.value);
      } else if (routeCartTotal && routeCartItems) {
        // Fallback to route params if API fails
        setCartItems(routeCartItems);
        setCartTotal(routeCartTotal);
      }
    } catch (err) {
      logger.error("[Checkout] loadCheckoutData error:", err.message);
    } finally {
      if (isActive()) {
        loadedOnceRef.current = true;
        setLoading(false);
      }
      setRefreshingData(false);
    }
  };

  // Re-fetches the cart with the selected address's id so delivery fee/km
  // stay correct — runs once selectedAddressId is first known, and again
  // whenever the user picks a different saved address.
  // Self-pickup re-fetches the cart without an address (the server drops the
  // delivery fee); switching back to delivery re-reads it for the address.
  useEffect(() => {
    if (!userId || (!pickup && !selectedAddressId)) return;
    let active = true;
    getCart(userId, pickup ? undefined : selectedAddressId)
      .then((cart) => {
        if (active) applyCartData(cart);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [userId, selectedAddressId, pickup]);

  const handleDeleteAddress = async (addressId) => {
    Alert.alert(
      "Delete Address",
      "Are you sure you want to delete this address?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeletingAddressId(addressId);
            try {
              await deleteAddress(userId, addressId);
              
              // Remove from local state
              const updatedAddresses = addresses.filter(a => a.id !== addressId);
              setAddresses(updatedAddresses);
              
              // If deleted address was selected, select first remaining address
              if (selectedAddressId === addressId) {
                setSelectedAddressId(updatedAddresses.length > 0 ? updatedAddresses[0].id : null);
              }
              
              Alert.alert("Success", "Address deleted successfully");
            } catch (error) {
              Alert.alert("Error", error?.message || "Failed to delete address");
            } finally {
              setDeletingAddressId(null);
            }
          },
        },
      ],
    );
  };

  const handlePay = async () => {
    if (!accessToken) {
      Alert.alert("Session Expired", "Please login again", [
        { text: "OK", onPress: () => navigation.reset({ index: 0, routes: [{ name: "PgHome" }] }) },
      ]);
      return;
    }
    if (!profileComplete) {
      Alert.alert(
        "Complete Your Profile",
        "Please fill your profile details before placing an order.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Go to Profile",
            onPress: () => navigation.navigate("PgProfile", { returnTo: "PgCheckout" }),
          },
        ],
      );
      return;
    }
    if (!pickup && !selectedAddressId) {
      Alert.alert(
        "Add Delivery Address",
        "Please add a delivery address to continue.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Add Address",
            onPress: () => navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" }),
          },
        ],
      );
      return;
    }
    if (!cartItems || cartItems.length === 0) {
      Alert.alert(
        "Empty Cart",
        "Your cart is empty. Please add items to cart first.",
        [{ text: "OK", onPress: () => navigation.navigate("PgCart") }],
      );
      return;
    }
    if (campaignId && campaignAnalysis && !campaignAnalysis.canCheckout) {
      Alert.alert(
        "Not Eligible for Lucky Draw",
        campaignAnalysis.blockingReason,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Continue as Standard Order", onPress: exitCampaignCheckout },
        ],
      );
      return;
    }
    if (!consentTaken) {
      setConsentModalVisible(true);
      return;
    }
    proceedToConfirmOrder();
  };

  const proceedToConfirmOrder = () => {
    if (paymentMode === "WALLET" && (walletBalance == null || walletBalance < payableAmount)) {
      Alert.alert(
        "Insufficient Wallet Balance",
        `Your wallet balance is ₹${Number(walletBalance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Please add funds to your wallet or choose Online Payment.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Add Funds", onPress: () => navigation.navigate("PgWallet") },
        ],
      );
      return;
    }
    const paymentLabel =
      paymentMode === "COD"
        ? "Cash on Delivery"
        : paymentMode === "WALLET"
          ? "OXYGOLD Wallet"
          : "Online Payment";
    Alert.alert(
      "Confirm Order",
      `Are you sure you want to place this order?\n\nTotal Amount: ₹${Number(totalToPay || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${onlineFee > 0 ? ` (incl. ${ONLINE_FEE_PERCENT}% online fee)` : ""}${appliedCoupon ? `\nCoupon: ${appliedCoupon.couponCode} (-₹${couponDiscount.toLocaleString("en-IN")})` : ""}\nPayment: ${paymentLabel}`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm Order", onPress: () => processOrder() },
      ],
    );
  };

  const handleSaveConsent = async () => {
    setSavingConsent(true);
    try {
      await saveUserConsent({ mobileConsent, emailConsent }).catch(() => {});
      setConsentTaken(true);
      setConsentModalVisible(false);
      proceedToConfirmOrder();
    } finally {
      setSavingConsent(false);
    }
  };

  const handleSkipConsent = () => {
    setConsentTaken(true);
    setConsentModalVisible(false);
    proceedToConfirmOrder();
  };

  const processOrder = async () => {
    if (orderInFlightRef.current) return;
    orderInFlightRef.current = true;
    setCheckoutLoading(true);
    try {
      if (campaignId) {
        // Re-check eligibility on the latest cart and the purchase window on the
        // server clock right before creating the order (website checkout rules).
        if (campaignEligible) {
          const fresh = analyzeCampaignCart(cartItems, campaignEligible);
          if (!fresh.canCheckout) throw new Error(fresh.blockingReason);
        }
        await confirmCampaignAvailability(campaignId, fetchCampaignDetail);
      }
      const orderPayload = {
        userId: Number(userId),
        collectionType,
        ...(pickup ? {} : { addressId: Number(selectedAddressId) }),
        notes: campaignId ? `Campaign Order (#${campaignId})` : "Physical Gold Order",
        paymentMode,
        ...(campaignId ? { campaignId } : {}),
        ...(appliedCoupon?.couponCode && { couponCode: appliedCoupon.couponCode }),
      };
      const orderRes = await createOrder(orderPayload);
      if (!orderRes) throw new Error("Failed to create order");

      const orderId = orderRes?.orderId || orderRes?.id;
      const orderNumber = orderRes?.orderNumber;
      const txnId = orderRes?.txnId;
      const totalAmount = orderRes?.totalAmount;

      if (paymentMode === "COD") {
        // COD orders are auto-confirmed by the backend on creation — calling
        // confirmOrder here is rejected with "Order already confirmed", so
        // it's skipped entirely.
        navigation.navigate("PgPaymentStatus", {
          orderId,
          orderNumber,
          txnId,
          paymentMode,
          totalAmount,
        });
        return;
      }

      // Online / Wallet payment — hand off to the payment handler screen.
      navigation.navigate("PgPaymentHandler", {
        orderId,
        orderNumber,
        txnId,
        paymentSessionId: orderRes?.paymentSessionId,
        totalAmount,
        paymentMode,
        isTestUser,
      });
    } catch (err) {
      logger.error("[Checkout Error]", err.message);
      orderInFlightRef.current = false;
      if (err?.outcomeUnknown) {
        // Timeout / network drop / server error while creating the order:
        // the order may already exist. Don't invite a blind resubmit, which
        // could create (and charge) a duplicate order.
        Alert.alert(
          "Order Status Unknown",
          "We couldn't confirm whether your order was placed. Please check My Orders before trying again.",
          [
            { text: "Stay Here", style: "cancel" },
            { text: "View My Orders", onPress: () => navigation.navigate("PgOrders") },
          ],
        );
        setCheckoutLoading(false);
        return;
      }
      if (err?.message === "SESSION_EXPIRED" && err?.data?.sessionExpired) {
        // The global session-expired handler (App.js) has already cleared
        // the session, alerted the user and reset navigation.
        setCheckoutLoading(false);
        return;
      }
      let errorMessage = err.message || "Please try again";
      if (err.message === "Resource not found.") {
        errorMessage =
          "Unable to create order. Your cart may be empty. Please add items to cart and try again.";
      } else if (err.message === "SESSION_EXPIRED") {
        Alert.alert("Session Expired", "Please login again", [
          { text: "OK", onPress: () => navigation.reset({ index: 0, routes: [{ name: "PgHome" }] }) },
        ]);
        return;
      } else if (/pin ?code/i.test(err.message || "")) {
        // Backend rejects orders for an address that's missing/invalid a PIN
        // code — send the user straight to fix it instead of leaving them
        // stuck on a bare error.
        Alert.alert(
          "Address Needs a PIN Code",
          "The selected address is missing a valid PIN code. Please update it to continue.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Fix Address",
              onPress: () => navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" }),
            },
          ],
        );
        setCheckoutLoading(false);
        return;
      }
      Alert.alert("Checkout Failed", errorMessage);
      // Only re-enable the button on failure — on success we're navigating
      // away, and clearing the flag here would briefly re-enable it before
      // the transition completes, opening a double-submit window.
      setCheckoutLoading(false);
    }
  };

  // ── Loading ──
  const makingPercent = useMemo(
    () => makingChargesPercent(cartItems, cartMaking, getCheckoutItemTotal),
    [cartItems, cartMaking],
  );
  function renderCampaignBanner() {
    const blocked = campaignAnalysis && !campaignAnalysis.canCheckout;
    const p = campaignProgress;
    const grams = (n) => `${Number(Number(n || 0).toFixed(3))}g`;
    // Entries closed (between draws): say so, with the next opening time if known.
    const availability = campaignDetail?.participationAvailability;
    const closed = Boolean(availability) && availability !== "OPEN";
    const drawRow = (campaignDetail?.luckyDrawSchedule || []).find((r) => sameId(r.drawId, campaignDetail?.currentDrawId));
    const opensAt = drawRow?.purchaseOpensAt && Date.parse(drawRow.purchaseOpensAt) > Date.now() ? drawRow.purchaseOpensAt : null;
    const message = blocked
      ? campaignAnalysis.blockingReason
      : closed
        ? `Lucky draw entries are closed right now${opensAt ? `. Next entries open ${formatDateTime(opensAt)}` : ""}. You can continue as a standard order.`
      : !p
        ? "Draw progress is not available yet. Only verified payments count."
        : p.cumulative
          ? `${grams(p.verified)} verified in this draw + ${grams(campaignAnalysis.cartGrams)} in your cart. You can buy in smaller orders before this draw closes.`
          : "Only this order counts toward the minimum. Payment must be verified.";
    const qualified = drawProgress?.eligibilityStatus === "QUALIFIED";
    const meetsMin = p && p.remaining === 0;
    return (
      // Plain section on the page (no boxed card): icon + draw name, one line of
      // status and the progress bar.
      <View style={styles.campaignCard}>
        <View style={styles.campaignHead}>
          <Ionicons name={blocked ? "alert-circle" : "ticket-outline"} size={16} color={blocked ? C.warn : C.navy} />
          <Text style={styles.campaignName} numberOfLines={1}>
            <Text style={styles.campaignEyebrow}>Lucky draw · </Text>
            {campaignDetail?.campaignName || campaignDetail?.name || "Campaign order"}
          </Text>
        </View>
        <Text style={[styles.campaignText, blocked && { color: C.warn }]}>{message}</Text>

        {p && !blocked ? (
          <View style={{ gap: 6 }}>
            <View style={styles.campaignProgressRow}>
              <Text style={[styles.campaignProgressLabel, (meetsMin || qualified) && { color: C.green }]}>
                {qualified ? "Already qualified for this draw" : meetsMin ? "Qualifies after payment verification" : `${grams(p.remaining)} more to qualify`}
              </Text>
              <Text style={styles.campaignProgressValue}>{grams(p.total)} / {grams(p.minimum)}</Text>
            </View>
            <View style={styles.campaignTrack}>
              <ProgressFill
                percent={(p.total / p.minimum) * 100}
                style={{ borderRadius: 3, backgroundColor: meetsMin || qualified ? C.green : pgTheme.colors.brandGold }}
              />
            </View>
          </View>
        ) : null}

        {campaignAnalysis?.ineligibleItems?.length ? (
          <Text style={styles.campaignIneligibleName}>
            Not counted for the draw (delivered with this order):{" "}
            {campaignAnalysis.ineligibleItems.map((item) => getCheckoutItemName(item)).join(", ")}
          </Text>
        ) : null}

      </View>
    );
  }

  if (loading) {
    return (
      <PgLayout title="Checkout" showBack onBack={() => navigation.goBack()} hideCart hideBottomBar>
        <PgLoader label="Loading checkout..." />
      </PgLayout>
    );
  }

  return (
    <PgLayout title="Checkout" showBack onBack={() => navigation.goBack()} hideCart hideBottomBar>
      <View style={styles.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* ── Profile Warning ── */}
          {!profileComplete && (
            <TouchableOpacity accessibilityRole="button"
              style={styles.warningBox}
              onPress={() => navigation.navigate("PgProfile", { returnTo: "PgCheckout" })}
              activeOpacity={0.85}
            >
              <Ionicons name="warning" size={15} color={C.warn} />
              <Text style={styles.warningText}>
                Profile incomplete — tap to complete your profile.
              </Text>
              <Ionicons name="chevron-forward" size={15} color={C.warn} />
            </TouchableOpacity>
          )}

          {/* Order: Delivery Address → Your Items → Apply Coupon (right above
              the bill, so the saving shows at once) → Bill details. */}
          {/* ── How to receive the order (website checkout) ── */}
          <View style={styles.section}>
            <SectionHeader title="Deliver your order" sentence />
            <View style={styles.receiveRow} accessibilityRole="radiogroup">
              {[
                { key: "DELIVERY", label: "Home Delivery", icon: "car-outline" },
                { key: "SELF_PICKUP", label: "Self-Pickup", icon: "location-outline" },
              ].map((opt) => {
                const on = collectionType === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.receiveBtn, on && styles.receiveBtnOn]}
                    onPress={() => setCollectionType(opt.key)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name={opt.icon} size={16} color={on ? C.gold : C.navyLight} />
                    <Text style={[styles.receiveText, on && styles.receiveTextOn]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {pickup ? (
            <View style={styles.card}>
              <SectionHeader title="Pickup location" sentence />
              <View style={styles.pickupBox}>
                <Ionicons name="location" size={18} color={C.gold} style={styles.pickupIcon} />
                <View style={styles.pickupCopy}>
                  <Text style={styles.pickupName}>{PICKUP_CENTRE.name}</Text>
                  <Text style={styles.pickupAddress} selectable>{PICKUP_CENTRE.address}</Text>
                  <View style={styles.pickupTiming}>
                    <Ionicons name="time-outline" size={12} color={C.gold} />
                    <Text style={styles.pickupTimingText}>{PICKUP_CENTRE.timing}</Text>
                  </View>
                </View>
              </View>
              <Text style={styles.pickupNote}>
                No delivery fee for self-pickup. We'll message you when your order is ready to collect.
              </Text>
            </View>
          ) : (
          /* ── Delivery Address ── */
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <SectionHeader title="Delivery address" sentence />
              <TouchableOpacity accessibilityRole="button"
                style={styles.manageButton}
                onPress={() =>
                  navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" })
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.manageText}>Manage</Text>
                <Ionicons name="chevron-forward" size={14} color={C.navyMid} />
              </TouchableOpacity>
            </View>

            {addresses.length === 0 ? (
              <TouchableOpacity accessibilityRole="button"
                style={styles.emptyAddressBox}
                onPress={() =>
                  navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" })
                }
                activeOpacity={0.8}
              >
                <View style={styles.emptyAddressIcon}>
                  <Ionicons name="location-outline" size={20} color={C.gold} />
                </View>
                <Text style={styles.emptyAddressText}>
                  No addresses found. Add one →
                </Text>
              </TouchableOpacity>
            ) : (
              <View>
                {(showAllAddresses
                  ? addresses
                  : addresses.filter((a) => a.id === selectedAddressId).slice(0, 1).concat(
                      selectedAddressId ? [] : addresses.slice(0, 1),
                    )
                ).map((addr) => {
                  const selected = selectedAddressId === addr.id;
                  const line = [addr.flatNo, addr.address, addr.area, addr.city, addr.state]
                    .filter(Boolean)
                    .map((x) => String(x).trim())
                    .join(", ");
                  return (
                    <TouchableOpacity accessibilityRole="button"
                      key={addr.id}
                      style={[styles.addrRow, showAllAddresses && selected && styles.addrRowSelected]}
                      onPress={() => {
                        setSelectedAddressId(addr.id);
                        setShowAllAddresses(false);
                      }}
                      activeOpacity={0.8}
                      disabled={!showAllAddresses}
                      accessibilityState={showAllAddresses ? { selected } : undefined}
                    >
                      <View style={styles.addressIcon}>
                        {showAllAddresses ? (
                        <Ionicons
                          name={selected ? "radio-button-on" : "radio-button-off"}
                          size={18}
                          color={selected ? C.gold : C.navyLight}
                        />
                        ) : (
                          <Ionicons name="location" size={16} color={C.gold} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addrType}>
                          {[addr.type || "Address", addr.pinCode].filter(Boolean).join(" · ")}
                        </Text>
                        <Text style={styles.addrLine} numberOfLines={showAllAddresses ? 3 : 2}>
                          {line}
                        </Text>
                        {!(addr.latitude && addr.longitude) ? (
                          <TouchableOpacity
                            accessibilityRole="button"
                            style={styles.locMissing}
                            onPress={() => navigation.navigate("PgAddress", { userId, returnTo: "PgCheckout" })}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="warning-outline" size={13} color={pgTheme.colors.warning} />
                            <Text style={styles.locMissingText}>
                              Location missing — <Text style={styles.locMissingLink}>edit address</Text>
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}

                {addresses.length > 1 && (
                  <TouchableOpacity accessibilityRole="button"
                    style={styles.changeAddrBtn}
                    accessibilityState={{ expanded: showAllAddresses }}
                    onPress={() => setShowAllAddresses(!showAllAddresses)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text style={styles.changeAddrText}>
                      {showAllAddresses ? "Done" : `Change address (${addresses.length})`}
                    </Text>
                    <Ionicons
                      name={showAllAddresses ? "chevron-up" : "chevron-down"}
                      size={14}
                      color={C.gold}
                    />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Delivery time + partner (website): one compact line */}
            <View
              style={styles.deliveryStrip}
              accessible
              accessibilityLabel={`Your order, in safe hands. Delivered with care by our trusted delivery partner. Our trusted partner: Sequel. Delivery in ${DELIVERY_ETA}`}
            >
              <Ionicons name="shield-checkmark-outline" size={16} color={pgTheme.colors.success} />
              <View style={styles.infoCopy}>
                <Text style={styles.deliveryStripStrong} numberOfLines={1}>
                  Your order, in safe hands <Text style={styles.deliveryStripEta}>· Delivery in {DELIVERY_ETA}</Text>
                </Text>
                <Text style={styles.deliveryStripText} numberOfLines={2}>
                  Delivered with care by our trusted partner <Text style={styles.deliveryStripPartnerName}>Sequel</Text>
                </Text>
              </View>
            </View>
          </View>
          )}

          {campaignId ? renderCampaignBanner() : null}

          {cartItems?.length > 0 && (
            <View style={styles.card}>
              <SectionHeader title={`Order summary (${cartItems.length})`} sentence />
              {cartItems.map((item, index) => {
                const quantity = Number(item?.quantity) > 0 ? Number(item.quantity) : 1;
                const details = getCheckoutItemDetails(item);
                const productId = item?.productId ?? item?.product?.id;
                const inlineImage = item?.imageUrl || item?.productImage || item?.frontViewurl || item?.product?.imageUrl || item?.product?.image || item?.product?.frontViewurl;
                const imageUrl = resolveImageUrl(inlineImage) || cartItemImages[String(productId)];
                const key = item?.cartId ?? item?.productVariantId ?? item?.id ?? index;
                const busy = !!cartUpdating[String(key)];
                return (
                  <View key={key}>
                    {index > 0 && <View style={styles.itemDivider} />}
                    <View style={[styles.checkoutProductRow, busy && { opacity: 0.6 }]}>
                      <View style={styles.checkoutProductImageBox}>
                        {imageUrl ? (
                          <ProductImage uri={imageUrl} style={styles.checkoutProductImage} />
                        ) : (
                          <Ionicons name="diamond-outline" size={22} color={C.gold} />
                        )}
                      </View>
                      <View style={styles.checkoutProductInfo}>
                        <Text style={styles.checkoutProductName} numberOfLines={3}>
                          {getCheckoutItemName(item)}
                        </Text>
                        {!!details && <Text style={styles.checkoutProductDetails}>{details}</Text>}
                        <View style={styles.checkoutQtyPriceRow}>
                          <PgQtyStepper
                            raised
                            qty={quantity}
                            loading={busy}
                            onIncrement={() => updateCheckoutItem(item, "increment")}
                            onDecrement={() =>
                              quantity <= 1
                                ? confirmRemoveCheckoutItem(item)
                                : updateCheckoutItem(item, "decrement")
                            }
                          />
                          {(() => {
                            const lineTotal = getCheckoutItemTotal(item);
                            const mrpTotal = getCheckoutItemMrpTotal(item);
                            const offer = mrpTotal > lineTotal;
                            return (
                              <View style={styles.checkoutPriceCol}>
                                <Text style={styles.checkoutProductPrice}>₹{lineTotal.toLocaleString("en-IN")}</Text>
                                {offer && (
                                  <View style={styles.checkoutOfferRow}>
                                    <Text style={styles.checkoutOfferStrike}>₹{mrpTotal.toLocaleString("en-IN")}</Text>
                                    <DiscountBadge percent={((mrpTotal - lineTotal) / mrpTotal) * 100} />
                                  </View>
                                )}
                              </View>
                            );
                          })()}
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
              {/* ── Coupon: one simple row; codes and offers open in the sheet ── */}
              <View style={styles.couponInCard}>
                {appliedCoupon ? (
                  <View style={styles.couponRow}>
                    <Ionicons name="checkmark-circle" size={20} color={pgTheme.colors.success} />
                    <View style={styles.couponCopy}>
                      <Text style={styles.couponAppliedCode}>'{appliedCoupon.couponCode}' applied</Text>
                      <Text style={styles.couponAppliedSave}>
                        You saved ₹{couponDiscount.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <TouchableOpacity accessibilityRole="button"
                      onPress={() => {
                        handleRemoveCoupon();
                        setCouponInput("");
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.couponRemove}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Apply coupon"
                    style={styles.couponRow}
                    onPress={() => setShowCouponsSheet(true)}
                    activeOpacity={0.75}
                  >
                    <Image source={require("../../../assets/coupon-icon.png")} style={styles.couponIcon} resizeMode="contain" />
                    <View style={styles.couponCopy}>
                      <Text style={styles.couponTitle}>Apply coupon</Text>
                      {bestCouponSaving > 0 ? (
                        <Text style={styles.couponHint}>Save up to ₹{bestCouponSaving.toLocaleString("en-IN")} with available offers</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={pgTheme.colors.textMuted} />
                  </TouchableOpacity>
                )}
                {!!couponError && !showCouponsSheet && (
                  <Text style={styles.couponErrorText}>{couponError}</Text>
                )}
              </View>
            </View>
          )}

          {/* ── Bill details — same shared card as the Cart ── */}
          <View style={styles.card}>
            <BillDetailsCard
              checkout
              flat
              collapsible

              itemCount={cartItems?.length || 0}
              subtotal={cartSubtotal}
              making={cartMaking}
              makingPercent={makingPercent}
              handling={cartHandling}
              gst={cartGst}
              discount={cartDiscount}
              deliveryFee={pickup ? 0 : deliveryFee}
              selfPickup={pickup}
              deliveryDistanceKm={deliveryDistanceKm}
              ratePerKm={ratePerKm}
              couponCode={appliedCoupon?.couponCode}
              couponDiscount={couponDiscount}
              onlineFee={onlineFee}
              onlineFeePercent={ONLINE_FEE_PERCENT}
              total={totalToPay}
            />
          </View>

          {/* ── Payment method ── */}
          <View style={styles.card}>
            <SectionHeader title="Payment method" sentence />
            <PaymentMethodPicker
              codAvailable={codAvailable && !campaignId}
              paymentMode={paymentMode}
              setPaymentMode={setPaymentMode}
              walletBalance={walletBalance}
            />
            {/* Online selected: the same "Save 2% with OXYGOLD Wallet" tip as the Cart. */}
            <PaymentFeeNotice
              paymentMode={effectiveMode}
              onLoadWallet={() => navigation.navigate("PgWallet")}
              style={styles.feeNotice}
            />
          </View>
        </ScrollView>

        <CheckoutPaymentPanel
          codAvailable={codAvailable && !campaignId}
          paymentMode={paymentMode}
          setPaymentMode={setPaymentMode}
          payableAmount={totalToPay}
          onlineFeeIncluded={onlineFee > 0}
          walletBalance={walletBalance}
          couponCode={appliedCoupon?.couponCode}
          couponDiscount={couponDiscount}
          showMethods={false}
          checkoutLoading={checkoutLoading}
          disabled={checkoutLoading || refreshingData || (!pickup && !selectedAddressId) || !profileComplete || Object.values(cartUpdating).some(Boolean)}
          onPay={handlePay}
        />
      </View>

      <Modal visible={consentModalVisible} transparent animationType="fade" onRequestClose={() => setConsentModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: pgTheme.colors.overlay, justifyContent: "center", padding: pgTheme.space.lg }}>
          <View style={{ backgroundColor: pgTheme.colors.bg, borderRadius: pgTheme.radius.lg, padding: pgTheme.space.lg, gap: 12 }}>
            <Text style={{ ...pgTheme.type.cardTitle }}>Communication Preferences (Optional)</Text>
            <Text style={{ fontSize: 13, color: pgTheme.colors.textMuted }}>
              Choose how you'd like to receive order updates and receipts, or skip to continue.
            </Text>
            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}
              onPress={() => setMobileConsent((v) => !v)}
            >
              <Ionicons name={mobileConsent ? "checkbox" : "square-outline"} size={20} color={pgTheme.colors.primary} />
              <Text style={{ fontSize: 14, color: pgTheme.colors.text, flex: 1 }}>SMS / WhatsApp order & delivery updates</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}
              onPress={() => setEmailConsent((v) => !v)}
            >
              <Ionicons name={emailConsent ? "checkbox" : "square-outline"} size={20} color={pgTheme.colors.primary} />
              <Text style={{ fontSize: 14, color: pgTheme.colors.text, flex: 1 }}>Email invoices & order confirmations</Text>
            </TouchableOpacity>
            <View style={{ gap: 8, marginTop: 6 }}>
              <TouchableOpacity
                style={{ minHeight: pgTheme.layout.buttonHeight, justifyContent: "center", borderRadius: pgTheme.radius.md, backgroundColor: pgTheme.colors.buyNowBg, alignItems: "center" }}
                onPress={handleSaveConsent}
                disabled={savingConsent}
              >
                {savingConsent ? (
                  <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} />
                ) : (
                  <Text style={{ color: pgTheme.colors.onPrimary, fontWeight: "600" }}>Save & Continue</Text>
                )}
              </TouchableOpacity>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <TouchableOpacity
                  style={{ flex: 1, minHeight: pgTheme.layout.buttonHeightSm, justifyContent: "center", borderRadius: pgTheme.radius.md, borderWidth: 1, borderColor: pgTheme.colors.border, alignItems: "center" }}
                  onPress={() => setConsentModalVisible(false)}
                >
                  <Text style={{ color: pgTheme.colors.textMuted, fontWeight: "600" }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1, minHeight: pgTheme.layout.buttonHeightSm, justifyContent: "center", borderRadius: pgTheme.radius.md, borderWidth: 1, borderColor: pgTheme.colors.primaryBorder, backgroundColor: pgTheme.colors.primaryTint, alignItems: "center" }}
                  onPress={handleSkipConsent}
                >
                  <Text style={{ color: pgTheme.colors.primary, fontWeight: "600" }}>Skip & Continue</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <CouponsSheet
        visible={showCouponsSheet}
        onClose={() => {
          setShowCouponsSheet(false);
          setCouponError("");
        }}
        coupons={availableCoupons}
        loading={couponsLoading}
        amount={cartSubtotal}
        appliedCode={appliedCoupon?.couponCode}
        applyingCode={applyingCouponCode}
        error={couponError}
        onApply={applyCouponWithToast}
        onRemove={handleRemoveCoupon}
      />
      <CouponAppliedToast
        visible={Boolean(couponToast)}
        code={couponToast}
        saved={couponDiscount}
        onHide={() => setCouponToast(null)}
      />
    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Fee tip inside the white Payment method card: soft green tint, no second shadow.
  feeNotice: {
    marginTop: pgTheme.space.md,
    backgroundColor: pgTheme.colors.positiveTint,
    borderWidth: 0, // flat tint, no outline
    shadowOpacity: 0,
    elevation: 0,
  },
  // Soft green card (lucky draw = reward), set apart from the white sections;
  // dark text keeps it readable.
  campaignCard: {
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    paddingHorizontal: pgTheme.spacing.cardPadding,
    paddingVertical: pgTheme.spacing.cardPadding,
    gap: 6,
    backgroundColor: pgTheme.colors.luckyGreenBg, // flat green panel, no outline
    borderRadius: pgTheme.radius.card,
  },
  campaignHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  campaignEyebrow: { fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.textTitle },
  campaignName: { flex: 1, fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textTitle },
  campaignText: { fontSize: pgTheme.font.caption, lineHeight: 17, color: pgTheme.colors.textBody },
  campaignProgressRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  campaignProgressLabel: { flex: 1, fontSize: 11, fontWeight: "600", color: pgTheme.colors.goldInk },
  campaignProgressValue: { fontSize: 11, fontWeight: "600", color: C.navyMid },
  campaignTrack: { height: 5, borderRadius: 3, backgroundColor: pgTheme.colors.pillBg, overflow: "hidden" },
  campaignIneligibleName: { fontSize: 12, lineHeight: 17, color: C.navyLight },
  root: { flex: 1, backgroundColor: PAGE_BG },
  scrollContent: { paddingTop: pgTheme.space.lg, paddingBottom: pgTheme.space.lg },

  // ── Section Header (same as PgCartScreen) ──
  sectionHeader: {
    marginBottom: pgTheme.space.sm,
  },
  sectionTitle: pgTheme.textStyles.title,

  // ── Sections: flat on the cream page; one white card (address) ──
  section: {
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.lg,
  },
  card: {
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    padding: pgTheme.spacing.cardPadding,
    backgroundColor: pgTheme.colors.cardBg,
    borderRadius: pgTheme.radius.card,
    borderWidth: StyleSheet.hairlineWidth, // flat: hairline, no shadow
    borderColor: pgTheme.colors.dividerLine,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: pgTheme.space.sm,
  },
  manageButton: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs, paddingVertical: pgTheme.space.sm },
  manageText: {
    fontSize: pgTheme.font.label,
    fontWeight: pgTheme.weight.semibold,
    color: pgTheme.colors.accentGoldInk,
  },

  // ── Warning box ──
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.warnBg,
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    padding: pgTheme.spacing.cardPadding,
    borderRadius: pgTheme.radius.card,
  },
  warningText: {
    flex: 1,
    fontSize: pgTheme.type.small.fontSize,
    color: C.warn,
    fontWeight: "600",
    lineHeight: 18,
  },
  itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: C.divider },

  // ── Item rows — same look as the Cart's item rows ──
  checkoutProductRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.md, paddingVertical: pgTheme.space.sm },
  checkoutProductImageBox: {
    width: 72,
    aspectRatio: 1,
    flexShrink: 0,
    borderRadius: pgTheme.radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.dividerLine,
    backgroundColor: pgTheme.colors.cardBg,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  checkoutProductImage: { position: "absolute", top: 4, right: 4, bottom: 4, left: 4 },
  checkoutProductInfo: { flex: 1, minWidth: 0, gap: pgTheme.space.xs },
  checkoutProductName: { ...pgTheme.textStyles.headline, lineHeight: 19 },
  checkoutProductDetails: pgTheme.textStyles.caption,
  // Stepper on the left, price on the right, centred on one line.
  checkoutQtyPriceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: pgTheme.space.sm,
    marginTop: 2,
  },
  checkoutPriceCol: { flexShrink: 1, alignItems: "flex-end" },
  checkoutOfferRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 5, marginTop: 2 },
  checkoutOfferStrike: { fontSize: pgTheme.type.caption.fontSize, fontWeight: "500", color: pgTheme.colors.textMuted, textDecorationLine: "line-through" },
  checkoutProductPrice: { textAlign: "right", fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.bold, fontVariant: ["tabular-nums"], color: pgTheme.colors.actionPrimary },

  emptyAddressBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.md,
    padding: pgTheme.spacing.cardPadding,
    borderRadius: pgTheme.radius.card,
    backgroundColor: pgTheme.colors.accentTint, // flat champagne, no dashed outline
  },
  emptyAddressIcon: {
    width: 36,
    height: 36,
    borderRadius: pgTheme.radius.round,
    backgroundColor: pgTheme.colors.cardBg,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyAddressText: { fontSize: pgTheme.font.body, color: pgTheme.colors.textTitle, fontWeight: pgTheme.weight.medium },

  // One segmented control: Home Delivery | Self-Pickup
  receiveRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: pgTheme.radius.button,
    backgroundColor: pgTheme.colors.bgSubtle, // flat track, no outline
  },
  receiveBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 40,
    borderRadius: pgTheme.radius.sm,
  },
  receiveBtnOn: { backgroundColor: pgTheme.colors.accentTint },
  receiveText: { fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.medium, color: pgTheme.colors.textBody },
  receiveTextOn: { color: pgTheme.colors.accentGoldInk, fontWeight: pgTheme.weight.semibold },
  pickupBox: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    padding: pgTheme.spacing.cardPadding,
    borderRadius: pgTheme.radius.card,
    backgroundColor: pgTheme.colors.ivory, // flat, no outline
  },
  pickupIcon: { marginTop: 1 },
  pickupCopy: { flex: 1, minWidth: 0 },
  pickupName: pgTheme.textStyles.headline,
  pickupAddress: { ...pgTheme.textStyles.body, marginTop: 3, lineHeight: 19 },
  pickupTiming: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(139,105,20,0.10)",
  },
  pickupTimingText: { flexShrink: 1, fontSize: pgTheme.font.micro, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk },
  pickupNote: { ...pgTheme.textStyles.caption, marginTop: 10, lineHeight: 16 },
  // Delivery time + partner: one compact ivory line under the address
  deliveryStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: pgTheme.radius.button,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  infoCopy: { flex: 1, minWidth: 0, gap: 1 },
  deliveryStripStrong: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.actionPrimary },
  deliveryStripText: { ...pgTheme.textStyles.caption, lineHeight: 16 },
  deliveryStripPartnerName: { fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.actionPrimary },
  deliveryStripEta: { fontSize: pgTheme.font.caption, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.positive },
  locMissing: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, alignSelf: "flex-start" },
  locMissingText: { fontSize: pgTheme.font.caption, color: pgTheme.colors.caution },
  locMissingLink: { fontWeight: "600", color: pgTheme.colors.goldInk, textDecorationLine: "underline" },

  // ── Coupon: one light row (codes + offers in the sheet) ──
  // Inside the order summary card, under the items.
  couponInCard: {
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.dividerLine,
  },
  couponRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingTop: 10,
    paddingBottom: 2,
  },
  couponCopy: { flex: 1, minWidth: 0 },
  couponIcon: { width: 54, height: 41 },
  couponTitle: pgTheme.textStyles.headline,
  // Compact delivery address
  addrRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4, paddingHorizontal: 2, borderRadius: pgTheme.radius.button },
  addrRowSelected: { backgroundColor: pgTheme.colors.accentTint },
  addressIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: pgTheme.colors.bgSubtle, alignItems: "center", justifyContent: "center" },
  addrType: pgTheme.textStyles.headline,
  addrLine: { ...pgTheme.textStyles.caption, lineHeight: 17, marginTop: 1 },
  changeAddrBtn: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: pgTheme.space.xs, minHeight: 40, paddingHorizontal: pgTheme.space.sm },
  changeAddrText: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk },
  couponHint: { ...pgTheme.textStyles.caption, marginTop: 2 },
  couponAppliedCode: pgTheme.textStyles.headline,
  couponAppliedSave: { fontSize: pgTheme.font.caption, color: SAVE, fontWeight: pgTheme.weight.medium, marginTop: 2 },
  couponRemove: { fontSize: pgTheme.font.label, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.negative },
  couponErrorText: { fontSize: pgTheme.font.caption, color: pgTheme.colors.negative, fontWeight: pgTheme.weight.medium, marginTop: pgTheme.space.sm },



  // ── Bottom panel ──
});

export default PgCheckoutScreen;
