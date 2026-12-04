import * as pgTheme from "../theme";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function CheckoutPaymentPanel({
  codAvailable, paymentMode, setPaymentMode, payableAmount, couponCode,
  couponDiscount, checkoutLoading, disabled, onPay,
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.footer}>
      <Text style={styles.payHeaderText}>Choose Payment Method</Text>

      <View accessibilityRole="radiogroup" style={styles.payOptionsRow}>
        {[
          { id: "CASHFREE", icon: "card-outline", label: "Online" },
          ...(codAvailable ? [{ id: "COD", icon: "cash-outline", label: "Cash on Delivery" }] : []),
        ].map((opt) => {
          const selected = paymentMode === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={[styles.payOption, selected && styles.payOptionSelected]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setPaymentMode(opt.id)}
              activeOpacity={0.8}
            >
              <Ionicons name={opt.icon} size={18} color={selected ? pgTheme.colors.primary : pgTheme.colors.textMuted} />
              <Text style={[styles.payOptionText, selected && styles.payOptionTextSelected]}>
                {opt.label}
              </Text>
              {selected && <View style={styles.payOptionDot} />}
            </TouchableOpacity>
          );
        })}
      </View>

      {!codAvailable && (
        <View style={styles.payNote}>
          <Ionicons name="information-circle-outline" size={15} color={pgTheme.colors.primary} />
          <Text style={styles.payNoteText}>
            Gold & Silver products are online payment only. Cash on Delivery isn't available for this order.
          </Text>
        </View>
      )}

      <View style={[styles.footerBottomBar, { paddingBottom: pgTheme.space.md + insets.bottom }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.footerPriceLabel}>Total Amount</Text>
          <Text style={styles.footerPriceValue}>
            ₹{Number(payableAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
          {couponDiscount > 0 && (
            <Text style={styles.footerPriceSub}>Coupon {couponCode} applied</Text>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.checkoutBtn,
            disabled &&
              styles.checkoutBtnDisabled,
          ]}
          disabled={disabled}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Place order"
          accessibilityState={{ disabled, busy: checkoutLoading }}
          onPress={onPay}
        >

          {checkoutLoading ? (
            <ActivityIndicator size="small" color={pgTheme.colors.onCheckoutCta} />
          ) : (
            <Text style={styles.checkoutBtnText}>Place Order</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    backgroundColor: pgTheme.colors.footerBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: pgTheme.colors.border,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  payHeaderText: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.text,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: pgTheme.colors.bgSubtle,
  },
  payOptionsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.md,
    paddingBottom: 10,
  },
  payOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: pgTheme.space.sm,
    paddingVertical: pgTheme.space.md,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  payOptionSelected: { borderColor: pgTheme.colors.primary, backgroundColor: pgTheme.colors.primaryTint },
  payOptionText: { fontSize: pgTheme.type.body.fontSize, fontWeight: "500", color: pgTheme.colors.textNeutral },
  payOptionTextSelected: { color: pgTheme.colors.primary, fontWeight: "600" },
  payOptionDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: pgTheme.colors.primary,
  },
  payNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: pgTheme.space.lg,
    marginBottom: pgTheme.space.xs,
    paddingHorizontal: 10,
    paddingVertical: pgTheme.space.sm,
    borderRadius: pgTheme.radius.sm,
    backgroundColor: pgTheme.colors.primaryTint,
  },
  payNoteText: { flex: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: pgTheme.colors.chromeSoft },
  footerBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: pgTheme.space.md,
    flexWrap: "wrap",
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.md,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: pgTheme.colors.divider,
  },
  footerPriceLabel: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textMuted, marginBottom: 1 },
  footerPriceValue: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", color: pgTheme.colors.text, letterSpacing: -0.3 },
  footerPriceSub: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.primary, fontWeight: "500", marginTop: 2 },
  checkoutBtn: {
    minHeight: pgTheme.layout.touchTarget,
    backgroundColor: pgTheme.colors.checkoutCta,
    overflow: "hidden",
    borderRadius: pgTheme.radius.sm,
    paddingHorizontal: 28,
    minWidth: 150,
    justifyContent: "center",
    alignItems: "center",
  },
  checkoutBtnDisabled: { backgroundColor: pgTheme.colors.textDisabled },
  checkoutBtnText: {
    fontSize: pgTheme.type.price.fontSize,
    fontWeight: "700",
    color: pgTheme.colors.onCheckoutCta,
    letterSpacing: 0.2,
  },
});
