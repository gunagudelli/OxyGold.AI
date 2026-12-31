import { colors, layout, radius, space, button as BTN } from "../theme";
import React, { memo } from "react";
import { Text, TouchableOpacity, ActivityIndicator, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// Compact card buttons are 36dp tall; hitSlop restores the 48dp touch target
// without adding layout height to the card.
const COMPACT_SLOP = (layout.touchTarget - layout.cardButtonHeight) / 2;
const COMPACT_HIT_SLOP = { top: COMPACT_SLOP, bottom: COMPACT_SLOP, left: 0, right: 0 };

/**
 * `compact` + `tone` are opt-in (used by product cards only); every other
 * caller keeps the original look.
 *   tone="buy"  → solid deep-brown fill, gold text
 *   tone="cart" → white fill, gold outline, dark-gold text
 *   tone="checkout" → solid orange, white text (any size)
 *   tone="addCart"  → solid gold (colors.addToCart), white text (any size)
 */
/**
 * Design-standard button (approved 31 Dec 2026). Opt in with `kind`:
 *   kind="primary"   → solid maroon, white text (every main action)
 *   kind="secondary" → champagne fill, brown text
 *   kind="outline"   → white with gold outline (Add to Cart)
 *   kind="text"      → no background (links)
 *   size="sm" (34, inside cards) | "md" (40, forms & sheets, default) | "lg" (46, main screen action)
 *   fullWidth        → stretches to the row width
 * Flat: no shadow, no border except the outline style. Touch area is kept at
 * least 48dp with hitSlop.
 */
function DsButton({ label, onPress, disabled, loading, kind, size, icon, iconRight, fullWidth, style, accessibilityLabel }) {
  const sz = size === "sm" || size === "lg" ? size : "md";
  const height = BTN.height[sz];
  const inactive = Boolean(disabled || loading);
  const off = disabled && !loading;
  const look = off ? ds.disabled : ds[kind] || ds.primary;
  const ink = off ? colors.onActionDisabled
    : kind === "secondary" ? colors.onActionSecondary
    : kind === "outline" ? colors.onActionOutline
    : kind === "text" ? colors.actionPrimary
    : colors.onActionPrimary;
  const slop = Math.max(0, (layout.touchTarget - height) / 2);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: inactive, busy: Boolean(loading) }}
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.8}
      hitSlop={{ top: slop, bottom: slop, left: 0, right: 0 }}
      style={[
        ds.base,
        { height, paddingHorizontal: kind === "text" ? 0 : BTN.paddingX[sz] },
        look,
        fullWidth && ds.full,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : (
        <View style={ds.content}>
          {!!icon && <Ionicons name={icon} size={BTN.iconSize[sz]} color={ink} importantForAccessibility="no" />}
          <Text numberOfLines={1} style={[ds.label, { fontSize: BTN.fontSize[sz], color: ink }]}>{label}</Text>
          {!!iconRight && <Ionicons name={iconRight} size={BTN.iconSize[sz]} color={ink} importantForAccessibility="no" />}
        </View>
      )}
    </TouchableOpacity>
  );
}

function PgActionButton(props) {
  if (props.kind) return <DsButton {...props} />;
  return <LegacyActionButton {...props} />;
}

function LegacyActionButton({ label, onPress, disabled, loading, size = "sm", variant, icon, style, faceStyle, compact, tone }) {
  const large = size === "lg";
  const outline = variant === "outline";
  const success = variant === "success";
  const inactive = Boolean(disabled || loading);
  const isDisabledLook = disabled && !loading;
  let ink = success ? colors.successStrong : outline ? colors.goldInk : isDisabledLook ? colors.textMuted : colors.onCta;
  if (compact && !success && !isDisabledLook) {
    if (tone === "buy") ink = colors.buyNowInk;
    else if (tone === "cart" || outline) ink = colors.goldText;
  }
  // Solid colour tones, any size: "checkout" = orange (Buy Now), "addCart" = gold (Add to Cart).
  const solidTone = tone === "checkout" || tone === "addCart";
  if (solidTone && !success && !isDisabledLook) ink = colors.onPrimary;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: Boolean(loading) }}
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.8}
      hitSlop={compact ? COMPACT_HIT_SLOP : undefined}
      style={[compact ? styles.compactTarget : styles.target, large && styles.grow, style]}
    >
      <View style={[
        styles.face,
        large && styles.largeFace,
        outline && styles.outline,
        compact && styles.compactFace,
        compact && tone === "buy" && styles.toneBuy,
        compact && (tone === "cart" || outline) && styles.toneCart,
        tone === "checkout" && styles.toneCheckout,
        tone === "addCart" && styles.toneAddCart,
        success && styles.success,
        isDisabledLook && styles.disabled,
        faceStyle,
      ]}>
        {loading ? <ActivityIndicator size="small" color={ink} /> : (
          <View style={styles.content}>
            {!!icon && <Ionicons name={icon} size={large ? 16 : 14} color={ink} importantForAccessibility="no" />}
            <Text
              numberOfLines={compact ? 1 : 2}
              adjustsFontSizeToFit={compact}
              minimumFontScale={0.8}
              style={[styles.label, large && styles.largeLabel, compact && styles.compactLabel, { color: ink }]}
            >
              {label}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: layout.touchTarget, justifyContent: "center" },
  grow: { flex: 1 },
  face: {
    minHeight: layout.cardActionHeight,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.cta,
    borderWidth: 1,
    borderColor: colors.ctaBorder,
  },
  largeFace: { minHeight: 46, paddingHorizontal: space.sm, borderRadius: 10 },
  outline: { backgroundColor: colors.bg, borderColor: colors.ctaBorder },
  success: { backgroundColor: colors.successTint, borderColor: colors.successBorder },
  disabled: { backgroundColor: colors.bgSubtle, borderColor: colors.border },
  content: { flexDirection: "row", alignItems: "center", gap: space.xs },
  label: { fontSize: 13, textAlign: "center", flexShrink: 1, fontWeight: "600" },
  largeLabel: { fontSize: 14 },

  // Compact product-card variant
  compactTarget: { justifyContent: "center" },
  compactFace: { minHeight: layout.cardButtonHeight, paddingVertical: 0, paddingHorizontal: 6, borderRadius: radius.sm },
  compactLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.1 },
  toneBuy: { backgroundColor: colors.buyNowBg, borderColor: colors.buyNowBg },
  toneCart: { backgroundColor: colors.bg, borderColor: colors.goldAccent },
  toneCheckout: { backgroundColor: colors.buyNow, borderColor: colors.buyNow },
  toneAddCart: { backgroundColor: colors.addToCart, borderColor: colors.addToCart },
});

// Design-standard styles (used only when `kind` is set).
const ds = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center", borderRadius: BTN.radius, borderWidth: 0 },
  full: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: BTN.gap },
  label: { fontWeight: BTN.fontWeight, textAlign: "center", flexShrink: 1 },
  primary: { backgroundColor: colors.actionPrimary },
  secondary: { backgroundColor: colors.actionSecondaryBg },
  outline: { backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.actionOutline },
  text: { backgroundColor: "transparent" },
  disabled: { backgroundColor: colors.actionDisabledBg },
});

export default memo(PgActionButton);
