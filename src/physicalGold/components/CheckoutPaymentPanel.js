import * as pgTheme from "../theme";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function CheckoutPaymentPanel({
  codAvailable, paymentMode, setPaymentMode, payableAmount, walletBalance, couponCode,
  couponDiscount, checkoutLoading, disabled, onPay, onlineOnly = false, onlineFeeIncluded = false,
}) {
  const insets = useSafeAreaInsets();
  const walletLabel = walletBalance != null
    ? `Wallet (₹${Number(walletBalance || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })})`
    : "Wallet";
  return (
    <View style={styles.footer}>
      <Text style={styles.payHeaderText}>Choose Payment Method</Text>

      <View accessibilityRole="radiogroup" style={styles.payOptionsRow}>
        {[
          { id: "CASHFREE", icon: "card-outline", label: "Online" },
          // Lucky draw (campaign) orders are online only, as on the website.
          ...(onlineOnly ? [] : [{ id: "WALLET", icon: "wallet-outline", label: walletLabel }]),
          ...(codAvailable && !onlineOnly ? [{ id: "COD", icon: "cash-outline", label: "COD" }] : []),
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
              <Ionicons
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={16}
                color={selected ? pgTheme.colors.primary : pgTheme.colors.textMuted}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={[styles.footerBottomBar, { paddingBottom: pgTheme.space.md + insets.bottom }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.footerPriceLabel}>Total payable</Text>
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
            <>
              <View style={styles.btnLabel}>
                <Text style={styles.checkoutBtnText}>Place Order</Text>
                {onlineFeeIncluded ? <Text style={styles.btnSub}>+2% online fee included</Text> : null}
              </View>
              <Ionicons name="arrow-forward" size={16} color={pgTheme.colors.onCheckoutCta} />
            </>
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
    borderTopLeftRadius: pgTheme.radius.xl,
    borderTopRightRadius: pgTheme.radius.xl,
    ...pgTheme.shadow.float,
    shadowOffset: { width: 0, height: -2 },
  },
  payHeaderText: {
    fontSize: pgTheme.type.body.fontSize,
    fontWeight: "600",
    color: pgTheme.colors.text,
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.md,
  },
  payOptionsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: pgTheme.space.lg,
    paddingVertical: pgTheme.space.sm,
  },
  payOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: pgTheme.space.xs,
    minHeight: pgTheme.layout.cardActionHeight,
    paddingHorizontal: pgTheme.space.sm,
    paddingVertical: pgTheme.space.xs,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.border,
    backgroundColor: pgTheme.colors.bgSubtle,
  },
  payOptionSelected: { borderColor: pgTheme.colors.primary, backgroundColor: pgTheme.colors.primaryTint },
  payOptionText: { flex: 1, fontSize: pgTheme.type.small.fontSize, fontWeight: "500", color: pgTheme.colors.textNeutral },
  payOptionTextSelected: { color: pgTheme.colors.primary, fontWeight: "600" },
  footerBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: pgTheme.space.md,
    flexWrap: "wrap",
    paddingHorizontal: pgTheme.space.lg,
    paddingTop: pgTheme.space.sm,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: pgTheme.colors.divider,
  },
  footerPriceLabel: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textMuted, marginBottom: 1 },
  footerPriceValue: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", fontVariant: ["tabular-nums"], color: pgTheme.colors.text, letterSpacing: -0.3 },
  footerPriceSub: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.primary, fontWeight: "500", marginTop: 2 },
  checkoutBtn: {
    minHeight: pgTheme.layout.buttonHeight,
    backgroundColor: pgTheme.colors.checkoutCta,
    borderRadius: pgTheme.radius.md,
    paddingHorizontal: pgTheme.space.md,
    flexDirection: "row",
    gap: pgTheme.space.xs,
    minWidth: 150,
    justifyContent: "center",
    alignItems: "center",
  },
  btnLabel: { alignItems: "center" },
  btnSub: { marginTop: 1, fontSize: 11, fontWeight: "600", color: pgTheme.colors.onCheckoutCta, opacity: 0.85 },
  checkoutBtnDisabled: { backgroundColor: pgTheme.colors.textDisabled },
  checkoutBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: pgTheme.colors.onCheckoutCta,
    letterSpacing: 0.2,
  },
});
