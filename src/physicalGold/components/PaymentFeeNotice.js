import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as pgTheme from "../theme";
import { ONLINE_FEE_PERCENT } from "../utils/onlinePaymentFee";

// Cart tip, as on the website: online payment carries the 2% fee and paying
// from the OxyGold Wallet saves it.
const GOLD_INK = pgTheme.colors.goldInk;

function PaymentFeeNotice({ paymentMode = "CASHFREE", onLoadWallet, style }) {
  if (paymentMode !== "CASHFREE") return null;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.icon}>
        <Ionicons name="wallet-outline" size={18} color={GOLD_INK} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>Save {ONLINE_FEE_PERCENT}% with OxyGold Wallet</Text>
        <Text style={styles.note}>
          Online payments carry a {ONLINE_FEE_PERCENT}% fee. Pay from your wallet at checkout to avoid it.
        </Text>
        {onLoadWallet ? (
          <TouchableOpacity
            accessibilityRole="link"
            onPress={onLoadWallet}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
            style={styles.linkRow}
          >
            <Text style={styles.link}>Load Amount</Text>
            <Ionicons name="chevron-forward" size={13} color={GOLD_INK} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

export default memo(PaymentFeeNotice);

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    padding: pgTheme.space.md,
    borderRadius: pgTheme.radius.md,
    borderWidth: 1,
    borderColor: pgTheme.colors.ivoryBorder,
    backgroundColor: pgTheme.colors.ivory,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: pgTheme.colors.pillBg,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: "700", color: pgTheme.colors.text },
  note: { marginTop: 3, fontSize: 13, lineHeight: 18, color: pgTheme.colors.textMuted },
  linkRow: { marginTop: 8, flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 2 },
  link: { fontSize: 13, fontWeight: "600", color: GOLD_INK },
});
