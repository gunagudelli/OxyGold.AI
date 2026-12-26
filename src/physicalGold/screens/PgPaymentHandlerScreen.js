import * as pgTheme from "../theme";
/**
 * Physical Gold Payment Handler Screen
 * Handles Cashfree payment via SDK (NOT WebView)
 * Uses callback-based approach like Digital Gold
 */

import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  BackHandler,
  Animated,
  Easing,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { CFPaymentGatewayService } from "react-native-cashfree-pg-sdk";
import { CFEnvironment, CFSession } from "cashfree-pg-api-contract";
import { selectUserId, selectAccessToken } from "../../store/authSlice";
import {
  paymentWebhook,
  generateInvoice,
  getOrderDetails,
  getUserOrders,
  isInvoiceAlreadyExistsError,
} from "../api/physicalGoldApi";
import { downloadInvoicePDF, invoiceErrorMessage, openInvoicePDF } from "../../utils/downloadInvoice";
import { logger } from '../../utils/logger';
import CampaignEntryNotice, { useCampaignEntryResult } from "../components/campaigns/CampaignEntryNotice";
import LuckyDrawPaymentSuccess from "../components/campaigns/LuckyDrawPaymentSuccess";

const C = {
  bg: pgTheme.colors.bg,
  card: pgTheme.colors.bg,
  gold: pgTheme.colors.primary,
  navy: pgTheme.colors.text,
  navyLight: pgTheme.colors.textMuted,
  textMuted: pgTheme.colors.textDisabled,
  border: pgTheme.colors.border,
  green: pgTheme.colors.success,
  red: pgTheme.colors.danger,
  pending: pgTheme.colors.warning,
};

// Statuses that definitively mean "not paid". Anything that is neither a
// success nor one of these (PENDING, missing, unrecognised) is treated as
// still pending — showing "Failed" for a payment that may have gone through
// invites the customer to pay a second time.
const FAILED_STATUSES = [
  "FAILED",
  "FAILURE",
  "PAYMENT_FAILED",
  "CANCELLED",
  "USER_DROPPED",
  "EXPIRED",
  "TERMINATED",
  "VOID",
];

export const classifyPaymentResult = (result) => {
  const values = [result?.status, result?.paymentStatus, result?.orderStatus]
    .filter(Boolean)
    .map((v) => String(v).toUpperCase());
  if (
    result?.status === "SUCCESS" ||
    result?.paymentStatus === "SUCCESS" ||
    result?.orderStatus === "CONFIRMED"
  ) {
    return "success";
  }
  if (values.some((v) => FAILED_STATUSES.includes(v))) return "failed";
  return "pending";
};

// Where Android back goes from each payment state (null = stay, back blocked).
export const paymentBackTarget = (isVerifying, status) => {
  if (isVerifying) return null;
  if (status === "success") return "PgHome";
  if (status === "failed") return "PgCart";
  if (status === "pending") return "PgOrders";
  return null;
};

const PgPaymentHandlerScreen = ({ navigation, route }) => {
  const userId = useSelector(selectUserId);
  const accessToken = useSelector(selectAccessToken);

  const {
    orderId,
    orderNumber,
    txnId,
    paymentSessionId,
    totalAmount,
    paymentMode = "CASHFREE",
    isTestUser = false,
  } = route?.params || {};


  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null); // null | 'success' | 'failed' | 'pending'
  const [invoiceReady, setInvoiceReady] = useState(false);
  const [invoiceOpening, setInvoiceOpening] = useState(false);
  const invoiceOpeningRef = useRef(false);
  const isVerifying = loading || status === null;
  // Lucky draw entry created by this order, if any (read-only order re-check).
  // The lucky draw success screen confirms it itself, so no Alert here.
  const { entry: campaignEntry, checked: entryChecked } = useCampaignEntryResult(orderId, status === "success", { alert: false });
  // Which success screen to show, decided once: the lucky draw one when the
  // order has a campaign entry, else the standard one (after at most 2.5s).
  const [successView, setSuccessView] = useState(null);
  useEffect(() => {
    if (status !== "success" || successView) return undefined;
    if (!orderId) {
      setSuccessView("standard");
      return undefined;
    }
    if (entryChecked) {
      setSuccessView(campaignEntry ? "lucky" : "standard");
      return undefined;
    }
    const t = setTimeout(() => setSuccessView("standard"), 2500);
    return () => clearTimeout(t);
  }, [status, orderId, entryChecked, campaignEntry, successView]);
  // Spinner screen: while verifying, and for the moment the entry is being read.
  const showSpinner = isVerifying || (status === "success" && !successView);
  const [orderOpening, setOrderOpening] = useState(false);

  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const paymentStarted = useRef(false);
  // Blocks overlapping verification calls (SDK callback + manual re-check).
  const verifyingRef = useRef(false);
  // Id last used to verify — re-used by "Check Status Again".
  const verifyIdRef = useRef(null);

  // Android hardware back. Never pops back to Checkout (that screen's order
  // is already placed): blocked while verifying, otherwise routed to the
  // matching next step. Pending pushes My Orders on top of this screen, so
  // back from Orders returns here and "Check Status Again" stays reachable.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!navigation.isFocused()) return false;
      const target = paymentBackTarget(isVerifying, status);
      if (target) navigation.navigate(target);
      return true;
    });
    return () => sub.remove();
  }, [navigation, isVerifying, status]);

  // Animations
  useEffect(() => {
    if (!showSpinner) return;
    const rotation = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true, isInteraction: false,
      }),
    );
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.12,
          duration: 700,
          useNativeDriver: true, isInteraction: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true, isInteraction: false,
        }),
      ]),
    );
    rotation.start();
    pulse.start();
    return () => {
      rotation.stop();
      pulse.stop();
    };
  }, [showSpinner, spinAnim, pulseAnim]);

  // Start payment flow on mount
  useEffect(() => {
    if (!paymentStarted.current) {
      paymentStarted.current = true;
      if (paymentMode === "WALLET") {
        handleWalletPayment();
      } else {
        startCashfreePayment();
      }
    }
    return () => {
      // Drop the SDK callback so a late onVerify/onError can't fire into an
      // unmounted screen.
      try {
        CFPaymentGatewayService.removeCallback();
      } catch (_) {}
    };
  }, []);

  // ── Shared verification ─────────────────────────────────────────────────
  // `onNotSuccess` decides what a non-success answer means for the caller:
  // after a completed payment flow an unrecognised status is "pending"; after
  // an SDK error a non-success answer is a real failure.
  // A thrown error (network, timeout, 5xx, expired session) always means the
  // outcome is unknown → "pending", never "failed".
  const verifyPayment = async (verifyId, { onNotSuccess = "classify" } = {}) => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    verifyIdRef.current = verifyId;
    setLoading(true);
    try {
      const result = await paymentWebhook(verifyId);
      const outcome = classifyPaymentResult(result);
      if (outcome === "success") {
        await handlePaymentSuccess();
      } else if (onNotSuccess === "failed") {
        setStatus("failed");
      } else {
        setStatus(outcome);
      }
    } catch (error) {
      logger.error("[Payment] Verification error:", error?.message);
      setStatus("pending");
    } finally {
      verifyingRef.current = false;
      setLoading(false);
    }
  };

  const handleCheckStatusAgain = () => {
    if (paymentMode === "WALLET") {
      handleWalletPayment();
      return;
    }
    const id =
      verifyIdRef.current ||
      (paymentMode === "WALLET" ? orderId : txnId || orderId?.toString());
    if (id) verifyPayment(id);
  };

  // ── Wallet Payment Handler ──────────────────────────────────────────────
  // The wallet is debited when the order is created, so — as on the website —
  // a created wallet order is a paid order. The Cashfree webhook knows nothing
  // about wallet orders (it left them "pending"), so read the order itself and
  // only show a failure when the order says the payment failed.
  const handleWalletPayment = async () => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    verifyIdRef.current = orderId;
    setLoading(true);
    try {
      let order = null;
      try {
        const data = await getOrderDetails(orderId);
        order = data?.order || data;
      } catch (error) {
        logger.error("[Payment] Wallet order read failed:", error?.message);
      }
      const outcome = order ? classifyPaymentResult(order) : "success";
      if (outcome === "failed") setStatus("failed");
      else await handlePaymentSuccess();
    } finally {
      verifyingRef.current = false;
      setLoading(false);
    }
  };

  // ── Cashfree SDK Payment ─────────────────────────────────────────────────
  const startCashfreePayment = () => {
    try {

      if (!paymentSessionId) {
        throw new Error("No payment session ID received");
      }

      // Pass the session id exactly as the backend returns it, like the
      // website does. Cashfree session ids legitimately end in "payment";
      // stripping that suffix corrupts the token ("token is not present").
      const cleanSessionId = String(paymentSessionId).trim();

      // Validate session ID
      if (
        !cleanSessionId.startsWith("session_") ||
        cleanSessionId.length < 20
      ) {
        throw new Error("Invalid payment session ID format");
      }

      // ✅ Try using txnId (TRXN-xxx) instead of orderId
      // Backend might be using txnId as Cashfree order_id
      const cashfreeOrderId = txnId || orderId.toString();

      // Match website Config.js getCashfreeMode(isTestUser):
      // sandbox for testUser accounts, production for regular customers.
      let session = new CFSession(
        cleanSessionId,
        cashfreeOrderId,
        isTestUser ? CFEnvironment.SANDBOX : CFEnvironment.PRODUCTION,
      );

      // Set callback then launch
      CFPaymentGatewayService.setCallback({
        onVerify: handleCashfreeVerify,
        onError: handleCashfreeError,
      });
      CFPaymentGatewayService.doWebPayment(session);
    } catch (error) {
      logger.error("[Cashfree SDK] Error:", error.message);
      Alert.alert("Payment Error", error.message || "Could not start payment");
      navigation.goBack();
    }
  };

  // ── Cashfree Callbacks ───────────────────────────────────────────────────
  const handleCashfreeVerify = (txId) => {
    // Verify payment via webhook using the Cashfree order id
    return verifyPayment(txId || txnId || orderId?.toString());
  };

  const handleCashfreeError = (error, orderID) => {
    logger.error(
      "[Cashfree SDK] onError:",
      error?.getMessage?.() || error?.message,
      "OrderID:",
      orderID,
    );
    // The SDK can report an error even when the charge went through (e.g.
    // the connection dropped on the way back to the app). Ask the backend
    // before showing "Failed"; if that check itself fails, show "pending".
    verifyPayment(orderID || txnId || orderId?.toString(), { onNotSuccess: "failed" });
  };

  // ── Payment Success Handler ──────────────────────────────────────────────
  const handlePaymentSuccess = async () => {
    try {
      await generateInvoice(orderId);
      setInvoiceReady(Boolean(orderNumber));
    } catch (error) {
      if (isInvoiceAlreadyExistsError(error)) {
        setInvoiceReady(Boolean(orderNumber));
      } else {
        logger.error("[Invoice] Generation failed:", error);
        Alert.alert(
          "Payment Successful",
          "Your payment was successful but invoice generation failed. You can download it later from Orders.",
          [{ text: "OK" }],
        );
      }
    }
    setStatus("success");
  };

  const handleViewInvoice = async () => {
    if (!invoiceReady || invoiceOpeningRef.current) return;
    if (!accessToken) {
      Alert.alert("Error", "Session expired. Please login again.");
      return;
    }

    invoiceOpeningRef.current = true;
    setInvoiceOpening(true);
    try {
      const fileUri = await downloadInvoicePDF(orderNumber, accessToken);
      await openInvoicePDF(fileUri);
    } catch (error) {
      logger.error("[View Invoice] failed:", error);
      const message = invoiceErrorMessage(error);
      if (message) Alert.alert("Unable to open invoice", message);
    } finally {
      invoiceOpeningRef.current = false;
      setInvoiceOpening(false);
    }
  };

  const handleTrackOrder = () => {
    navigation.navigate("PgOrders");
  };

  const handleContinueShopping = () => {
    navigation.navigate("PgHome");
  };

  const handleRetry = () => {
    navigation.navigate("PgCart");
  };

  // Order details for this order (same order object My Orders passes);
  // falls back to My Orders if it can't be found.
  const handleViewOrderDetails = async () => {
    if (orderOpening) return;
    setOrderOpening(true);
    try {
      const orders = userId ? await getUserOrders(userId) : [];
      const order = (orders || []).find((o) => String(o?.orderId ?? o?.id) === String(orderId));
      if (order) navigation.navigate("PgOrderDetails", { order, userId });
      else navigation.navigate("PgOrders");
    } catch {
      navigation.navigate("PgOrders");
    } finally {
      setOrderOpening(false);
    }
  };

  // ── Loading view (during verification) ──────────────────────────────────
  if (showSpinner) {
    const spin = spinAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ["0deg", "360deg"],
    });
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <View style={styles.centerContainer}>
          <Animated.View
            style={[styles.spinnerOuter, { transform: [{ scale: pulseAnim }] }]}
          >
            <Animated.View
              style={[styles.spinner, { transform: [{ rotate: spin }] }]}
            >
              <View style={styles.spinnerArc} />
            </Animated.View>
            <View style={styles.spinnerInner}>
              <Ionicons name="card" size={32} color={pgTheme.colors.primary} />
            </View>
          </Animated.View>
          <Text style={styles.processingTitle}>Processing Payment</Text>
          <Text style={styles.processingSubtitle}>
            Please wait while we verify your payment...
          </Text>
          <View style={styles.orderInfo}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Order Number</Text>
              <Text style={styles.infoValue}>{orderNumber}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Amount</Text>
              <Text style={styles.infoValue}>
                ₹{Number(totalAmount).toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Payment via</Text>
              <Text style={styles.infoValue}>{paymentMode}</Text>
            </View>
          </View>
          <Text style={styles.note}>
            Please do not close the app{"\n"}or press the back button
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Lucky draw success view (order entered a campaign) ──────────────────
  if (status === "success" && successView === "lucky") {
    return (
      <LuckyDrawPaymentSuccess
        entry={campaignEntry}
        orderNumber={orderNumber}
        totalAmount={totalAmount}
        paymentMode={paymentMode}
        invoiceReady={invoiceReady}
        invoiceOpening={invoiceOpening}
        onViewEntry={() => navigation.navigate("PgRewards", { tab: "entries" })}
        // Same as the website's "Watch Live Draw": that campaign at this order's draw.
        onWatchDraw={(campaignId, drawId) =>
          navigation.navigate("PgCampaigns", { campaignId, drawId: drawId ?? undefined, openAt: Date.now() })
        }
        onShopEligible={(campaignId) =>
          navigation.navigate("PgCampaigns", { campaignId, openAt: Date.now() })
        }
        onViewOrder={handleViewOrderDetails}
        orderOpening={orderOpening}
        onViewInvoice={handleViewInvoice}
        onContinue={handleContinueShopping}
      />
    );
  }

  // ── Success view ─────────────────────────────────────────────────────────
  if (status === "success") {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <View style={styles.centerContainer}>
          <Ionicons name="checkmark-circle" size={80} color={pgTheme.colors.success} />
          <Text accessibilityRole="header" style={styles.successTitle}>Payment Successful!</Text>
          <Text style={styles.successSubtitle}>
            Your order has been confirmed
          </Text>

          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Number</Text>
              <Text style={styles.detailValue}>{orderNumber}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Amount</Text>
              <Text style={styles.detailValue}>
                ₹{Number(totalAmount).toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Status</Text>
              <Text style={[styles.detailValue, styles.statusSuccess]}>
                SUCCESS
              </Text>
            </View>
          </View>

          <CampaignEntryNotice
            entry={campaignEntry}
            style={styles.campaignEntry}
            onPress={() => navigation.navigate("PgRewards", { tab: "entries" })}
          />

          {invoiceReady && (
            <TouchableOpacity accessibilityRole="button"
              style={styles.invoiceButton}
              onPress={handleViewInvoice}
              disabled={invoiceOpening}
            >
              {invoiceOpening ? (
                <ActivityIndicator size="small" color={pgTheme.colors.buyNowInk} />
              ) : (
                <Ionicons name="document-text" size={18} color={pgTheme.colors.buyNowInk} />
              )}
              <Text style={styles.invoiceButtonText}>{invoiceOpening ? "Opening..." : "View Invoice"}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity accessibilityRole="button"
            style={styles.primaryButton}
            onPress={handleTrackOrder}
          >
            <Text style={styles.primaryButtonText}>Track My Order</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={handleContinueShopping}
          >
            <Text style={styles.secondaryButtonText}>Continue Shopping</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Pending view (outcome not confirmed yet) ─────────────────────────────
  // Deliberately no "Try Again": retrying creates a new order and could
  // charge the customer twice for a payment that already succeeded.
  if (status === "pending") {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <View style={styles.centerContainer}>
          <Ionicons name="time" size={80} color={C.pending} />
          <Text accessibilityRole="header" style={styles.failedTitle}>Payment Verification Pending</Text>
          <Text style={styles.failedSubtitle}>
            We couldn't confirm your payment yet. If money was debited, your
            order will be updated automatically. Please don't pay again.
          </Text>

          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Number</Text>
              <Text style={styles.detailValue}>{orderNumber}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Amount</Text>
              <Text style={styles.detailValue}>
                ₹{Number(totalAmount).toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Status</Text>
              <Text style={[styles.detailValue, styles.statusPending]}>
                PENDING
              </Text>
            </View>
          </View>

          <TouchableOpacity accessibilityRole="button"
            style={styles.primaryButton}
            onPress={handleCheckStatusAgain}
          >
            <Text style={styles.primaryButtonText}>Check Status Again</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={handleTrackOrder}
          >
            <Text style={styles.secondaryButtonText}>View My Orders</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Failed view ──────────────────────────────────────────────────────────
  if (status === "failed") {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <View style={styles.centerContainer}>
          <Ionicons name="close-circle" size={80} color={pgTheme.colors.danger} />
          <Text accessibilityRole="header" style={styles.failedTitle}>Payment Failed</Text>
          <Text style={styles.failedSubtitle}>
            Unable to process your payment
          </Text>

          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Order Number</Text>
              <Text style={styles.detailValue}>{orderNumber}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Amount</Text>
              <Text style={styles.detailValue}>
                ₹{Number(totalAmount).toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Status</Text>
              <Text style={[styles.detailValue, styles.statusFailed]}>
                FAILED
              </Text>
            </View>
          </View>

          <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={handleRetry}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={handleContinueShopping}
          >
            <Text style={styles.secondaryButtonText}>Go Back Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }
};

const styles = StyleSheet.create({
  campaignEntry: { alignSelf: "stretch", marginTop: 16 },
  root: { flex: 1, backgroundColor: pgTheme.colors.background },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: pgTheme.space.xl,
  },

  spinnerOuter: {
    width: 110,
    height: 110,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 36,
  },
  spinner: { position: "absolute", width: 110, height: 110, borderRadius: 55 },
  spinnerArc: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 4,
    borderColor: "transparent",
    borderTopColor: C.gold,
    borderRightColor: pgTheme.colors.goldEdge,
  },
  spinnerInner: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: pgTheme.colors.goldWash,
    borderWidth: 1,
    borderColor: pgTheme.colors.goldEdge,
    justifyContent: "center",
    alignItems: "center",
  },

  processingTitle: {
    fontSize: pgTheme.type.priceLarge.fontSize,
    fontWeight: "700",
    color: C.navy,
    marginBottom: pgTheme.space.sm,
    textAlign: "center",
  },
  processingSubtitle: {
    fontSize: pgTheme.type.label.fontSize,
    color: C.navyLight,
    textAlign: "center",
    marginBottom: pgTheme.space.xxl,
  },

  orderInfo: {
    width: "100%",
    backgroundColor: C.card,
    borderRadius: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: C.border,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: pgTheme.space.xs,
  },
  infoLabel: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight },
  infoValue: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navy },

  note: {
    marginTop: 28,
    fontSize: pgTheme.type.small.fontSize,
    color: C.textMuted,
    textAlign: "center",
    lineHeight: 18,
  },

  successTitle: {
    fontSize: pgTheme.type.display.fontSize,
    fontWeight: "700",
    color: C.navy,
    marginTop: pgTheme.space.lg,
    marginBottom: pgTheme.space.sm,
    textAlign: "center",
  },
  successSubtitle: {
    fontSize: pgTheme.type.label.fontSize,
    color: C.navyLight,
    textAlign: "center",
    marginBottom: pgTheme.space.xl,
  },

  failedTitle: {
    fontSize: pgTheme.type.display.fontSize,
    fontWeight: "700",
    color: C.navy,
    marginTop: pgTheme.space.lg,
    marginBottom: pgTheme.space.sm,
    textAlign: "center",
  },
  failedSubtitle: {
    fontSize: pgTheme.type.label.fontSize,
    color: C.navyLight,
    textAlign: "center",
    marginBottom: pgTheme.space.xl,
  },

  detailsBox: {
    backgroundColor: C.card,
    borderRadius: 12,
    padding: pgTheme.space.lg,
    marginBottom: pgTheme.space.xl,
    width: "100%",
    borderWidth: 1,
    borderColor: C.border,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailLabel: { fontSize: pgTheme.type.body.fontSize, color: C.navyLight },
  detailValue: { fontSize: pgTheme.type.body.fontSize, fontWeight: "600", color: C.navy },
  statusSuccess: { color: C.green },
  statusFailed: { color: C.red },
  statusPending: { color: C.pending },
  divider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: pgTheme.space.md,
  },

  invoiceButton: {
    minHeight: pgTheme.layout.buttonHeight,
    flexDirection: "row",
    backgroundColor: pgTheme.colors.buyNowBg,
    paddingHorizontal: pgTheme.space.lg,
    borderRadius: pgTheme.radius.sm,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: pgTheme.space.md,
    width: "100%",
    gap: pgTheme.space.sm,
  },
  invoiceButtonText: { color: pgTheme.colors.buyNowInk, fontSize: pgTheme.type.label.fontSize, fontWeight: "600" },

  primaryButton: {
    minHeight: pgTheme.layout.buttonHeight,
    backgroundColor: pgTheme.colors.cta,
    borderRadius: pgTheme.radius.sm,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: pgTheme.space.md,
    width: "100%",
  },
  primaryButtonText: { color: pgTheme.colors.onCta, fontSize: 14, fontWeight: "600" },

  secondaryButton: {
    minHeight: pgTheme.layout.buttonHeight,
    backgroundColor: C.card,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: pgTheme.radius.sm,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
  },
  secondaryButtonText: { color: C.navy, fontSize: pgTheme.type.price.fontSize, fontWeight: "700" },
});

export default PgPaymentHandlerScreen;
