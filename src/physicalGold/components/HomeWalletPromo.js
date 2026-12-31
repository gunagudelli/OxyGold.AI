import * as pgTheme from "../theme";
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ONLINE_FEE_PERCENT } from "../utils/onlinePaymentFee";

// Soft orange offer strip: light orange fill with a dashed orange outline.
const MAROON = pgTheme.colors.checkoutCta;
// Load Wallet: green action button (theme actionGreen), standard small size.
const BTN = pgTheme.button;
const GOLD_INK = "#A8741A"; // champagne-gold accent, dark enough to read on white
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
          <Ionicons name="wallet-outline" size={17} color={GOLD_INK} />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT}>
            Save <Text style={styles.titleAccent}>{ONLINE_FEE_PERCENT}%</Text> with OXYGOLD Wallet
          </Text>
          <Text style={styles.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88} maxFontSizeMultiplier={MAX_FONT}>
            Avoid the {ONLINE_FEE_PERCENT}% online payment fee at checkout
          </Text>
        </View>
        <View style={styles.btn}>
          <Text style={styles.btnText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            Load Wallet
          </Text>
          <Ionicons name="chevron-forward" size={BTN.iconSize.sm} color={pgTheme.colors.onActionPrimary} />
        </View>
      </View>
    </TouchableOpacity>
  </View>
);

export default HomeWalletPromo;

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: pgTheme.layout.gutter },
  touch: { borderRadius: pgTheme.radius.card },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    // Slim champagne-tinted promo strip: no heavy border, no shadow.
    paddingVertical: pgTheme.space.sm,
    paddingLeft: pgTheme.spacing.cardPadding,
    paddingRight: pgTheme.space.sm,
    borderRadius: pgTheme.radius.card,
    backgroundColor: "#F8EEDA",
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  textCol: { flex: 1, minWidth: 0 },
  title: pgTheme.textStyles.headline,
  titleAccent: { color: GOLD_INK },
  sub: { ...pgTheme.textStyles.caption, marginTop: 1 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: pgTheme.colors.actionGreen,
    borderRadius: BTN.radius,
    paddingLeft: BTN.paddingX.sm,
    paddingRight: pgTheme.space.sm,
    height: BTN.height.sm,
    flexShrink: 0,
  },
  btnText: { fontSize: BTN.fontSize.sm, fontWeight: BTN.fontWeight, color: pgTheme.colors.onActionPrimary },
});
