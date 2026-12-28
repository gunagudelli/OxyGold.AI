import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

// One discount style app-wide: a small soft-green "32% OFF" pill.
// Product cards, Quick View, Product Details, Cart and Checkout all use it.
export const discountBadgeStyle = {
  backgroundColor: colors.discountBg,
  borderRadius: 6,
  paddingHorizontal: 6,
  paddingVertical: 2,
};

export const discountTextStyle = {
  fontSize: 11,
  lineHeight: 14,
  fontWeight: "700",
  letterSpacing: 0.3,
  color: colors.discountInk,
};

export default function DiscountBadge({ percent, style }) {
  const value = Math.round(Number(percent) || 0);
  if (value <= 0) return null;
  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.text} numberOfLines={1}>{value}% OFF</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: discountBadgeStyle,
  text: discountTextStyle,
});
