import React, { useEffect, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSelector } from "react-redux";
import { selectAccessToken, selectUserId } from "../../store/authSlice";
import { downloadInvoicePDF, openInvoicePDF, invoiceErrorMessage, canAccessOrderInvoice } from "../../utils/downloadInvoice";
import { logger } from "../../utils/logger";
import { colors, layout, radius, space, type } from "../theme";
import { getUserOrders } from "../api/physicalGoldApi";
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

function OrderCard({ order, userId, onViewDetails, onViewInvoice, onDownloadInvoice, downloadingOrder }) {
  const orderNumber = order.orderNumber || order.orderId;
  const canInvoice = Boolean(orderNumber) && canAccessOrderInvoice(order.orderStatus);
  const placedOn = orderDateLabel(order.createdAt) || orderDateLabel(order.orderDate);
  const items = orderItems(order);
  const item = items[0];
  const total = orderAmount(order.totalAmount);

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
        orderId={order.orderId || order.id}
        userId={userId}
        actions={(
          <>
            <OrderAction label="Details" accessibilityLabel="View order details" style={styles.action} onPress={onViewDetails} />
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
                  onViewDetails={() => navigation.navigate("PgOrderDetails", { order: item, userId })}
                  onViewInvoice={() => navigation.navigate("PgInvoiceDetails", { order: item })}
                  onDownloadInvoice={handleDownloadInvoice}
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
});

export default PgOrdersScreen;
