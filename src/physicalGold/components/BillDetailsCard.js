import * as pgTheme from "../theme";
import React from "react";
import { View, Text, StyleSheet } from "react-native";

// "Bill details" card — shared by Cart and Checkout so both show the price
// breakdown with exactly the same look: icon + label rows, grand total and a
// savings pill.

const C = {
  text: pgTheme.colors.text,
  label: pgTheme.colors.textMuted,
  muted: pgTheme.colors.textMuted,
  free: pgTheme.colors.success,
  border: pgTheme.colors.divider,
  divider: pgTheme.colors.divider,
};

import { formatPercent } from "../utils/makingCharges";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
// Grand total always shows paise (₹1,26,562.20) — display only.
const inr2 = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Plain text rows — no leading icons, for a cleaner bill.
const BillRow = ({ label, sub, value, free }) => (
    <View style={s.row}>
      <View style={s.rowCopy}>
        <Text style={s.label}>{label}</Text>
        {!!sub && <Text style={s.sub}>{sub}</Text>}
      </View>
      <Text style={[s.value, free && s.valueFree]}>{value}</Text>
    </View>
);

const BillDetailsCard = ({
  itemCount = 0,
  subtotal = 0,
  making = 0,
  makingPercent = null, // e.g. 4 → "Making charges (4%)"
  handling = null,
  handlingAtCheckout = false,
  gst = 0,
  discount = 0,
  deliveryFee = 0,
  deliveryDistanceKm = null,
  ratePerKm = null,
  couponCode,
  couponDiscount = 0,
  onlineFee = 0, // online payment fee (2%), checkout only
  onlineFeePercent = 2,
  total = 0,
  checkout = false,
  selfPickup = false, // checkout: order collected at the pickup centre (no delivery fee)
  style,
}) => {
  const couponSavings = Number(couponDiscount || 0);
  return (
    <View style={[s.card, style]}>
      <Text accessibilityRole="header" style={s.title}>Bill details</Text>

      <BillRow
        label={checkout ? `Subtotal (${itemCount} ${itemCount === 1 ? "item" : "items"})` : `Items total (${itemCount})`}
        value={checkout ? inr2(subtotal) : inr(subtotal)}
      />
      <BillRow
        icon="hammer-outline"
        label={`${checkout ? "Making Charges" : "Making charges"}${makingPercent ? ` (${formatPercent(makingPercent)})` : ""}`}
        value={making > 0 ? (checkout ? inr2(making) : inr(making)) : "FREE"}
        free={making <= 0}
      />
      {handling != null && (
        <BillRow label={checkout ? "Handling Charges" : "Handling charges"} sub={handlingAtCheckout ? "Applied at checkout" : undefined} value={checkout ? inr2(handling) : inr(handling)} />
      )}
      <BillRow label="GST (3%)" value={checkout ? inr2(gst) : inr(gst)} />
      {discount > 0 && (
        <BillRow
          icon="pricetag-outline"
          label="Discount"
          value={`-${checkout ? inr2(discount) : inr(discount)}`}
          free
        />
      )}
      {couponDiscount > 0 && (
        <BillRow
          icon="ticket-outline"
          label={`Coupon${couponCode ? ` (${couponCode})` : ""}`}
          value={`-${checkout ? inr2(couponDiscount) : inr(couponDiscount)}`}
          free
        />
      )}
      {selfPickup ? (
        <BillRow label="Self-Pickup" value="FREE" free />
      ) : (
      <BillRow
        icon="bicycle-outline"
        label={
          checkout
            ? `Delivery${Number(deliveryDistanceKm) > 0 ? ` (${deliveryDistanceKm} km)` : ""}`
            : `Delivery fee${Number(deliveryDistanceKm) > 0 ? ` · ${deliveryDistanceKm} km` : ""}`
        }
        sub={deliveryFee > 0 && ratePerKm !== null && deliveryDistanceKm !== null ? `₹${ratePerKm}/km` : null}
        value={deliveryFee > 0 ? (checkout ? inr2(deliveryFee) : inr(deliveryFee)) : "FREE"}
        free={deliveryFee <= 0}
      />
      )}

      {onlineFee > 0 && (
        <View style={s.feeRow}>
          <View style={s.feeLabelRow}>
            <Text style={s.feeLabel}>Online payment fee</Text>
            <View style={s.feeBadge}>
              <Text style={s.feeBadgeText}>{onlineFeePercent}%</Text>
            </View>
          </View>
          <Text style={s.feeValue}>{inr2(onlineFee)}</Text>
        </View>
      )}

      <View style={s.divider} />
      <View style={[s.totalRow, checkout && s.checkoutTotalRow]}>
        <Text style={[s.totalLabel, checkout && s.checkoutTotalLabel]}>{checkout ? "Total To Pay" : "Grand total"}</Text>
        <Text style={[s.totalValue, checkout && s.checkoutTotalValue]}>{inr2(total)}</Text>
      </View>

      {couponSavings > 0 && (
        <View style={s.savings}>
          <Text style={s.savingsText}>You're saving {inr(couponSavings)} with this coupon</Text>
        </View>
      )}
    </View>
  );
};

export default BillDetailsCard;

const s = StyleSheet.create({
  feeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: pgTheme.space.xs,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: pgTheme.radius.sm,
    borderWidth: 1,
    borderColor: pgTheme.colors.goldEdge,
    backgroundColor: pgTheme.colors.warningTint,
  },
  feeLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  feeLabel: { fontSize: 13, fontWeight: "600", color: pgTheme.colors.goldInk },
  feeBadge: { borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: "rgba(234,210,154,0.7)" },
  feeBadgeText: { fontSize: 11, fontWeight: "700", color: pgTheme.colors.warning },
  feeValue: { fontSize: 13, fontWeight: "700", color: pgTheme.colors.goldInk, fontVariant: ["tabular-nums"] },
  card: {
    marginHorizontal: pgTheme.space.md,
    padding: pgTheme.space.lg,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: pgTheme.colors.divider,
  },
  title: { ...pgTheme.type.cardTitle, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  rowCopy: { flex: 1, minWidth: 0 },
  label: { fontSize: pgTheme.type.body.fontSize, color: C.label },
  sub: { fontSize: pgTheme.type.caption.fontSize, color: C.muted, marginTop: 1 },
  value: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.text },
  valueFree: { color: C.free },
  divider: { height: 1, backgroundColor: C.divider, marginVertical: pgTheme.space.sm },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: pgTheme.space.xs },
  checkoutTotalRow: { paddingTop: pgTheme.space.sm, gap: pgTheme.space.sm },
  checkoutTotalLabel: { fontSize: 16 },
  checkoutTotalValue: { fontSize: 20, fontWeight: "700", color: pgTheme.colors.goldInk, fontVariant: ["tabular-nums"] },
  totalLabel: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.text },
  totalValue: { fontSize: pgTheme.type.title.fontSize, fontWeight: "600", color: C.text },
  savings: {
    marginTop: pgTheme.space.md,
    paddingVertical: 9,
    paddingHorizontal: pgTheme.space.md,
    borderRadius: 10,
    backgroundColor: pgTheme.colors.successTint,
    alignItems: "center",
  },
  savingsText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.successDark },
});
