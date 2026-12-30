import * as pgTheme from "../theme";
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ONLINE_FEE_PERCENT } from "../utils/onlinePaymentFee";

// Soft orange offer strip: light orange fill with a dashed orange outline.
const MAROON = pgTheme.colors.checkoutCta;
// Load Wallet button: the Lucky Draw deep emerald (Claim on Home is maroon).
const GREEN = "#17653D";
const MAX_FONT = 1.3;

// Home promo: "Save 2% with OXYGOLD Wallet" (same % as the Cart/Checkout tip) + a small "Load Wallet" button.
// The whole strip is tappable; the button is the visible call to action.
const HomeWalletPromo = ({ onLoadWallet, style }) => (
  <View style={[styles.wrap, style]}>
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onLoadWallet}
      accessibilityRole="button"
      accessibilityLabel={`Save ${ONLINE_FEE_PERCENT}% with OXYGOLD Wallet. Load Wallet`}
      style={styles.touch}
    >
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="wallet-outline" size={17} color={MAROON} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            Save <Text style={styles.titleAccent}>{ONLINE_FEE_PERCENT}%</Text> with OXYGOLD Wallet
          </Text>
          <Text style={styles.sub} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            Avoid the {ONLINE_FEE_PERCENT}% online payment fee at checkout
          </Text>
        </View>
        <View style={styles.btn}>
          <Text style={styles.btnText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            Load Wallet
          </Text>
          <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
        </View>
      </View>
    </TouchableOpacity>
  </View>
);

export default HomeWalletPromo;

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: pgTheme.layout.gutter },
  touch: { borderRadius: pgTheme.radius.lg },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 10,
    paddingRight: 9,
    borderRadius: pgTheme.radius.lg,
    backgroundColor: "#FFEBD6",
    borderWidth: 1.2,
    borderStyle: "dashed",
    borderColor: "#F08A24",
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8ECEA",
    borderWidth: 1,
    borderColor: "#EBCFCB",
  },
  textCol: { flex: 1, minWidth: 0 },
  title: { fontSize: 13.5, fontWeight: "700", color: pgTheme.colors.text },
  titleAccent: { color: MAROON },
  sub: { marginTop: 1, fontSize: 11.5, color: pgTheme.colors.textMuted },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: GREEN,
    borderRadius: 999,
    shadowColor: "#1F7A4D",
    shadowOpacity: 0.22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 32,
    flexShrink: 0,
  },
  btnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
});
