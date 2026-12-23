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
  TextInput,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { useFocusEffect } from "@react-navigation/native";
import { selectUserId, selectAccessToken } from "../../store/authSlice";
import CheckoutPaymentPanel from "../components/CheckoutPaymentPanel";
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
  saveUserConsent,
  fetchCampaignDetail,
} from "../api/physicalGoldApi";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import CouponsSheet from "../components/CouponsSheet";
import BillDetailsCard from "../components/BillDetailsCard";
import { makingChargesPercent } from "../utils/makingCharges";
import PgQtyStepper from "../components/PgQtyStepper";
import { logger } from '../../utils/logger';

// ─── Design Tokens (mirrors PgCartScreen exactly) ────────────────────────────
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

const PAGE_BG = pgTheme.colors.background;
// Thin grey band between flat sections (instead of boxed cards).
const SECTION_GAP = pgTheme.colors.bgSubtle;
const SAVE = pgTheme.colors.offer;

// Cash on Delivery is offered from this payable amount (₹1,00,000) upward;
// below it, online payment only — same rule as the ASKOXY.AI app.
const COD_MIN_AMOUNT = 100000;

// ─── Section Header (same as PgCartScreen) ───────────────────────────────────
const toTitleCase = (text) =>
  String(text || "").toLowerCase().replace(/(^|\s|\()(\S)/g, (m, sep, ch) => sep + ch.toUpperCase());

const SectionHeader = ({ title }) => (
  <View style={styles.sectionHeader}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{toTitleCase(title)}</Text>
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
  const accessToken = useSelector(selectAccessToken);
  const { cartTotal: routeCartTotal, cartItems: routeCartItems, cartHandling: routeCartHandling, campaignId: routeCampaignId } = route?.params || {};

  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  // Synchronous guard: two quick taps on "Place Order" can open two confirm
  // dialogs before checkoutLoading re-renders the button as disabled, and
  // confirming both would create two orders.
  const orderInFlightRef = useRef(false);
  const [addresses, setAddresses] = useState([]);
  const hadAddressesRef = useRef(false);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showAllAddresses, setShowAllAddresses] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState(null);
  // Online payment (Cashfree) by default; Wallet and Cash on Delivery (from ₹1,00,000)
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
  const codAvailable = payableAmount >= COD_MIN_AMOUNT;

  // If the payable amount drops below ₹1,00,000 (item removed, coupon
  // applied), COD isn't allowed any more — fall back to online.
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
    applyCartData(await getCart(userId, selectedAddressId));
  };

  const updateCheckoutItem = async (item, action) => {
    const itemKey = String(item?.cartId ?? item?.productVariantId ?? item?.id);
    const quantity = Number(item?.quantity) || 1;
    if (!itemKey || itemKey === "undefined") return;
    setCartUpdating((current) => ({ ...current, [itemKey]: true }));
    try {
      if (action === "remove") {
        if (!item?.cartId) throw new Error("This cart item cannot be removed right now.");
        await apiDelete(`${PHYSICAL_GOLD_BASE_URL}/cart/${item.cartId}`, { params: { userId } });
      } else if (action === "increment") {
        const productId = item?.productId ?? item?.product?.id;
        const variantId = item?.productVariantId ?? item?.variantId ?? item?.variant?.id;
        if (!productId || !variantId) throw new Error("Product details are missing. Please refresh the cart.");
        await apiPost(`${PHYSICAL_GOLD_BASE_URL}/cart/AddItemToCart`, {
          userId,
          productId,
          productVariantId: variantId,
          quantity: 1,
        });
      } else {
        if (quantity <= 1) return;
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
    setLoading(true);
    try {
      const [profileRes, addrRes, cartRes, walletRes] = await Promise.allSettled([
        getUserProfile(userId),
        getUserAddresses(userId),
        getCart(userId),
        getWalletBalance(userId),
      ]);
      if (!isActive()) return;

      if (walletRes.status === "fulfilled") {
        setWalletBalance(Number(walletRes.value?.balance ?? walletRes.value ?? 0));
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
      if (isActive()) setLoading(false);
    }
  };

  // Re-fetches the cart with the selected address's id so delivery fee/km
  // stay correct — runs once selectedAddressId is first known, and again
  // whenever the user picks a different saved address.
  useEffect(() => {
    if (!userId || !selectedAddressId) return;
    let active = true;
    getCart(userId, selectedAddressId)
      .then((cart) => {
        if (active) applyCartData(cart);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [userId, selectedAddressId]);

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
    if (!selectedAddressId) {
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
        `Your wallet balance is ₹${Number(walletBalance || 0).toLocaleString("en-IN")}. Please add funds to your wallet or choose Online Payment.`,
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
          ? "OxyGold Wallet"
          : "Online Payment";
    Alert.alert(
      "Confirm Order",
      `Are you sure you want to place this order?\n\nTotal Amount: ₹${Number(payableAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${appliedCoupon ? `\nCoupon: ${appliedCoupon.couponCode} (-₹${couponDiscount.toLocaleString("en-IN")})` : ""}\nPayment: ${paymentLabel}`,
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
      if (routeCampaignId) {
        const campaignDetail = await fetchCampaignDetail(Number(routeCampaignId));
        if (
          !campaignDetail ||
          campaignDetail.displayStatus !== "ACTIVE" ||
          campaignDetail.participationAvailability !== "OPEN"
        ) {
          throw new Error("The campaign purchase window is closed. Please refresh the campaign.");
        }
      }
      const orderPayload = {
        userId: Number(userId),
        addressId: Number(selectedAddressId),
        notes: "Physical Gold Order",
        paymentMode,
        ...(routeCampaignId ? { campaignId: Number(routeCampaignId) } : {}),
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
          {/* ── Delivery Address ── */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <SectionHeader title="DELIVERY ADDRESS" />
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
                        <Text style={styles.addrLine}>
                          {line}
                        </Text>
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
          </View>

          {cartItems?.length > 0 && (
            <View style={styles.card}>
              <SectionHeader title={`YOUR ITEMS (${cartItems.length})`} />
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
                          <Text style={styles.checkoutProductPrice}>
                            ₹{getCheckoutItemTotal(item).toLocaleString("en-IN")}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── Coupons & Offers — inline code input like the ASKOXY.AI app,
              with the full offers list one tap away. ── */}
          <View style={styles.card}>
            <View style={styles.couponHeaderRow}>
              <Text style={styles.couponTitle}>Apply Coupon</Text>
              {availableCoupons.length > 0 && (
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => setShowCouponsSheet(true)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.couponViewAll}>
                    View offers ({availableCoupons.length})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {appliedCoupon ? (
              <View style={styles.couponAppliedRow}>
                <Ionicons name="checkmark-circle" size={18} color={C.gold} />
                <View style={{ flex: 1 }}>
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
              <>
                <View style={styles.couponInputRow}>
                  <TextInput accessibilityLabel="Enter code"
                    style={styles.couponInput}
                    placeholder="Enter code"
                    placeholderTextColor={C.navyLight}
                    value={couponInput}
                    onChangeText={(t) => {
                      setCouponInput(t.toUpperCase());
                      setCouponError("");
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => couponInput.trim() && handleApplyCoupon(couponInput)}
                  />
                  <TouchableOpacity accessibilityRole="button"
                    style={[
                      styles.couponApplyBtn,
                      (!couponInput.trim() || !!applyingCouponCode) && styles.couponApplyBtnDisabled,
                    ]}
                    disabled={!couponInput.trim() || !!applyingCouponCode}
                    onPress={() => handleApplyCoupon(couponInput)}
                    activeOpacity={0.8}
                  >
                    {applyingCouponCode ? (
                      <ActivityIndicator size="small" color={pgTheme.colors.onCheckoutCta} />
                    ) : (
                      <Text style={styles.couponApplyText}>Apply</Text>
                    )}
                  </TouchableOpacity>
                </View>
                {bestCouponSaving > 0 && !couponError && (
                  <Text style={styles.couponHint}>
                    Save up to ₹{bestCouponSaving.toLocaleString("en-IN")} with available offers
                  </Text>
                )}
              </>
            )}
            {!!couponError && !showCouponsSheet && (
              <Text style={styles.couponErrorText}>{couponError}</Text>
            )}
          </View>

          {/* ── Bill details — same shared card as the Cart ── */}
          <View style={styles.billWrap}>
            <BillDetailsCard
              checkout
              style={styles.billCard}
              itemCount={cartItems?.length || 0}
              subtotal={cartSubtotal}
              making={cartMaking}
              makingPercent={makingPercent}
              handling={cartHandling}
              gst={cartGst}
              discount={cartDiscount}
              deliveryFee={deliveryFee}
              deliveryDistanceKm={deliveryDistanceKm}
              ratePerKm={ratePerKm}
              couponCode={appliedCoupon?.couponCode}
              couponDiscount={couponDiscount}
              total={payableAmount}
            />
          </View>
        </ScrollView>

        <CheckoutPaymentPanel
          codAvailable={codAvailable}
          paymentMode={paymentMode}
          setPaymentMode={setPaymentMode}
          payableAmount={payableAmount}
          walletBalance={walletBalance}
          couponCode={appliedCoupon?.couponCode}
          couponDiscount={couponDiscount}
          checkoutLoading={checkoutLoading}
          disabled={checkoutLoading || !selectedAddressId || !profileComplete || Object.values(cartUpdating).some(Boolean)}
          onPay={handlePay}
        />
      </View>

      <Modal visible={consentModalVisible} transparent animationType="fade" onRequestClose={() => setConsentModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: pgTheme.colors.overlay, justifyContent: "center", padding: pgTheme.space.lg }}>
          <View style={{ backgroundColor: pgTheme.colors.bg, borderRadius: pgTheme.radius.lg, padding: pgTheme.space.lg, gap: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: pgTheme.colors.text }}>Communication Preferences (Optional)</Text>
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
                style={{ paddingVertical: 11, borderRadius: pgTheme.radius.md, backgroundColor: pgTheme.colors.primary, alignItems: "center" }}
                onPress={handleSaveConsent}
                disabled={savingConsent}
              >
                {savingConsent ? (
                  <ActivityIndicator size="small" color={pgTheme.colors.onPrimary} />
                ) : (
                  <Text style={{ color: pgTheme.colors.onPrimary, fontWeight: "700" }}>Save & Continue</Text>
                )}
              </TouchableOpacity>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <TouchableOpacity
                  style={{ flex: 1, paddingVertical: 10, borderRadius: pgTheme.radius.md, borderWidth: 1, borderColor: pgTheme.colors.border, alignItems: "center" }}
                  onPress={() => setConsentModalVisible(false)}
                >
                  <Text style={{ color: pgTheme.colors.textMuted, fontWeight: "600" }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1, paddingVertical: 10, borderRadius: pgTheme.radius.md, borderWidth: 1, borderColor: pgTheme.colors.primaryBorder, backgroundColor: pgTheme.colors.primaryTint, alignItems: "center" }}
                  onPress={handleSkipConsent}
                >
                  <Text style={{ color: pgTheme.colors.primary, fontWeight: "700" }}>Skip & Continue</Text>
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
        onApply={handleApplyCoupon}
        onRemove={handleRemoveCoupon}
      />
    </PgLayout>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAGE_BG },
  scrollContent: { paddingTop: pgTheme.space.lg, paddingBottom: pgTheme.space.lg },

  // ── Section Header (same as PgCartScreen) ──
  sectionHeader: {
    marginBottom: pgTheme.space.sm,
  },
  sectionTitle: {
    fontSize: pgTheme.type.title.fontSize,
    fontWeight: "700",
    color: C.navy,
  },

  // ── Cards ──
  card: {
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.md,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.divider,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.11,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: pgTheme.space.sm,
  },
  manageButton: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs, paddingVertical: pgTheme.space.sm },
  manageText: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "600",
    color: C.navyMid,
  },

  // ── Warning box ──
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.warnBg,
    marginHorizontal: pgTheme.layout.gutter,
    marginBottom: pgTheme.space.md,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.warnBorder,
  },
  warningText: {
    flex: 1,
    fontSize: pgTheme.type.small.fontSize,
    color: C.warn,
    fontWeight: "600",
    lineHeight: 18,
  },

  // ── Address ──
  addressList: { gap: 0 },
  itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: C.divider },

  // ── Item rows — same look as the Cart's item rows ──
  checkoutProductRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.md, paddingVertical: pgTheme.space.sm },
  checkoutProductImageBox: {
    width: 72,
    aspectRatio: 1,
    flexShrink: 0,
    borderRadius: pgTheme.radius.md,
    backgroundColor: pgTheme.colors.bgSubtle,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  checkoutProductImage: { position: "absolute", top: 4, right: 4, bottom: 4, left: 4 },
  checkoutProductInfo: { flex: 1, minWidth: 0, gap: pgTheme.space.xs },
  checkoutProductName: { fontSize: pgTheme.type.body.fontSize, lineHeight: 19, fontWeight: "700", color: C.navy },
  checkoutProductDetails: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight },
  checkoutQtyPriceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: pgTheme.space.sm,
    rowGap: pgTheme.space.xs,
  },
  checkoutProductQuantity: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: C.navy, minWidth: 18, textAlign: "center" },
  checkoutProductPrice: { flexGrow: 1, maxWidth: "100%", textAlign: "right", fontSize: pgTheme.type.title.fontSize, fontWeight: "700", fontVariant: ["tabular-nums"], color: C.navy },
  checkoutProductActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  quantityAction: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: pgTheme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityActionOff: { backgroundColor: pgTheme.colors.bgSubtle },
  quantityActionText: { fontSize: pgTheme.type.title.fontSize, fontWeight: "500", color: C.navy, lineHeight: 18 },
  removeProductAction: {
    width: 28,
    height: 28,
    borderRadius: pgTheme.radius.sm,
    backgroundColor: pgTheme.colors.dangerTint,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyAddressBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.md,
    padding: 18,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.goldDimBorder,
    backgroundColor: C.goldDim,
  },
  emptyAddressIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.goldLight,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyAddressText: { fontSize: pgTheme.type.body.fontSize, color: C.navyMid, fontWeight: "500" },

  addressCard: {
    flexDirection: "row",
    gap: pgTheme.space.md,
    paddingVertical: pgTheme.space.xs,
  },
  addressCardSelected: {},

  addrIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceAlt,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  addrIconBoxSelected: { backgroundColor: C.gold },

  addrTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 5,
  },
  addrTypeChip: {
    backgroundColor: C.goldDim,
    borderRadius: 6,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: C.goldDimBorder,
  },
  addrTypeText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "600",
    color: C.navyMid,
    letterSpacing: 0.8,
  },
  addrMainText: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: C.navy,
    lineHeight: 18,
    marginBottom: 3,
  },
  addrSubText: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, marginBottom: 3 },
  addrPinText: {
    fontSize: pgTheme.type.caption.fontSize,
    fontWeight: "600",
    color: C.navyLight,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  // ── Coupons & Offers (flat, inline input) ──
  couponHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: pgTheme.space.sm,
  },
  couponTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  couponTitle: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: C.navy },
  // Compact delivery address
  addrRow: { flexDirection: "row", alignItems: "flex-start", gap: pgTheme.space.sm, padding: pgTheme.space.sm, borderRadius: pgTheme.radius.md },
  addrRowSelected: { backgroundColor: pgTheme.colors.primaryTint },
  addressIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: pgTheme.colors.bgSubtle, alignItems: "center", justifyContent: "center" },
  addrType: { fontSize: pgTheme.type.body.fontSize, fontWeight: "700", color: pgTheme.colors.text },
  addrLine: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.text, lineHeight: 18, marginTop: 1 },
  addrPin: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, marginTop: 2 },
  changeAddrBtn: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: pgTheme.space.xs, minHeight: 40, paddingHorizontal: pgTheme.space.sm },
  changeAddrText: { fontSize: pgTheme.type.small.fontSize, fontWeight: "600", color: C.gold },
  couponViewAll: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.gold },
  couponInputRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.sm },
  couponInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    borderRadius: 9,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: 0,
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "500",
    letterSpacing: 0.5,
    color: C.navy,
  },
  couponApplyBtn: {
    height: 40,
    minWidth: 76,
    paddingHorizontal: pgTheme.space.lg,
    borderRadius: 9,
    backgroundColor: pgTheme.colors.checkoutCta,
    alignItems: "center",
    justifyContent: "center",
  },
  couponApplyBtnDisabled: { opacity: 0.45 },
  couponApplyText: { color: pgTheme.colors.onCheckoutCta, fontSize: pgTheme.type.body.fontSize, fontWeight: "600" },
  couponHint: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, marginTop: pgTheme.space.sm },
  couponAppliedRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  couponAppliedCode: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: C.navy },
  couponAppliedSave: { fontSize: pgTheme.type.small.fontSize, color: SAVE, fontWeight: "500", marginTop: 2 },
  couponRemove: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: pgTheme.colors.danger },
  couponErrorText: { fontSize: pgTheme.type.small.fontSize, color: C.red, fontWeight: "500", marginTop: pgTheme.space.sm },

  // Delete Address Button
  deleteAddrBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.redBg,
    borderWidth: 1,
    borderColor: C.redBorder,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: pgTheme.space.sm,
  },

  // Show More Button
  showMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: pgTheme.space.md,
    marginTop: pgTheme.space.sm,
    borderRadius: 10,
    backgroundColor: C.goldDim,
    borderWidth: 1,
    borderColor: C.goldDimBorder,
  },
  showMoreText: {
    fontSize: pgTheme.type.small.fontSize,
    fontWeight: "600",
    color: C.navy,
  },

  billWrap: { paddingTop: 0, paddingBottom: 6 },
  billCard: {
    marginHorizontal: pgTheme.layout.gutter,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: pgTheme.colors.shadow,
    shadowOpacity: 0.11,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  // ── Summary Card (matches PgCartScreen summaryCard) ──
  summaryCard: {
    backgroundColor: C.card,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: 14,
  },
  specRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  // Rows are spaced instead of ruled — one line per row looked cramped.
  specDivider: { height: 0 },
  specLabel: { fontSize: pgTheme.type.label.fontSize, color: C.navyMid },
  specValue: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: C.navy },
  specFree: { fontSize: pgTheme.type.label.fontSize, fontWeight: "600", color: SAVE },
  discountLabelRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs },
  discountText: { fontSize: pgTheme.type.label.fontSize, fontWeight: "500", color: SAVE },
  strikeValue: { fontSize: pgTheme.type.small.fontSize, color: C.navyLight, textDecorationLine: "line-through" },
  deliveryRateNote: { fontSize: pgTheme.type.caption.fontSize, color: C.navyLight, textAlign: "right", marginTop: -3, marginBottom: 6 },
  grandTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
    borderStyle: "dashed",
  },
  grandTotalLabel: { fontSize: pgTheme.type.price.fontSize, fontWeight: "700", color: C.navy },
  grandTotalValue: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", color: C.navy },
  savingsBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.sm,
    marginTop: 14,
    paddingHorizontal: pgTheme.space.md,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  savingsText: { flex: 1, fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: SAVE },

  // ── Bottom panel ──
});

export default PgCheckoutScreen;
