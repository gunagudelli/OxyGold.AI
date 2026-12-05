import React from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSelector } from "react-redux";
import { selectAccessToken, selectUserId } from "../../store/authSlice";
import {
  downloadInvoicePDF, openInvoicePDF, shareInvoicePDF, invoiceErrorMessage, canAccessOrderInvoice,
} from "../../utils/downloadInvoice";
import { colors, space, type } from "../theme";
import PgLayout from "../components/PgLayout";
import OrderTracking from "../components/OrderTracking";
import {
  OrderAction, OrderField, OrderProductImage, OrderSection, OrderStatusBadge, orderAmount,
  orderDateLabel, orderDisplayNumber, orderItems, statusKey, statusLabel,
} from "../components/OrderPresentation";
import { premiumSurface } from "../components/premiumSurface";

function OrderProduct({ item, invoice }) {
  const variant = typeof item.variant === "string" ? item.variant : item.variant?.variantName;
  return (
    <View style={styles.lineItem}>
      <View style={styles.productRow}>
        {!invoice && <OrderProductImage item={item} />}
        <View style={styles.productCopy}>
          <Text style={styles.productName}>{item.productName || "Order item"}</Text>
          {!!variant && <Text style={styles.muted}>{variant}</Text>}
        </View>
      </View>
      <OrderField label="Quantity" value={item.quantity} />
      <OrderField label="Weight" value={item.weight != null ? `${item.weight} g` : undefined} />
      <OrderField label="Purity" value={item.purity} />
      <OrderField label="Unit price" value={orderAmount(item.price)} />
      <OrderField label="Taxable amount" value={orderAmount(item.taxableAmount)} />
      <OrderField label="GST" value={orderAmount(item.gstAmount)} />
      {!invoice && (
        <>
          <OrderField label="Making charge" value={orderAmount(item.makingAmount)} />
          <OrderField label="Handling fee" value={orderAmount(item.handlingAmount)} />
          <OrderField label="Discount" value={orderAmount(item.discountAmount)} />
        </>
      )}
      <OrderField label="Line total" value={orderAmount(item.finalItemTotal ?? item.itemTotal)} />
    </View>
  );
}

function DeliveryAddress({ order }) {
  const delivery = order.delivery;
  const address = typeof delivery === "string" ? delivery : delivery?.address ?? order.address;
  const lines = [
    delivery?.flatNo ?? order.flatNo,
    address,
    delivery?.landMark ?? order.landMark,
    [delivery?.city ?? order.city, delivery?.state ?? order.state, delivery?.pinCode ?? order.pinCode]
      .filter(Boolean).join(", "),
  ].filter((line) => typeof line === "string" ? line.trim() : typeof line === "number");
  return (
    <OrderSection title="Delivery address">
      <Text selectable={lines.length > 0} style={lines.length > 0 ? styles.address : styles.muted}>
        {lines.length > 0 ? lines.join("\n") : "Delivery address unavailable"}
      </Text>
    </OrderSection>
  );
}

function PricingSection({ order, invoice }) {
  const paymentStatus = statusKey(order.paymentStatus);
  const confirmedPayment = paymentStatus === "SUCCESS" || paymentStatus === "PAID";
  const paidAmount = orderAmount(order.paidAmount ?? order.totalPaidAmount);
  const total = orderAmount(order.totalAmount);
  const emphasizedAmount = paidAmount ?? total;
  return (
    <OrderSection title={invoice ? "Taxes & totals" : "Price breakdown"}>
      <OrderField label="Total before GST" value={orderAmount(order.totalAmountWithoutGst)} />
      <OrderField label="Making charges" value={orderAmount(order.totalMakingCharges)} />
      <OrderField label="Handling fees" value={orderAmount(order.totalHandlingCharges)} />
      <OrderField label="Delivery fees" value={orderAmount(order.deliveryFee)} />
      <OrderField label="Total discount" value={orderAmount(order.totalDiscountAmount)} />
      <OrderField label="Coupon" value={order.couponCode} />
      <OrderField label="Coupon discount" value={orderAmount(order.couponDiscountAmount)} />
      <OrderField label="CGST" value={orderAmount(order.cgstAmount)} />
      <OrderField label="SGST" value={orderAmount(order.sgstAmount)} />
      <OrderField label="IGST" value={orderAmount(order.igstAmount)} />
      <OrderField label="Total GST" value={orderAmount(order.totalGstAmount)} />
      {paidAmount != null && <OrderField label="Order total" value={total} />}
      {emphasizedAmount != null ? (
        <View style={styles.total}>
          <Text style={styles.totalLabel}>{paidAmount != null || confirmedPayment ? "Amount paid" : "Order total"}</Text>
          <Text selectable style={styles.totalAmount}>{emphasizedAmount}</Text>
        </View>
      ) : null}
    </OrderSection>
  );
}

function OrderDocument({ navigation, route, invoice = false }) {
  const accessToken = useSelector(selectAccessToken);
  const reduxUserId = useSelector(selectUserId);
  const { order, userId = reduxUserId } = route?.params || {};
  const [downloading, setDownloading] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const invoiceBusyRef = React.useRef(false);

  React.useEffect(() => {
    if (order) return;
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate("PgOrders");
  }, [order, navigation]);

  if (!order) return null;

  const orderNumber = order.orderNumber || order.orderId || "";
  const showInvoiceActions = Boolean(orderNumber) && canAccessOrderInvoice(order.orderStatus);
  const items = orderItems(order);

  const handleDownloadPDF = async () => {
    if (!showInvoiceActions || invoiceBusyRef.current) return;
    if (!accessToken) {
      Alert.alert('Error', 'Session expired. Please login again.');
      return;
    }

    invoiceBusyRef.current = true;
    setDownloading(true);
    try {
      const fileUri = await downloadInvoicePDF(orderNumber, accessToken);
      Alert.alert('Success', 'Invoice downloaded successfully', [
        {
          text: 'Open',
          onPress: async () => {
            try {
              await openInvoicePDF(fileUri);
            } catch (e) {
              Alert.alert('Error', e.message);
            }
          },
        },
        { text: 'Close' },
      ]);
    } catch (error) {
      const message = invoiceErrorMessage(error, order.orderStatus);
      if (message) Alert.alert('Download Failed', message);
    } finally {
      invoiceBusyRef.current = false;
      setDownloading(false);
    }
  };

  const handleSharePDF = async () => {
    if (!showInvoiceActions || invoiceBusyRef.current) return;
    if (!accessToken) {
      Alert.alert('Error', 'Session expired. Please login again.');
      return;
    }

    invoiceBusyRef.current = true;
    setSharing(true);
    try {
      const fileUri = await downloadInvoicePDF(orderNumber, accessToken);
      await shareInvoicePDF(fileUri);
    } catch (error) {
      const message = invoiceErrorMessage(error, order.orderStatus);
      if (message) Alert.alert('Share Failed', message);
    } finally {
      invoiceBusyRef.current = false;
      setSharing(false);
    }
  };

  return (
    <PgLayout title={invoice ? "Invoice" : "Order Details"} showBack onBack={() => navigation.goBack()} hideLogo>
      <View style={styles.root}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <View style={styles.document}>
            <View style={styles.headerRow}>
              <Text accessibilityRole="header" style={styles.headerTitle}>{invoice ? "Invoice summary" : "Order summary"}</Text>
              <OrderStatusBadge status={order.orderStatus} />
            </View>
            {invoice && <OrderField label="Invoice number" value={order.invoiceNumber || "Unavailable"} />}
            <OrderField label="Order number" value={orderDisplayNumber(order)} />
            <OrderField label="Order date" value={orderDateLabel(order.createdAt) || orderDateLabel(order.orderDate)} />
            {invoice && <OrderField label="Invoice date" value={orderDateLabel(order.invoiceDate)} />}
            {!invoice && <OrderField label="Items" value={order.totalItems} />}

            {invoice && (
              <OrderSection title="Customer details">
                <OrderField label="Name" value={order.userName} />
                <OrderField label="Email" value={order.userEmail} />
                <OrderField label="Phone" value={order.phoneNumber} />
                {!order.userName && !order.userEmail && !order.phoneNumber && (
                  <Text style={styles.muted}>Customer details unavailable</Text>
                )}
              </OrderSection>
            )}

            <OrderSection title={invoice ? "Invoice items" : "Products"}>
              {items.length > 0 ? items.map((item, index) => (
                <React.Fragment key={item.orderItemId ?? index}>
                  {index > 0 && <View style={styles.itemDivider} />}
                  <OrderProduct item={item} invoice={invoice} />
                </React.Fragment>
              )) : <Text style={styles.muted}>Product details unavailable</Text>}
            </OrderSection>

            {!invoice && <DeliveryAddress order={order} />}
            <OrderSection title="Payment information">
              <OrderField label="Status" value={statusLabel(order.paymentStatus) || "Unavailable"} />
              <OrderField label="Method" value={order.paymentModeDisplay || order.paymentMode || order.paymentMethod} />
              <OrderField label="Transaction ID" value={order.txnId} />
            </OrderSection>
            <PricingSection order={order} invoice={invoice} />

            {invoice ? (
              <DeliveryAddress order={order} />
            ) : (
              <OrderSection title="Delivery tracking">
                <OrderField label="Delivery status" value={statusLabel(order.deliveryStatus)} />
                <OrderField label="Tracking number" value={order.trackingNumber} />
                <OrderTracking orderId={order.orderId || order.id} userId={userId} />
              </OrderSection>
            )}
          </View>
        </ScrollView>

        {showInvoiceActions && (
          <View style={styles.actionBar}>
            {invoice ? (
              <>
                <OrderAction
                  label="Download Invoice" icon="download-outline" style={styles.action}
                  onPress={handleDownloadPDF} loading={downloading} disabled={sharing}
                />
                <OrderAction
                  label="Share Invoice" icon="share-outline" style={styles.action}
                  onPress={handleSharePDF} loading={sharing} disabled={downloading}
                />
              </>
            ) : (
              <OrderAction
                label="View Invoice" icon="document-text-outline" style={styles.action}
                onPress={() => navigation.navigate("PgInvoiceDetails", { order })}
              />
            )}
          </View>
        )}
      </View>
    </PgLayout>
  );
}

export function PgOrderDetailsScreen(props) {
  return <OrderDocument {...props} />;
}

export default function PgInvoiceDetailsScreen(props) {
  return <OrderDocument {...props} invoice />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgSubtle },
  scroll: { padding: space.lg, paddingBottom: space.xl },
  document: { ...premiumSurface, padding: space.lg },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, marginBottom: space.sm },
  headerTitle: { ...type.heading, fontWeight: "700", flex: 1 },
  lineItem: { paddingVertical: space.xs },
  itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: space.sm },
  productRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.xs },
  productCopy: { flex: 1, gap: space.xs },
  productName: { ...type.bodyStrong, fontWeight: "700", lineHeight: 20 },
  muted: { ...type.body, color: colors.textSecondary, lineHeight: 20 },
  address: { ...type.body, lineHeight: 23, paddingTop: space.xs },
  total: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: space.sm,
    paddingTop: space.md, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.primaryBorder,
  },
  totalLabel: { ...type.bodyStrong, color: colors.goldInk },
  totalAmount: { ...type.priceLarge, fontWeight: "700", fontVariant: ["tabular-nums"] },
  actionBar: {
    flexDirection: "row", gap: space.sm, paddingHorizontal: space.lg,
    backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardBorder,
  },
  action: { flex: 1 },
});
