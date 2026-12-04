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
  onAdd, onIncrement, onDecrement, onBuyNow, buyingNow, stepperStyle,
}) {
  if (outOfStock) {
    return (
      <View style={[styles.box, styles.soldOut]} accessible accessibilityLabel={`${name}: sold out`}>
        <Text style={styles.soldOutText}>SOLD OUT</Text>
      </View>
    );
  }

  const split = Boolean(onBuyNow);
  let cartControl;
  if (inCart && onIncrement && onDecrement) {
    cartControl = (
      <View style={[styles.box, styles.stepper, split && styles.half, stepperStyle]}>
        <Pressable
          hitSlop={SLOP}
          disabled={qtyBusy}
          onPress={onDecrement}
          accessibilityRole="button"
          accessibilityLabel={qty <= 1 ? `Remove ${name} from cart` : `Decrease quantity of ${name}`}
          style={[styles.stepBtn, split && styles.stepBtnCompact]}
        >
          <Ionicons name={qty <= 1 ? "trash-outline" : "remove"} size={16} color={colors.addToCart} />
        </Pressable>
        <View style={styles.qtyBox}>
          {qtyBusy
            ? <ActivityIndicator size="small" color={colors.addToCart} />
            : <Text style={styles.qty} accessibilityLabel={`Quantity ${qty}`}>{qty}</Text>}
        </View>
        <Pressable
          hitSlop={SLOP}
          disabled={qtyBusy}
          onPress={onIncrement}
          accessibilityRole="button"
          accessibilityLabel={`Increase quantity of ${name}`}
          style={[styles.stepBtn, split && styles.stepBtnCompact]}
        >
          <Ionicons name="add" size={18} color={colors.addToCart} />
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
        style={({ pressed }) => [styles.box, styles.add, split && styles.half, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {loading
          ? <ActivityIndicator size="small" color={colors.addToCart} />
          : (
            <View style={styles.addRow}>
              <Text style={styles.addText} numberOfLines={1}>{split ? "ADD" : "ADD TO CART"}</Text>
              <Ionicons name="bag-handle-outline" size={15} color={colors.addToCart} />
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
        style={({ pressed }) => [styles.box, styles.buy, styles.half, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {buyingNow
          ? <ActivityIndicator size="small" color={BUY_INK} />
          : <Text style={styles.buyText} numberOfLines={1}>BUY NOW</Text>}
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
    borderRadius: H / 2, // pill
    alignItems: "center",
    justifyContent: "center",
  },
  // Both outlined on white: ADD = gold, BUY NOW = maroon.
  add: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.addToCart },
  buy: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: BUY_INK },
  addRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  addText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: colors.addToCart },
  buyText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, color: BUY_INK },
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
  qtyBox: { flex: 1, alignItems: "center" },
  qty: { fontSize: 14, fontWeight: "700", color: colors.addToCart },
  soldOut: { backgroundColor: colors.bgSubtle, borderWidth: 1, borderColor: colors.border },
  soldOutText: { fontSize: 12, fontWeight: "600", letterSpacing: 0.8, color: colors.cardMuted },
});

export default memo(CardAddControl);
