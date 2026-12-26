import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { selectUserId } from "../../store/authSlice";
import { canAccessOrderInvoice } from "../../utils/downloadInvoice";
import { logger } from "../../utils/logger";
import { colors, layout, radius, space, type } from "../theme";
import { getUserOrders, cancelOrder, retryOrderPayment, createRating, uploadRatingMedia } from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import { OrdersSkeleton } from "../components/PgSkeleton";
import PgEmptyState from "../components/PgEmptyState";
import OrderTracking from "../components/OrderTracking";
import { isSelfPickup } from "../utils/pickupCentre";
import {
  OrderAction, OrderProductImage, StatusPill, orderAmount, orderDateTimeLabel,
  orderDisplayNumber, orderItems, paymentModeLabel, statusKey, statusLabel,
} from "../components/OrderPresentation";

const FILTERS = [
  { key: "all", label: "All", icon: "apps-outline" },
  { key: "PENDING", label: "Pending", icon: "time-outline" },
  { key: "PROCESSING", label: "Processing", icon: "sync-outline" },
  { key: "CONFIRMED", label: "Confirmed", icon: "checkmark-circle-outline" },
  { key: "DELIVERED", label: "Delivered", icon: "checkmark-done-circle-outline" },
  { key: "CANCELLED", label: "Cancelled", icon: "close-circle-outline" },
];

function OrderCard({
  order, userId, onViewDetails, onViewInvoice,
  onCancelOrder, onRetryPayment, onRateOrder, busyOrderId,
}) {
  const orderId = order.orderId || order.id;
  const orderNumber = order.orderNumber || orderId;
  const statusUpper = String(order.orderStatus || "").toUpperCase();
  const payUpper = String(order.paymentStatus || "").toUpperCase();
  // A failed / expired payment is never shipped, so it has nothing to track.
  const paymentFailed = payUpper === "FAILED" || statusUpper === "FAILED" || statusUpper === "EXPIRED";
  const canInvoice = Boolean(orderNumber) && canAccessOrderInvoice(order.orderStatus);
  const canTrack = !paymentFailed && !isSelfPickup(order);
  const canCancel = statusUpper === "PENDING" || statusUpper === "CONFIRMED";
  const canRetryPay = (statusUpper === "PENDING" || statusUpper === "PAYMENT_FAILED" || statusUpper === "FAILED")
    && String(order.paymentMode || "").toUpperCase() !== "COD";
  const canRate = statusUpper === "DELIVERED";
  const placedOn = orderDateTimeLabel(order.createdAt) || orderDateTimeLabel(order.orderDate);
  const mode = paymentModeLabel(order);
  const items = orderItems(order);
  const item = items[0];
  const total = orderAmount(order.totalAmount);
  const isBusy = busyOrderId === orderId;

  return (
    <View style={styles.card}>
      {/* Whole top area opens the order details. */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="View order details"
        onPress={onViewDetails}
        activeOpacity={0.78}
        style={styles.summary}
      >
        {/* Website layout: number + amount, date & time, status tags. */}
        <View style={styles.cardHeader}>
          <View style={styles.headCopy}>
            <Text style={styles.orderNumber} numberOfLines={1}>
              Order #{orderDisplayNumber(order) ?? "—"}
            </Text>
            {placedOn ? <Text style={styles.headerDate}>{placedOn}</Text> : null}
          </View>
          {total && <Text accessibilityLabel={`Order total ${total}`} style={styles.totalAmount}>{total}</Text>}
        </View>
        <View style={styles.pills}>
          <StatusPill label="Order" status={order.orderStatus} />
          <StatusPill label="Payment" status={order.paymentStatus} />
          {mode ? <StatusPill status={mode} plain /> : null}
        </View>

        <View style={styles.products}>
          {item && <OrderProductImage item={item} compact />}
          <View style={styles.productInfo}>
            <Text style={styles.productName} numberOfLines={1}>
              {item ? item.productName || "Order item" : `${order.totalItems ?? ""} item(s)`.trim()}
            </Text>
            <Text style={styles.meta}>
              {[
                item?.quantity != null ? `Qty ${item.quantity}` : null,
                items.length > 1 ? `+${items.length - 1} more` : null,
                !item && order.totalItems != null ? `Items ${order.totalItems}` : null,
              ].filter(Boolean).join("  ·  ")}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} importantForAccessibility="no" />
        </View>
      </TouchableOpacity>

      <OrderTracking
        orderId={orderId}
        userId={userId}
        trackable={canTrack}
        actions={(
          <>
            {canRetryPay && (
              <OrderAction
                variant="pillPrimary"
                icon="card-outline"
                label="Retry Pay"
                accessibilityLabel="Retry payment"
                loading={isBusy}
                disabled={isBusy}
                onPress={() => onRetryPayment(order)}
              />
            )}
            <OrderAction variant="pill" label="Details" accessibilityLabel="View order details" onPress={onViewDetails} />
            {canInvoice && (
              <OrderAction variant="pill" icon="document-text-outline" label="Invoice" accessibilityLabel="View invoice" onPress={onViewInvoice} />
            )}
            {canRate && item?.orderItemId && (
              <OrderAction
                variant="pill"
                icon="star-outline"
                label="Rate"
                accessibilityLabel="Rate product"
                onPress={() => onRateOrder(order, item)}
              />
            )}
            {canCancel && (
              <OrderAction
                variant="pillDanger"
                label="Cancel"
                accessibilityLabel="Cancel order"
                loading={isBusy}
                disabled={isBusy}
                onPress={() => onCancelOrder(order)}
              />
            )}
          </>
        )}
      />
    </View>
  );
}

function OrdersMessage({ icon, title, description, action, onPress, tone }) {
  return <PgEmptyState icon={icon} title={title} text={description} actionLabel={action} onAction={onPress} tone={tone} />;
}

const PgOrdersScreen = ({ navigation, route }) => {
  const reduxUserId = useSelector(selectUserId);
  const userId = route?.params?.userId || reduxUserId;
  const [orders, setOrders] = useState([]);
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [rateTarget, setRateTarget] = useState(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingTitle, setRatingTitle] = useState("");
  const [ratingText, setRatingText] = useState("");
  const [ratingMedia, setRatingMedia] = useState(null);
  const [submittingRating, setSubmittingRating] = useState(false);

  useEffect(() => {
    if (userId) fetchOrders();
  }, [userId]);

  const fetchOrders = async () => {
    if (!userId) return;
    try {
      // Skeleton only while there is nothing to show; a refresh keeps the list.
      if (!ordersRef.current.length) setLoading(true);
      setLoadFailed(false);
      const orders = await getUserOrders(userId);
      setOrders(orders);
    } catch (error) {
      logger.error("[Orders Error]", error.message);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrder = (order) => {
    const orderId = order.orderId || order.id;
    Alert.alert(
      "Cancel Order",
      `Are you sure you want to cancel order ${orderDisplayNumber(order) || orderId}?`,
      [
        { text: "Keep Order", style: "cancel" },
        {
          text: "Cancel Order",
          style: "destructive",
          onPress: async () => {
            setBusyOrderId(orderId);
            try {
              await cancelOrder(orderId);
              Alert.alert("Order Cancelled", "Your order has been cancelled.");
              fetchOrders();
            } catch (err) {
              Alert.alert("Cancel Failed", err?.message || "Unable to cancel this order.");
            } finally {
              setBusyOrderId(null);
            }
          },
        },
      ],
    );
  };

  const handleRetryPayment = async (order) => {
    const orderId = order.orderId || order.id;
    setBusyOrderId(orderId);
    try {
      const res = await retryOrderPayment(orderId);
      navigation.navigate("PgPaymentHandler", {
        orderId,
        orderNumber: order.orderNumber || res?.orderNumber,
        txnId: res?.txnId || order.txnId,
        paymentSessionId: res?.paymentSessionId,
        totalAmount: res?.totalAmount ?? order.totalAmount,
        paymentMode: "CASHFREE",
      });
    } catch (err) {
      Alert.alert("Retry Failed", err?.message || "Unable to retry payment.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenRate = (order, item) => {
    setRateTarget({ order, item });
    setRatingStars(5);
    setRatingTitle("");
    setRatingText("");
    setRatingMedia(null);
  };

  const handlePickRatingImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      setRatingMedia({ uri: a.uri, name: a.fileName || "review.jpg", type: a.mimeType || "image/jpeg" });
    }
  };

  const handleSubmitRating = async () => {
    if (!rateTarget?.item?.orderItemId) return;
    if (ratingTitle.trim().length < 3) {
      Alert.alert("Title Required", "Please enter a short review title.");
      return;
    }
    if (ratingText.trim().length < 10) {
      Alert.alert("Review Too Short", "Please write at least 10 characters.");
      return;
    }
    setSubmittingRating(true);
    try {
      const created = await createRating({
        orderItemId: rateTarget.item.orderItemId,
        rating: ratingStars,
        title: ratingTitle.trim(),
        reviewText: ratingText.trim(),
      });
      const ratingId = created?.id ?? created?.ratingId;
      if (ratingId && ratingMedia?.uri) {
        await uploadRatingMedia(ratingId, ratingMedia, 0).catch(() => {});
      }
      setRateTarget(null);
      Alert.alert("Thank You!", "Your product review has been submitted.");
    } catch (err) {
      Alert.alert("Review Failed", err?.message || "Could not submit review.");
    } finally {
      setSubmittingRating(false);
    }
  };

  const availableStatuses = new Set(orders.map((order) => statusKey(order.orderStatus)).filter(Boolean));
  const existingStatusFilters = FILTERS.slice(1);
  const additionalFilters = Array.from(availableStatuses)
    .filter((key) => !existingStatusFilters.some((filter) => filter.key === key))
    .map((key) => ({ key, label: statusLabel(key), icon: "ellipse-outline" }));
  // Only statuses the customer actually has, each with its count.
  const filters = [
    FILTERS[0],
    ...existingStatusFilters.filter(({ key }) => availableStatuses.has(key)),
    ...additionalFilters,
  ];
  const countFor = (key) =>
    key === "all" ? orders.length : orders.filter((order) => statusKey(order.orderStatus) === key).length;
  const filteredOrders = orders.filter((order) => filter === "all" || statusKey(order.orderStatus) === filter);

  return (
    <PgLayout title="My Orders" showBack onBack={() => navigation.goBack()} hideLogo>
      <View style={styles.root}>
        {userId && loading ? (
          <OrdersSkeleton />
        ) : loadFailed ? (
          <OrdersMessage
            icon="alert-circle-outline" title="Orders could not be loaded" tone="error"
            description="Try again to refresh your order history." action="Try Again" onPress={fetchOrders}
          />
        ) : orders.length === 0 ? (
          <OrdersMessage
            icon="receipt-outline" title="No orders yet"
            description="Your purchases will appear here." action="Start Shopping"
            onPress={() => navigation.navigate("PgHome")}
          />
        ) : (
          <>
            <View style={styles.filterBar}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
                {filters.map(({ key, label }) => {
                  const selected = filter === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setFilter(key)}
                      activeOpacity={0.8}
                      style={[styles.filterChip, selected && styles.filterChipSelected]}
                    >
                      <Text style={[styles.filterLabel, selected && styles.filterLabelSelected]}>{label}</Text>
                      <Text style={[styles.filterCount, selected && styles.filterCountSelected]}>{countFor(key)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
            <FlatList
              data={filteredOrders}
              keyExtractor={(item, index) => String(item.orderId ?? item.id ?? item.orderNumber ?? index)}
              renderItem={({ item }) => (
                <OrderCard
                  order={item}
                  userId={userId}
                  busyOrderId={busyOrderId}
                  onViewDetails={() => navigation.navigate("PgOrderDetails", { order: item, userId })}
                  onViewInvoice={() => navigation.navigate("PgInvoiceDetails", { order: item })}
                  onCancelOrder={handleCancelOrder}
                  onRetryPayment={handleRetryPayment}
                  onRateOrder={handleOpenRate}
                />
              )}
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                <OrdersMessage
                  icon="filter-outline" title="No matching orders"
                  description="Choose another status to see more orders." action="Show All Orders"
                  onPress={() => setFilter("all")}
                />
              }
            />
          </>
        )}
      </View>

      <Modal visible={Boolean(rateTarget)} transparent animationType="slide" onRequestClose={() => setRateTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Rate Product</Text>
              <TouchableOpacity onPress={() => setRateTarget(null)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.rateProductName} numberOfLines={2}>
              {rateTarget?.item?.productName || "Product"}
            </Text>
            {orderItems(rateTarget?.order || {}).length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {orderItems(rateTarget.order).map((oi, idx) => {
                  const selected = (oi.orderItemId || idx) === (rateTarget.item?.orderItemId || 0);
                  return (
                    <TouchableOpacity
                      key={String(oi.orderItemId || idx)}
                      onPress={() => setRateTarget({ order: rateTarget.order, item: oi })}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primaryTint : colors.bgSubtle,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "600", color: selected ? colors.primary : colors.textMuted }} numberOfLines={1}>
                        {oi.productName || `Item ${idx + 1}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity key={star} onPress={() => setRatingStars(star)} style={{ padding: 4 }}>
                  <Ionicons
                    name={star <= ratingStars ? "star" : "star-outline"}
                    size={28}
                    color={colors.brandGold}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.rateInput}
              value={ratingTitle}
              onChangeText={setRatingTitle}
              placeholder="Review title (e.g. Pure & well packaged)"
              placeholderTextColor={colors.textDisabled}
            />
            <TextInput
              style={[styles.rateInput, { height: 90, textAlignVertical: "top" }]}
              value={ratingText}
              onChangeText={setRatingText}
              multiline
              placeholder="Share your experience (min 10 characters)..."
              placeholderTextColor={colors.textDisabled}
            />
            <TouchableOpacity style={styles.ratePhotoBtn} onPress={handlePickRatingImage}>
              <Ionicons name="camera-outline" size={18} color={colors.primary} />
              <Text style={styles.ratePhotoText}>
                {ratingMedia ? `Attached: ${ratingMedia.name}` : "Add Photo (Optional)"}
              </Text>
            </TouchableOpacity>
            {ratingMedia?.uri && (
              <Image source={{ uri: ratingMedia.uri }} style={{ width: "100%", height: 110, borderRadius: 10 }} resizeMode="cover" />
            )}
            <TouchableOpacity
              style={[styles.rateSubmitBtn, submittingRating && { opacity: 0.65 }]}
              onPress={handleSubmitRating}
              disabled={submittingRating}
            >
              {submittingRating ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.rateSubmitText}>Submit Review</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </PgLayout>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  filterBar: { backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  filterContent: { paddingHorizontal: space.lg, paddingVertical: 10, gap: 8 },
  filterChip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, height: 34,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  filterChipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterLabel: { fontSize: 13, fontWeight: "600", color: colors.text },
  filterLabelSelected: { color: colors.onPrimary },
  filterCount: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  filterCountSelected: { color: colors.goldSoft },
  list: { paddingHorizontal: space.lg, paddingTop: 14, paddingBottom: space.xl, gap: 12 },
  card: {
    backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12,
  },
  summary: { gap: 10, paddingBottom: 12 },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space.sm },
  headCopy: { flex: 1, minWidth: 0 },
  orderNumber: { fontSize: 14, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  headerDate: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  meta: { fontSize: 13, color: colors.textSecondary },
  products: { flexDirection: "row", alignItems: "center", gap: 12 },
  productInfo: { flex: 1, gap: 3 },
  productName: { fontSize: 14, fontWeight: "600", lineHeight: 19, color: colors.text },
  totalAmount: { fontSize: 15, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, gap: 12 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { ...type.cardTitle },
  rateProductName: { fontSize: 13, color: colors.textMuted, fontWeight: "500" },
  starsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rateInput: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text, backgroundColor: colors.bgSubtle,
  },
  ratePhotoBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed",
    borderColor: colors.primaryBorder, backgroundColor: colors.primaryTint,
  },
  ratePhotoText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  rateSubmitBtn: {
    backgroundColor: colors.buyNowBg, borderRadius: radius.md, minHeight: layout.buttonHeight, alignItems: "center", justifyContent: "center",
  },
  rateSubmitText: { fontSize: 14, fontWeight: "600", color: colors.onPrimary },
});

export default PgOrdersScreen;
