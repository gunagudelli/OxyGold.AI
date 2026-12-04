import * as pgTheme from "../theme";
import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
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
const BillRow = ({ label, sub, value, free, onPress }) => {
  const Wrap = onPress ? TouchableOpacity : View;
  return (
    <Wrap style={s.row} {...(onPress ? { onPress, activeOpacity: 0.7 } : {})}>
      <View style={{ flex: 1 }}>
        <View style={s.labelRow}>
          <Text style={s.label}>{label}</Text>
          {onPress && <Ionicons name="information-circle-outline" size={13} color={C.muted} />}
        </View>
        {!!sub && <Text style={s.sub}>{sub}</Text>}
      </View>
      <Text style={[s.value, free && s.valueFree]}>{value}</Text>
    </Wrap>
  );
};

const BillDetailsCard = ({
  itemCount = 0,
  subtotal = 0,
  making = 0,
  makingPercent = null, // e.g. 4 → "Making charges (4%)"
  handling = null,
  gst = 0,
  discount = 0, // backend discount (GST waiver when it covers the GST)
  deliveryFee = 0,
  deliveryDistanceKm = null,
  ratePerKm = null,
  couponCode,
  couponDiscount = 0,
  total = 0,
  onDiscountPress,
  style,
}) => {
  const savings = Number(discount || 0) + Number(couponDiscount || 0);
  return (
    <View style={[s.card, style]}>
      <Text style={s.title}>Bill details</Text>

      <BillRow icon="document-text-outline" label={`Items total (${itemCount})`} value={inr(subtotal)} />
      <BillRow
        icon="hammer-outline"
        label={makingPercent ? `Making charges (${formatPercent(makingPercent)})` : "Making charges"}
        value={making > 0 ? inr(making) : "FREE"}
        free={making <= 0}
      />
      {handling != null && <BillRow label="Handling charges" value={inr(handling)} />}
      <BillRow icon="receipt-outline" label="GST (3%)" value={inr(gst)} />
      {discount > 0 && (
        <BillRow
          icon="pricetag-outline"
          label={discount >= gst - 1 ? "GST paid by OXYGOLD.AI" : "Discount"}
          value={`-${inr(discount)}`}
          free
          onPress={onDiscountPress}
        />
      )}
      {couponDiscount > 0 && (
        <BillRow
          icon="ticket-outline"
          label={`Coupon${couponCode ? ` (${couponCode})` : ""}`}
          value={`-${inr(couponDiscount)}`}
          free
        />
      )}
      <BillRow
        icon="bicycle-outline"
        label={`Delivery fee${Number(deliveryDistanceKm) > 0 ? ` · ${deliveryDistanceKm} km` : ""}`}
        sub={deliveryFee > 0 && ratePerKm !== null && deliveryDistanceKm !== null ? `₹${ratePerKm}/km` : null}
        value={deliveryFee > 0 ? inr(deliveryFee) : "FREE"}
        free={deliveryFee <= 0}
      />

      <View style={s.divider} />
      <View style={s.totalRow}>
        <Text style={s.totalLabel}>Grand total</Text>
        <Text style={s.totalValue}>{inr2(total)}</Text>
      </View>

      {savings > 0 && (
        <View style={s.savings}>
          <Text style={s.savingsText}>🎉 You're saving {inr(savings)} on this order</Text>
        </View>
      )}
    </View>
  );
};

export default BillDetailsCard;

const s = StyleSheet.create({
  card: {
    marginHorizontal: pgTheme.space.md,
    padding: pgTheme.space.lg,
    backgroundColor: pgTheme.colors.bg,
    borderRadius: pgTheme.radius.lg,
    borderWidth: 1,
    borderColor: pgTheme.colors.divider,
  },
  title: { fontSize: pgTheme.type.price.fontSize, fontWeight: "600", color: C.text, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  icon: { width: 24 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: pgTheme.space.xs },
  label: { fontSize: pgTheme.type.body.fontSize, color: C.label },
  sub: { fontSize: pgTheme.type.caption.fontSize, color: C.muted, marginTop: 1 },
  value: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: C.text },
  valueFree: { color: C.free },
  divider: { height: 1, backgroundColor: C.divider, marginVertical: pgTheme.space.sm },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: pgTheme.space.xs },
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
