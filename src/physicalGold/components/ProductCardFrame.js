import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ProductImage from "./ProductImage";
import { colors, radius, space } from "../theme";
import { getProductCardCopy } from "../utils/productCardContent";

/**
 * Shared product card — compact catalogue style.
 *   ┌───────────────┐
 *   │[13% OFF]     ♡│   square tile by default; photo is contained,
 *   │     photo     │   never cropped or stretched
 *   └───────────────┘
 *    Product name        2 lines max, always reserves 2 lines
 *    ₹57,450 ₹60,000     one line
 *    5 g · 22K           one line (reserved even when empty)
 *   [ ADD ] [BUY NOW]    `mediaAction` / `children`, pinned to the card bottom
 * Every row has a fixed height, so names, prices, weights and buttons line up
 * across the two columns of the grid.
 */
export default function ProductCardFrame({
  name, weight, purity, imageUri, imageLoading, price, offer, status,
  onPress, onWishlistPress, saved, saving, mediaAction, children, imageTileStyle, homeStyle,
}) {
  const { width, fontScale } = useWindowDimensions();
  const compactCopy = width < 365 || fontScale > 1.2;
  const titleLines = compactCopy ? 4 : 3;
  const { title, metadata } = getProductCardCopy(name, weight, purity);
  // Sold-out is shown by the action control when there is one; otherwise the
  // status takes the top-left badge slot (it matters more than a discount).
  const statusText = mediaAction ? null : status;
  const badge = statusText
    ? { text: statusText, style: styles.statusBadge, textStyle: styles.statusText }
    : offer
      ? { text: `${offer.percent}% OFF`, style: styles.offerBadge, textStyle: styles.offerText }
      : null;
  return (
    <View style={[styles.card, homeStyle && styles.homeCard]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${name}`}
        onPress={onPress}
        style={({ pressed }) => [styles.details, pressed && styles.pressed]}
      >
        <View style={[styles.tile, homeStyle && styles.homeTile, imageTileStyle]}>
          {imageLoading && !imageUri ? null : (
            <ProductImage uri={imageUri} style={styles.image} />
          )}
          {!!badge && (
            <View pointerEvents="none" style={[styles.badge, badge.style]}>
              <Text style={[styles.badgeText, badge.textStyle]} numberOfLines={1}>{badge.text}</Text>
            </View>
          )}
        </View>

        <View style={homeStyle ? styles.homeDescription : styles.description}>
          <Text
            numberOfLines={homeStyle ? titleLines : 2}
            adjustsFontSizeToFit={homeStyle}
            minimumFontScale={homeStyle ? 0.85 : undefined}
            style={[
              styles.name,
              homeStyle && styles.homeName,
              homeStyle && { height: Math.ceil(HOME_NAME_LINE * titleLines * fontScale) },
            ]}
          >
            {title}
          </Text>
          <View style={homeStyle ? [styles.homePrices, !compactCopy && styles.homePricesInline] : styles.priceRow}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit={homeStyle}
              style={[price ? styles.price : styles.unpriced, homeStyle && styles.homeSellingPrice]}
            >
              {price || "Price on request"}
            </Text>
            {offer && (
              <Text numberOfLines={1} adjustsFontSizeToFit={homeStyle} style={styles.mrp}>
                {offer.original}
              </Text>
            )}
            {homeStyle && compactCopy && !offer && <Text style={styles.mrpSpacer}>{" "}</Text>}
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit={homeStyle} style={[styles.meta, homeStyle && styles.homeMeta]}>
            {metadata || " "}
          </Text>
        </View>
      </Pressable>

      {onWishlistPress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
          accessibilityState={{ selected: Boolean(saved), busy: Boolean(saving), disabled: Boolean(saving) }}
          disabled={saving}
          onPress={onWishlistPress}
          style={styles.wishlistTarget}
        >
          <View style={[styles.wishlistIcon, homeStyle && styles.homeWishlistIcon]}>
            {saving ? <ActivityIndicator size="small" color={colors.wishlist} /> : (
              <Ionicons name={saved ? "heart" : "heart-outline"} size={17} color={saved ? colors.wishlist : colors.cardMuted} />
            )}
          </View>
        </Pressable>
      )}

      {!!mediaAction && <View style={styles.action}>{mediaAction}</View>}
      {!!children && <View style={styles.action}>{children}</View>}
    </View>
  );
}

const NAME_LINE = 18;
const HOME_NAME_LINE = 16;

const styles = StyleSheet.create({
  card: { flex: 1 },
  homeCard: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.cardBorder,
    padding: space.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  // flex: 1 pushes the action row to the bottom of equal-height grid cells.
  details: { flex: 1 },
  pressed: { opacity: 0.85 },
  tile: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: colors.bg,
    padding: 8,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.cardBorder,
  },
  image: { flex: 1, width: "100%" },
  // Home: a shorter photo tile on white (product photos are shot on white), no divider.
  homeTile: { aspectRatio: 1.05, padding: 8, borderRadius: 10, borderWidth: 0, backgroundColor: colors.bg },
  homeDescription: {
    paddingTop: 10,
    paddingHorizontal: 2,
  },
  homeName: { fontSize: 13, lineHeight: HOME_NAME_LINE, fontWeight: "600", includeFontPadding: false },
  homePrices: { marginTop: 2 },
  homePricesInline: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  homeSellingPrice: { flexShrink: 1, color: colors.cardPrice },
  mrpSpacer: { fontSize: 12 },
  homeMeta: { height: undefined, marginTop: space.xs },
  description: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.sm,
    marginTop: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  name: {
    fontSize: 14, lineHeight: NAME_LINE, height: NAME_LINE * 2,
    fontWeight: "600", color: colors.text,
  },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, height: 22, marginTop: 4 },
  price: { fontSize: 15, fontWeight: "700", color: colors.success, fontVariant: ["tabular-nums"] },
  mrp: { flexShrink: 1, fontSize: 12, fontWeight: "500", color: colors.cardMuted, textDecorationLine: "line-through" },
  unpriced: { fontSize: 13, color: colors.cardMuted },
  meta: { height: 16, fontSize: 12, lineHeight: 16, color: colors.cardMuted },
  action: { paddingTop: space.sm },
  badge: {
    position: "absolute", top: 8, left: 8,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
  },
  badgeText: { fontSize: 10, lineHeight: 14, fontWeight: "700", letterSpacing: 0.3 },
  offerBadge: { backgroundColor: colors.success },
  offerText: { color: colors.onPrimary },
  statusBadge: { backgroundColor: colors.dangerTint },
  statusText: { color: colors.danger },
  // 44dp target in the tile's top-right corner; the visible circle is 30dp.
  wishlistTarget: {
    position: "absolute", top: 0, right: 0, width: 44, height: 44,
    alignItems: "center", justifyContent: "center",
  },
  wishlistIcon: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center", justifyContent: "center",
  },
  homeWishlistIcon: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
