import * as pgTheme from "../theme";
import React, { useState } from "react";
import { LayoutAnimation, View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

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
  flat = false, // no card: sits straight on the page (checkout)
  collapsible = false, // subtotal + "View price breakdown" (opens the other rows) + total
  style,
}) => {
  const couponSavings = Number(couponDiscount || 0);
  const [open, setOpen] = useState(false);
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    setOpen((v) => !v);
  };
  const showRows = !collapsible || open;
  return (
    <View style={[s.card, flat && s.flat, style]}>
      <Text accessibilityRole="header" style={s.title}>Bill details</Text>

      <BillRow
        label={checkout ? `Subtotal (${itemCount} ${itemCount === 1 ? "item" : "items"})` : `Items total (${itemCount})`}
        value={checkout ? inr2(subtotal) : inr(subtotal)}
      />
      {collapsible ? (
        <TouchableOpacity
          style={s.toggle}
          onPress={toggle}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? "Hide price breakdown" : "View price breakdown"}
        >
          <Text style={s.toggleText}>{open ? "Hide price breakdown" : "View price breakdown"}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={pgTheme.colors.textMuted} />
        </TouchableOpacity>
      ) : null}
      {showRows ? (
      <>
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
      </>
      ) : null}

      <View style={s.divider} />
      <View style={[s.totalRow, checkout && s.checkoutTotalRow, collapsible && s.calmTotalRow]}>
        <Text style={[s.totalLabel, checkout && s.checkoutTotalLabel, collapsible && s.calmTotalLabel]}>{checkout ? "Total To Pay" : "Grand total"}</Text>
        <Text style={[s.totalValue, checkout && s.checkoutTotalValue, collapsible && s.calmTotalValue]}>{inr2(total)}</Text>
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
  // Plain row like the others, with a small "2%" tag (no box).
  feeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
  },
  feeLabelRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  feeLabel: { fontSize: pgTheme.type.body.fontSize, color: C.label },
  feeBadge: { borderRadius: pgTheme.radius.badge, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: "rgba(234,210,154,0.7)" },
  feeBadgeText: { fontSize: 11, fontWeight: "700", color: pgTheme.colors.warning },
  feeValue: { fontSize: pgTheme.font.body, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.accentGoldInk, fontVariant: ["tabular-nums"] },
  card: {
    marginHorizontal: pgTheme.space.md,
    padding: pgTheme.space.lg,
    backgroundColor: pgTheme.colors.cardBg,
    borderRadius: pgTheme.radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: pgTheme.colors.dividerLine,
  },
  title: { ...pgTheme.type.cardTitle, marginBottom: 10 },
  flat: { marginHorizontal: 0, padding: 0, borderWidth: 0, backgroundColor: "transparent" },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
  },
  toggleText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  rowCopy: { flex: 1, minWidth: 0 },
  label: { fontSize: pgTheme.type.body.fontSize, color: C.label },
  sub: { fontSize: pgTheme.type.caption.fontSize, color: C.muted, marginTop: 1 },
  value: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.text },
  valueFree: { color: C.free },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: pgTheme.colors.dividerLine, marginVertical: pgTheme.space.sm },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: pgTheme.space.xs },
  checkoutTotalRow: { paddingTop: pgTheme.space.sm, gap: pgTheme.space.sm },
  checkoutTotalLabel: { fontSize: pgTheme.font.title },
  // Checkout (total also shown in the bottom bar): quieter, same text colour.
  calmTotalRow: { paddingTop: 2, paddingBottom: 0 },
  calmTotalLabel: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.semibold },
  calmTotalValue: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.textTitle },
  checkoutTotalValue: { fontSize: pgTheme.font.section, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.accentGoldInk, fontVariant: ["tabular-nums"] },
  totalLabel: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.semibold, color: pgTheme.colors.textTitle },
  totalValue: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.textTitle },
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
