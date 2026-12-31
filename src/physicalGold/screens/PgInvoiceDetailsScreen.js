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
  OrderField, OrderProductImage, OrderSection, OrderStatusBadge, OrderStatusLine, StatusPill, orderAmount,
  orderDateLabel, orderDateTimeLabel, orderDisplayNumber, orderItems, paymentModeLabel, statusKey, statusLabel,
} from "../components/OrderPresentation";
import { premiumSurface } from "../components/premiumSurface";
import PgActionButton from "../components/PgActionButton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PICKUP_CENTRE, isSelfPickup } from "../utils/pickupCentre";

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

// ── Order details (website "Order History" layout) ─────────────────────────────
const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => inr2.format(n);
const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? "" : "s"}`;

function DetailsItem({ item }) {
  const variant = typeof item.variant === "string" ? item.variant : item.variant?.variantName;
  const spec = variant || [item.weight != null ? `${item.weight} g` : null, item.purity].filter(Boolean).join(" · ");
  const qty = num(item.quantity);
  const price = num(item.price);
  const line = num(item.subtotal) ?? (price != null && qty != null ? price * qty : num(item.finalItemTotal ?? item.itemTotal));
  return (
    <View style={styles.itemCard}>
      <OrderProductImage item={item} compact />
      <View style={styles.itemCopy}>
        <View style={styles.itemTop}>
          <Text style={styles.itemName} numberOfLines={2}>{item.productName || `Product #${item.productId ?? ""}`}</Text>
          {line != null && <Text style={styles.itemPrice}>{money(line)}</Text>}
        </View>
        {!!spec && <Text style={styles.itemSpec}>{spec}</Text>}
        {qty != null && (
          <Text style={styles.itemQty}>
            Qty {qty}{price != null ? `  ×  ${money(price)}` : ""}
          </Text>
        )}
      </View>
    </View>
  );
}

function SummaryRow({ label, value, tone }) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, tone === "save" && styles.sumSave]}>{label}</Text>
      <Text style={[styles.sumValue, tone === "save" && styles.sumSave]}>{value}</Text>
    </View>
  );
}

// Same rows and rules as the website's Payment Summary.
function PaymentSummary({ order, items }) {
  const count = num(order.totalItems) ?? items.length;
  const subtotal = num(order.subtotal)
    ?? (items.reduce((sum, it) => sum + (num(it.subtotal) ?? (num(it.price) ?? 0) * (num(it.quantity) ?? 0)), 0) || num(order.totalAmount));
  const making = num(order.totalMakingCharges);
  const handling = num(order.totalHandlingCharges);
  const gst = num(order.totalGstAmount);
  const discount = num(order.totalDiscountAmount);
  const coupon = num(order.couponDiscountAmount);
  const delivery = num(order.deliveryFee);
  const total = num(order.totalAmount);
  const mode = paymentModeLabel(order);
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.panelTitle}>Payment summary</Text>
      {subtotal != null && <SummaryRow label={`Subtotal (${plural(count, "item")})`} value={money(subtotal)} />}
      {making != null && <SummaryRow label="Making charges" value={money(making)} />}
      {handling != null && <SummaryRow label="Handling charges" value={money(handling)} />}
      {gst != null && <SummaryRow label="GST" value={money(gst)} />}
      {discount != null && discount > 0 && <SummaryRow label="Discount" value={`-${money(discount)}`} tone="save" />}
      {order.couponCode ? (
        <SummaryRow label={`Coupon (${order.couponCode})`} value={`-${money(coupon ?? 0)}`} tone="save" />
      ) : coupon != null && coupon > 0 ? (
        <SummaryRow label="Coupon discount" value={`-${money(coupon)}`} tone="save" />
      ) : null}
      {isSelfPickup(order) ? (
        <SummaryRow label="Self-Pickup" value="FREE" />
      ) : delivery != null ? (
        <SummaryRow label="Delivery fee" value={delivery > 0 ? money(delivery) : "FREE"} />
      ) : null}
      {total != null && (
        <View style={styles.paidRow}>
          <Text style={styles.paidLabel}>Total paid</Text>
          <Text selectable style={styles.paidValue}>{money(total)}</Text>
        </View>
      )}
      {(mode || order.paymentStatus) && (
        <View style={styles.modeRow}>
          <Text style={styles.modeText} numberOfLines={1} selectable>
            {mode || "—"}{order.txnId ? ` (${order.txnId})` : ""}
          </Text>
          <StatusPill status={order.paymentStatus} />
        </View>
      )}
    </View>
  );
}

function OrderDetailsBody({ order, userId }) {
  const items = orderItems(order);
  const placedOn = orderDateTimeLabel(order.createdAt) || orderDateTimeLabel(order.orderDate);
  const total = num(order.totalAmount);
  const pieces = num(order.totalItems) ?? items.reduce((n, it) => n + (num(it.quantity) ?? 0), 0);
  return (
    <>
      <View style={styles.panel}>
        <View style={styles.headTop}>
          <View style={styles.headCopy}>
            <Text accessibilityRole="header" style={styles.headNumber} selectable>Order #{orderDisplayNumber(order)}</Text>
            {!!placedOn && <Text style={styles.headDate}>{placedOn}</Text>}
          </View>
          {total != null && <Text style={styles.headAmount}>{money(total)}</Text>}
        </View>
        <OrderStatusLine order={order} style={styles.pills} />
      </View>

      <Text accessibilityRole="header" style={styles.kicker}>Items · {plural(pieces, "piece")}</Text>
      {items.length > 0
        ? items.map((item, index) => <DetailsItem key={item.orderItemId ?? index} item={item} />)
        : <Text style={styles.muted}>Product details unavailable</Text>}

      {isSelfPickup(order) ? (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.panelTitle}>Self-pickup</Text>
          <Text style={styles.pickupName}>{PICKUP_CENTRE.name}</Text>
          <Text selectable style={styles.address}>{PICKUP_CENTRE.address}</Text>
          <Text style={styles.pickupHint}>{PICKUP_CENTRE.timing}</Text>
        </View>
      ) : (
        <DeliveryAddress order={order} compact />
      )}
      <PaymentSummary order={order} items={items} />

      {!isSelfPickup(order) && (
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.panelTitle}>Delivery tracking</Text>
        <OrderField label="Delivery status" value={statusLabel(order.deliveryStatus)} />
        <OrderField label="Tracking number" value={order.trackingNumber} />
        <OrderTracking orderId={order.orderId || order.id} userId={userId} />
      </View>
      )}
    </>
  );
}

function DeliveryAddress({ order, compact = false }) {
  const delivery = order.delivery;
  const address = typeof delivery === "string" ? delivery : delivery?.address ?? order.address;
  const lines = [
    delivery?.flatNo ?? order.flatNo,
    address,
    delivery?.landMark ?? order.landMark,
    [delivery?.city ?? order.city, delivery?.state ?? order.state, delivery?.pinCode ?? order.pinCode]
      .filter(Boolean).join(", "),
  ].filter((line) => typeof line === "string" ? line.trim() : typeof line === "number");
  if (compact) {
    // Order details: shown only when the order has an address (as on the website).
    if (!lines.length) return null;
    return (
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.panelTitle}>Delivery address</Text>
        <Text selectable style={styles.address}>{lines.join(", ")}</Text>
      </View>
    );
  }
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
  const insets = useSafeAreaInsets();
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
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, !invoice && styles.detailsScroll]}>
          {!invoice ? (
            <OrderDetailsBody order={order} userId={userId} />
          ) : (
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
          )}
        </ScrollView>

        {showInvoiceActions && (
          <View style={[styles.actionBar, { paddingBottom: space.sm + insets.bottom }]}>
            {invoice ? (
              <>
                <PgActionButton
                  size="lg" icon="download-outline" label="Download"
                  onPress={handleDownloadPDF} loading={downloading} disabled={sharing}
                />
                <PgActionButton
                  size="lg" variant="outline" icon="share-outline" label="Share"
                  onPress={handleSharePDF} loading={sharing} disabled={downloading}
                />
              </>
            ) : (
              <PgActionButton
                size="lg" variant="outline" icon="document-text-outline" label="View invoice"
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
  // Soft warm cream page (not the neutral grey), so the white cards sit in the
  // app's cream / gold palette.
  root: { flex: 1, backgroundColor: "transparent" },
  scroll: { padding: space.lg, paddingBottom: space.xl },
  document: { ...premiumSurface, padding: space.lg },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, marginBottom: space.sm },
  headerTitle: { ...type.section, flex: 1 },
  lineItem: { paddingVertical: space.xs },
  itemDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: space.sm },
  productRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.xs },
  productCopy: { flex: 1, gap: space.xs },
  productName: { ...type.bodyStrong, lineHeight: 20 },
  muted: { ...type.body, color: colors.textSecondary, lineHeight: 20 },
  address: { ...type.body, lineHeight: 23, paddingTop: space.xs },
  total: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: space.sm,
    paddingTop: space.md, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.primaryBorder,
  },
  totalLabel: { ...type.bodyStrong, color: colors.goldInk },
  totalAmount: { ...type.priceLarge, fontWeight: "700", fontVariant: ["tabular-nums"] },
  detailsScroll: { gap: 12 },
  pickupName: { fontSize: 14, fontWeight: "600", color: colors.text },
  pickupHint: { marginTop: 6, fontSize: 12, color: colors.goldInk },
  // Borderless white cards on the cream page.
  panel: { ...premiumSurface, borderWidth: 0, padding: space.lg },
  headTop: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  headCopy: { flex: 1, minWidth: 0 },
  headNumber: { fontSize: 14, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  headDate: { marginTop: 3, fontSize: 12, color: colors.textMuted },
  headAmount: { fontSize: 16, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  pills: { marginTop: space.md },
  kicker: { ...type.cardTitle, marginTop: 4, marginLeft: 2 },
  itemCard: { ...premiumSurface, borderWidth: 0, flexDirection: "row", gap: space.md, padding: space.md },
  itemCopy: { flex: 1, minWidth: 0 },
  itemTop: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  itemName: { flex: 1, fontSize: 14, fontWeight: "600", lineHeight: 19, color: colors.text },
  itemPrice: { fontSize: 14, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  itemSpec: { marginTop: 3, fontSize: 12, color: colors.textSecondary },
  itemQty: { marginTop: 2, fontSize: 12, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  panelTitle: { ...type.cardTitle, marginBottom: space.sm },
  sumRow: { flexDirection: "row", justifyContent: "space-between", gap: space.md, paddingVertical: 5 },
  sumLabel: { fontSize: 13, color: colors.textMuted, flex: 1 },
  sumValue: { fontSize: 13, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  sumSave: { color: colors.success, fontWeight: "600" },
  paidRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "baseline",
    marginTop: space.sm, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ivoryBorder,
  },
  paidLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  paidValue: { fontSize: 16, fontWeight: "700", color: colors.goldInk, fontVariant: ["tabular-nums"] },
  modeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, marginTop: space.md },
  modeText: { flex: 1, fontSize: 12, color: colors.textSecondary },
  actionBar: {
    flexDirection: "row", gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm,
    backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardBorder,
  },
});
