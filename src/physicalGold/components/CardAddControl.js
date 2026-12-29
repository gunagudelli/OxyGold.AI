import React, { memo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";

// Full-width control under a product card's details:
//   ADD TO CART  →  − qty +  once the item is in the cart;  SOLD OUT when unavailable.
// With `onBuyNow`, the row splits in two:
//   [ ADD 🛍 ] [ BUY NOW ]   →   [ − qty + ] [ BUY NOW ]
// Visual height 40dp; hitSlop brings every press target to 48dp.
const H = 40;
const SLOP = { top: 4, bottom: 4, left: 3, right: 3 };
const BUY_INK = colors.buyNow; // BUY NOW: maroon outline + text

function CardAddControl({
  name, inCart, qty = 1, outOfStock, disabled, loading, qtyBusy,
  onAdd, onIncrement, onDecrement, onBuyNow, buyingNow, stepperStyle, homeStyle, lightActions,
}) {
  const homeButton = homeStyle && styles.homeButton;
  const homeRaisedButton = homeStyle && !lightActions && styles.homeRaisedButton;
  const secondaryBorder = lightActions && styles.lightSecondary;
  const addInk = lightActions ? colors.goldInk : colors.addToCart;
  // Home ("light"): Add outlined in gold, Buy now solid brown; title case.
  const buyInk = lightActions ? colors.buyNowInk : BUY_INK;
  if (outOfStock) {
    return (
      <View style={[styles.box, styles.soldOut, homeButton]} accessible accessibilityLabel={`${name}: sold out`}>
        <Text style={[styles.soldOutText, lightActions && styles.lightSoldOut]}>{lightActions ? "Sold out" : "SOLD OUT"}</Text>
      </View>
    );
  }

  const split = Boolean(onBuyNow);
  let cartControl;
  if (inCart && onIncrement && onDecrement) {
    cartControl = (
      <View style={[styles.box, styles.stepper, split && styles.half, homeButton, secondaryBorder, stepperStyle]}>
        <Pressable
          hitSlop={SLOP}
          disabled={qtyBusy}
          onPress={onDecrement}
          accessibilityRole="button"
          accessibilityLabel={qty <= 1 ? `Remove ${name} from cart` : `Decrease quantity of ${name}`}
          style={[styles.stepBtn, split && styles.stepBtnCompact, homeStyle && split && styles.homeStepBtn]}
        >
          <Ionicons name={qty <= 1 ? "trash-outline" : "remove"} size={16} color={addInk} />
        </Pressable>
        <View style={[styles.qtyBox, homeStyle && styles.homeQtyBox]}>
          {qtyBusy
            ? <ActivityIndicator size="small" color={addInk} />
            : <Text style={[styles.qty, lightActions && styles.lightInk]} numberOfLines={homeStyle ? 1 : undefined} adjustsFontSizeToFit={homeStyle} accessibilityLabel={`Quantity ${qty}`}>{qty}</Text>}
        </View>
        <Pressable
          hitSlop={SLOP}
          disabled={qtyBusy}
          onPress={onIncrement}
          accessibilityRole="button"
          accessibilityLabel={`Increase quantity of ${name}`}
          style={[styles.stepBtn, split && styles.stepBtnCompact, homeStyle && split && styles.homeStepBtn]}
        >
          <Ionicons name="add" size={18} color={addInk} />
        </Pressable>
      </View>
    );
  } else {
    cartControl = (
      <Pressable
        hitSlop={SLOP}
        disabled={disabled || loading || buyingNow}
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel={`Add ${name} to cart`}
        accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
        style={({ pressed }) => [styles.box, styles.add, split && styles.half, homeButton, homeRaisedButton, secondaryBorder, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {loading
          ? <ActivityIndicator size="small" color={addInk} />
          : (
            <View style={[styles.addRow, homeStyle && styles.homeAddRow]}>
              <Text style={[styles.addText, homeStyle && styles.homeButtonText, lightActions && styles.lightInk]} numberOfLines={1} adjustsFontSizeToFit={homeStyle}>{lightActions ? (split ? "Add" : "Add to cart") : split ? "ADD" : "ADD TO CART"}</Text>
              <Ionicons name="bag-handle-outline" size={homeStyle ? 13 : 15} color={addInk} />
            </View>
          )}
      </Pressable>
    );
  }

  if (!split) return cartControl;

  return (
    <View style={styles.row}>
      {/* ADD on the left, BUY NOW on the right. */}
      {cartControl}
      <Pressable
        hitSlop={SLOP}
        disabled={disabled || buyingNow || loading}
        onPress={onBuyNow}
        accessibilityRole="button"
        accessibilityLabel={`Buy ${name} now`}
        accessibilityState={{ disabled: Boolean(disabled || buyingNow), busy: Boolean(buyingNow) }}
        style={({ pressed }) => [styles.box, styles.buy, styles.half, homeButton, homeRaisedButton, lightActions && styles.lightPrimary, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {buyingNow
          ? <ActivityIndicator size="small" color={buyInk} />
          : <Text style={[styles.buyText, homeStyle && styles.homeButtonText, lightActions && styles.lightBuyText]} numberOfLines={1} adjustsFontSizeToFit={homeStyle}>{lightActions ? "Buy now" : "BUY NOW"}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  half: { flex: 1, width: undefined },
  box: {
    height: H,
    width: "100%",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  // Home cards: slightly shorter buttons (38dp; hitSlop keeps the target 46dp).
  homeButton: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 2,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  homeRaisedButton: {
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  homeAddRow: { maxWidth: "100%", gap: 3 },
  homeButtonText: { flexShrink: 1, fontSize: 12, letterSpacing: 0.2 },
  // Both outlined on white: ADD = gold, BUY NOW = maroon.
  add: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.addToCart },
  buy: { backgroundColor: colors.bg, borderWidth: 1, borderColor: BUY_INK },
  // Buy now: maroon (same as Checkout / Place Order).
  lightPrimary: { backgroundColor: colors.checkoutCta, borderWidth: 1, borderColor: colors.checkoutCta, shadowOpacity: 0, elevation: 0 },
  lightSecondary: { borderWidth: 1, borderColor: colors.goldAccent, shadowOpacity: 0, elevation: 0 },
  lightInk: { color: colors.goldInk, letterSpacing: 0 },
  lightBuyText: { color: colors.buyNowInk, letterSpacing: 0, fontWeight: "700" },
  addRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  addText: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, color: colors.addToCart },
  buyText: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, color: BUY_INK },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  stepper: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.addToCart,
  },
  stepBtn: { width: 44, height: H, alignItems: "center", justifyContent: "center" },
  stepBtnCompact: { width: 30 },
  homeStepBtn: { flex: 1, width: "auto", height: 36 },
  qtyBox: { flex: 1, alignItems: "center" },
  homeQtyBox: { minWidth: 15 },
  qty: { fontSize: 14, fontWeight: "600", color: colors.addToCart },
  soldOut: { backgroundColor: colors.bgSubtle, borderWidth: 1, borderColor: colors.border },
  soldOutText: { fontSize: 12, fontWeight: "600", letterSpacing: 0.8, color: colors.cardMuted },
  lightSoldOut: { fontSize: 13, letterSpacing: 0 },
});

export default memo(CardAddControl);
