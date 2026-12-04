import React, { memo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, space, type } from "../theme";

// `compact` (product cards): 36dp visual height, 48dp touch area via hitSlop.
const SLOP = (layout.touchTarget - layout.cardButtonHeight) / 2;
const COMPACT_HIT_SLOP = { top: SLOP, bottom: SLOP, left: 0, right: 0 };
const PILL_HEIGHT = space.xxl;
const PILL_VERTICAL_INSET = (layout.touchTarget - PILL_HEIGHT) / 2;
const BUTTON_WIDTH = layout.touchTarget - space.sm;
// Each button can extend its hit area into half of the quantity cell.
const BUTTON_HIT_SLOP = { top: 0, bottom: 0, left: space.sm, right: space.sm };

function PgQtyStepper({ qty, onIncrement, onDecrement, loading, disableIncrement, style, compact }) {
  const incrementDisabled = Boolean(loading || disableIncrement);
  const hitSlop = compact ? COMPACT_HIT_SLOP : BUTTON_HIT_SLOP;
  const ink = compact ? colors.goldText : colors.primary;
  return (
    <View style={[styles.wrap, compact && styles.compactWrap, style]}>
      <View pointerEvents="none" style={[styles.face, compact && styles.compactFace]} />
      <Pressable
        style={[styles.target, compact && styles.compactTarget]}
        hitSlop={hitSlop}
        onPress={onDecrement}
        disabled={loading}
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(loading), busy: Boolean(loading) }}
        accessibilityLabel={qty <= 1 ? "Remove from cart" : "Decrease quantity"}
      >
        <Ionicons name={qty <= 1 ? "trash-outline" : "remove"} size={16} color={ink} />
      </Pressable>

      <View style={styles.qtyBox}>
        {loading
          ? <ActivityIndicator size="small" color={ink} />
          : <Text accessibilityLabel={`Quantity ${qty}`} style={[styles.qty, compact && styles.compactQty]}>{qty}</Text>}
      </View>

      <Pressable
        style={[styles.target, compact && styles.compactTarget]}
        hitSlop={hitSlop}
        onPress={onIncrement}
        disabled={incrementDisabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: incrementDisabled, busy: Boolean(loading) }}
        accessibilityLabel="Increase quantity"
      >
        <Ionicons name="add" size={16} color={incrementDisabled ? colors.textDisabled : ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Fixed compact width so the stepper never stretches across the row
  // (Cart / Checkout); callers can still override it through `style`.
  wrap: { flexDirection: "row", alignItems: "center", minHeight: layout.touchTarget, width: 116, alignSelf: "flex-start" },
  face: {
    position: "absolute", left: space.sm, right: space.sm, top: PILL_VERTICAL_INSET,
    bottom: PILL_VERTICAL_INSET,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: 1, borderColor: colors.ctaBorder, backgroundColor: colors.bg,
  },
  target: { width: BUTTON_WIDTH, minHeight: layout.touchTarget, alignItems: "center", justifyContent: "center" },
  qtyBox: { flexGrow: 1, minWidth: space.lg, alignItems: "center", justifyContent: "center" },
  qty: { fontSize: type.label.fontSize, fontWeight: "700", color: colors.primary },

  compactWrap: { minHeight: layout.cardButtonHeight },
  compactFace: { left: 0, right: 0, top: 0, bottom: 0, borderRadius: layout.cardButtonHeight / 2, borderColor: colors.goldAccent },
  compactTarget: { width: layout.touchTarget, minHeight: layout.cardButtonHeight },
  compactQty: { fontSize: 13, fontWeight: "600", color: colors.goldText },
});

export default memo(PgQtyStepper);
