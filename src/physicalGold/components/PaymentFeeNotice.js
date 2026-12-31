import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as pgTheme from "../theme";
import { ONLINE_FEE_PERCENT } from "../utils/onlinePaymentFee";

// Cart tip, as on the website: online payment carries the 2% fee and paying
// from the OXYGOLD Wallet saves it.
const SAVE_INK = pgTheme.colors.discountInk; // same green as the "% OFF" badges
const SAVE_BG = pgTheme.colors.discountBg;

// Compact white card (same look as the cart items): green wallet icon, one
// clear line "Save 2% with OXYGOLD Wallet", a short note, and "Load" on the right.
function PaymentFeeNotice({ paymentMode = "CASHFREE", onLoadWallet, style }) {
  if (paymentMode !== "CASHFREE") return null;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.icon}>
        <Ionicons name="wallet-outline" size={17} color={SAVE_INK} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1}>
          Save <Text style={styles.percent}>{ONLINE_FEE_PERCENT}%</Text> with
          OXYGOLD Wallet
        </Text>
        <Text style={styles.note} numberOfLines={2}>
          Avoid {ONLINE_FEE_PERCENT}% Online Payment Fee
        </Text>
      </View>
      {onLoadWallet ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Load amount to OXYGOLD Wallet"
          onPress={onLoadWallet}
          activeOpacity={0.75}
          hitSlop={8}
          style={styles.loadBtn}
        >
          <Text style={styles.loadText}>Load Wallet</Text>
          <Ionicons name="chevron-forward" size={13} color={SAVE_INK} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default memo(PaymentFeeNotice);

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: pgTheme.spacing.cardPadding,
    paddingVertical: 10,
    borderRadius: pgTheme.radius.card,
    backgroundColor: pgTheme.colors.cardBg,
    borderWidth: StyleSheet.hairlineWidth, // flat: hairline, no shadow
    borderColor: pgTheme.colors.dividerLine,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: SAVE_BG,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0 },
  title: pgTheme.textStyles.headline,
  percent: { fontWeight: "700", color: SAVE_INK },
  note: { ...pgTheme.textStyles.caption, marginTop: 1, lineHeight: 16 },
  loadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    paddingLeft: pgTheme.button.paddingX.sm,
    paddingRight: pgTheme.space.sm,
    height: pgTheme.button.height.sm,
    borderRadius: pgTheme.button.radius,
    backgroundColor: SAVE_BG,
  },
  loadText: { fontSize: pgTheme.button.fontSize.sm, fontWeight: pgTheme.button.fontWeight, color: SAVE_INK },
});
