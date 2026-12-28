import * as pgTheme from "../theme";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Payment method choice: plain radio buttons (no boxes). Online · Wallet (· COD).
export function PaymentMethodPicker({ codAvailable, paymentMode, setPaymentMode, walletBalance, onlineOnly = false, style }) {
  const walletLabel = walletBalance != null
    ? `Wallet (₹${Number(walletBalance || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`
    : "Wallet";
  const options = [
    { id: "CASHFREE", label: "Online" },
    // Lucky draw (campaign) orders are online only, as on the website.
    ...(onlineOnly ? [] : [{ id: "WALLET", label: walletLabel }]),
    ...(codAvailable && !onlineOnly ? [{ id: "COD", label: "COD" }] : []),
  ];
  return (
    <View accessibilityRole="radiogroup" style={[styles.radioRow, style]}>
      {options.map((opt) => {
        const selected = paymentMode === opt.id;
        return (
          <TouchableOpacity
            key={opt.id}
            style={styles.radioOption}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={opt.label}
            onPress={() => setPaymentMode(opt.id)}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6 }}
          >
            <View style={[styles.radio, selected && styles.radioOn]}>
              {selected ? <View style={styles.radioDot} /> : null}
            </View>
            <Text style={[styles.radioText, selected && styles.radioTextOn]} numberOfLines={1}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function CheckoutPaymentPanel({
  codAvailable, paymentMode, setPaymentMode, payableAmount, walletBalance, couponCode,
  couponDiscount, checkoutLoading, disabled, onPay, onlineOnly = false, onlineFeeIncluded = false,
  showMethods = true, // false: the screen shows PaymentMethodPicker itself (above this bar)
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.footer}>
      {showMethods ? (
        <>
          <Text style={styles.payHeaderText}>Payment method</Text>
          <PaymentMethodPicker
            codAvailable={codAvailable}
            paymentMode={paymentMode}
            setPaymentMode={setPaymentMode}
            walletBalance={walletBalance}
            onlineOnly={onlineOnly}
            style={styles.panelRadios}
          />
        </>
      ) : null}

      <View style={[styles.footerBottomBar, !showMethods && styles.footerBottomBarOnly, { paddingBottom: pgTheme.space.md + insets.bottom }]}>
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
  panelRadios: { paddingHorizontal: pgTheme.space.lg, paddingVertical: pgTheme.space.sm },
  radioRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 28, rowGap: 10 },
  radioOption: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: pgTheme.colors.textDisabled,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.bg,
  },
  radioOn: { borderColor: pgTheme.colors.checkoutCta },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: pgTheme.colors.checkoutCta },
  radioText: { fontSize: 14, fontWeight: "500", color: pgTheme.colors.textSecondary },
  radioTextOn: { fontWeight: "600", color: pgTheme.colors.text },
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
  footerBottomBarOnly: { marginTop: 0, paddingTop: pgTheme.space.md, borderTopWidth: 0 },
  footerPriceLabel: { fontSize: pgTheme.type.small.fontSize, color: pgTheme.colors.textMuted, marginBottom: 1 },
  footerPriceValue: { fontSize: pgTheme.type.priceLarge.fontSize, fontWeight: "700", fontVariant: ["tabular-nums"], color: pgTheme.colors.text, letterSpacing: -0.3 },
  footerPriceSub: { fontSize: pgTheme.type.caption.fontSize, color: pgTheme.colors.primary, fontWeight: "500", marginTop: 2 },
  checkoutBtn: {
    minHeight: 44,
    paddingVertical: 5,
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
