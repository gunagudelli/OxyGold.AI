import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { selectAccessToken, selectUserId } from "../../store/authSlice";
import { downloadInvoicePDF, openInvoicePDF, invoiceErrorMessage, canAccessOrderInvoice } from "../../utils/downloadInvoice";
import { logger } from "../../utils/logger";
import { colors, layout, radius, space, type } from "../theme";
import { getUserOrders, cancelOrder, retryOrderPayment, createRating, uploadRatingMedia } from "../api/physicalGoldApi";
import PgLayout from "../components/PgLayout";
import PgLoader from "../components/PgLoader";
import OrderTracking from "../components/OrderTracking";
import {
  OrderAction, OrderProductImage, OrderStatusBadge, orderAmount, orderDateLabel,
  orderDisplayNumber, orderItems, statusKey, statusLabel,
} from "../components/OrderPresentation";
import { premiumSurface } from "../components/premiumSurface";

const FILTERS = [
  { key: "all", label: "All", icon: "apps-outline" },
  { key: "PENDING", label: "Pending", icon: "time-outline" },
  { key: "PROCESSING", label: "Processing", icon: "sync-outline" },
  { key: "CONFIRMED", label: "Confirmed", icon: "checkmark-circle-outline" },
  { key: "DELIVERED", label: "Delivered", icon: "checkmark-done-circle-outline" },
  { key: "CANCELLED", label: "Cancelled", icon: "close-circle-outline" },
];

function OrderCard({
  order, userId, onViewDetails, onViewInvoice, onDownloadInvoice,
  onCancelOrder, onRetryPayment, onRateOrder, downloadingOrder, busyOrderId,
}) {
  const orderId = order.orderId || order.id;
  const orderNumber = order.orderNumber || orderId;
  const statusUpper = String(order.orderStatus || "").toUpperCase();
  const canInvoice = Boolean(orderNumber) && canAccessOrderInvoice(order.orderStatus);
  const canCancel = statusUpper === "PENDING" || statusUpper === "CONFIRMED";
  const canRetryPay = (statusUpper === "PENDING" || statusUpper === "PAYMENT_FAILED" || statusUpper === "FAILED")
    && String(order.paymentMode || "").toUpperCase() !== "COD";
  const canRate = statusUpper === "DELIVERED";
  const placedOn = orderDateLabel(order.createdAt) || orderDateLabel(order.orderDate);
  const items = orderItems(order);
  const item = items[0];
  const total = orderAmount(order.totalAmount);
  const isBusy = busyOrderId === orderId;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.orderIdentity}>
          <Text style={styles.orderNumber}>Order {orderDisplayNumber(order) ?? "—"}</Text>
          {placedOn && <Text style={styles.meta}>{placedOn}</Text>}
        </View>
        <OrderStatusBadge status={order.orderStatus} />
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="View order details"
        onPress={onViewDetails}
        activeOpacity={0.78}
        style={styles.products}
      >
        {item && <OrderProductImage item={item} compact />}
        <View style={styles.productInfo}>
          {item && (
            <Text style={styles.productName} numberOfLines={2}>{item.productName || "Order item"}</Text>
          )}
          <View style={styles.totalRow}>
            <View style={styles.quantities}>
              {item?.quantity != null && <Text style={styles.meta}>Qty {item.quantity}</Text>}
              {items.length > 1 && <Text style={styles.meta}>+{items.length - 1} more</Text>}
              {!item && order.totalItems != null && <Text style={styles.meta}>Items {order.totalItems}</Text>}
            </View>
            {total && <Text accessibilityLabel={`Order total ${total}`} style={styles.totalAmount}>{total}</Text>}
          </View>
        </View>
      </TouchableOpacity>

      <OrderTracking
        orderId={orderId}
        userId={userId}
        actions={(
          <>
            <OrderAction label="Details" accessibilityLabel="View order details" style={styles.action} onPress={onViewDetails} />
            {canRetryPay && (
              <OrderAction
                label="Retry Pay"
                accessibilityLabel="Retry payment"
                style={styles.action}
                loading={isBusy}
                disabled={isBusy}
                onPress={() => onRetryPayment(order)}
              />
            )}
            {canRate && item?.orderItemId && (
              <OrderAction
                label="Rate"
                accessibilityLabel="Rate product"
                style={styles.action}
                onPress={() => onRateOrder(order, item)}
              />
            )}
            {canCancel && (
              <OrderAction
                label="Cancel"
                accessibilityLabel="Cancel order"
                style={styles.action}
                loading={isBusy}
                disabled={isBusy}
                onPress={() => onCancelOrder(order)}
              />
            )}
            {canInvoice && (
              <>
                <OrderAction label="Invoice" accessibilityLabel="View invoice" style={styles.action} onPress={onViewInvoice} />
                <OrderAction
                  accessibilityLabel="Download invoice" icon="download-outline"
                  onPress={() => onDownloadInvoice(orderNumber)}
                  loading={downloadingOrder === orderNumber}
                  disabled={Boolean(downloadingOrder) && downloadingOrder !== orderNumber}
                  style={styles.download}
                />
              </>
            )}
          </>
        )}
      />
    </View>
  );
}

function OrdersMessage({ icon, title, description, action, onPress }) {
  return (
    <View style={styles.state}>
      <View style={styles.stateIcon}>
        <Ionicons name={icon} size={27} color={colors.goldInk} importantForAccessibility="no" />
      </View>
      <Text accessibilityRole="header" style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateText}>{description}</Text>
      <OrderAction label={action} onPress={onPress} />
    </View>
  );
}

const PgOrdersScreen = ({ navigation, route }) => {
  const reduxAccessToken = useSelector(selectAccessToken);
  const reduxUserId = useSelector(selectUserId);
  const userId = route?.params?.userId || reduxUserId;
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [downloadingOrder, setDownloadingOrder] = useState(null);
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
      setLoading(true);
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

  const handleDownloadInvoice = async (orderNumber) => {
    // One download at a time — repeated taps used to start parallel downloads.
    if (downloadingOrder) return;

    if (!reduxAccessToken) {
      Alert.alert("Error", "Session expired. Please login again.");
      return;
    }

    setDownloadingOrder(orderNumber);

    try {
      const fileUri = await downloadInvoicePDF(orderNumber, reduxAccessToken);

      Alert.alert("Success", "Invoice downloaded successfully", [
        {
          text: "Open",
          onPress: async () => {
            try {
              await openInvoicePDF(fileUri);
            } catch (e) {
              Alert.alert("Error", e.message);
            }
          },
        },
        { text: "Close" },
      ]);
    } catch (error) {
      logger.error("[Orders Download Error]", error.message);
      const order = orders.find((o) => (o.orderNumber || o.orderId) === orderNumber);
      const message = invoiceErrorMessage(error, order?.orderStatus);
      if (message) Alert.alert("Download Failed", message);
    } finally {
      setDownloadingOrder(null);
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
  const filters = [
    FILTERS[0],
    ...existingStatusFilters.filter(({ key }) => availableStatuses.has(key)),
    ...additionalFilters,
    ...existingStatusFilters.filter(({ key }) => !availableStatuses.has(key)),
  ];
  const filteredOrders = orders.filter((order) => filter === "all" || statusKey(order.orderStatus) === filter);

  return (
    <PgLayout title="My Orders" showBack onBack={() => navigation.goBack()} hideLogo>
      <View style={styles.root}>
        {userId && loading ? (
          <View style={styles.state}>
            <PgLoader label="Loading orders…" fullscreen={false} />
          </View>
        ) : loadFailed ? (
          <OrdersMessage
            icon="alert-circle-outline" title="Orders could not be loaded"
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
                {filters.map(({ key, label, icon }) => {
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
                      <Ionicons name={icon} size={14} color={colors.textSecondary} importantForAccessibility="no" />
                      <Text style={[styles.filterLabel, selected && styles.filterLabelSelected]}>{label}</Text>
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
                  downloadingOrder={downloadingOrder}
                  busyOrderId={busyOrderId}
                  onViewDetails={() => navigation.navigate("PgOrderDetails", { order: item, userId })}
                  onViewInvoice={() => navigation.navigate("PgInvoiceDetails", { order: item })}
                  onDownloadInvoice={handleDownloadInvoice}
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
  root: { flex: 1, backgroundColor: colors.bgSubtle },
  filterBar: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  filterContent: { paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm },
  filterChip: {
    flexDirection: "row", alignItems: "center", gap: space.xs,
    paddingHorizontal: space.sm, minHeight: layout.cardActionHeight,
    borderRadius: radius.pill,
  },
  filterChipSelected: { backgroundColor: colors.bgSubtle },
  filterLabel: { ...type.body, color: colors.textSecondary },
  filterLabelSelected: { ...type.bodyStrong },
  list: { padding: space.md, paddingBottom: space.xl, gap: space.sm },
  card: { ...premiumSurface, elevation: 1, shadowOpacity: 0.06, paddingHorizontal: space.md, paddingTop: space.sm },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  orderIdentity: { flex: 1, gap: 2 },
  orderNumber: { ...type.small, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  meta: { ...type.small, color: colors.textSecondary },
  products: { flexDirection: "row", alignItems: "center", paddingVertical: space.sm, gap: space.sm },
  productInfo: { flex: 1, gap: 2 },
  productName: { ...type.bodyStrong, lineHeight: 19 },
  totalRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: space.xs },
  quantities: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  totalAmount: { ...type.price, fontVariant: ["tabular-nums"] },
  action: { flex: 1 },
  download: { width: layout.touchTarget },
  state: {
    ...premiumSurface, alignItems: "center", margin: space.lg, padding: space.xl,
    gap: space.sm,
  },
  stateIcon: {
    width: 54, height: 54, borderRadius: radius.lg,
    backgroundColor: colors.primaryTint, alignItems: "center", justifyContent: "center", marginBottom: space.xs,
  },
  stateTitle: { ...type.heading, textAlign: "center", fontWeight: "700" },
  stateText: { ...type.body, textAlign: "center", color: colors.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: space.lg, gap: 12 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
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
    backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 13, alignItems: "center",
  },
  rateSubmitText: { fontSize: 14, fontWeight: "700", color: colors.onPrimary },
});

export default PgOrdersScreen;
