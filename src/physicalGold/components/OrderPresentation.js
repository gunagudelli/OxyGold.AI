import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, radius, space, type } from "../theme";
import { getProductImages } from "../api/sharedCatalogReads";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import ProductImage from "./ProductImage";

export function OrderAction({
  label, accessibilityLabel = label, icon, onPress, disabled, loading, expanded, style,
}) {
  const inactive = Boolean(disabled || loading);
  const ink = disabled ? colors.textDisabled : colors.textSecondary;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy: Boolean(loading), expanded }}
      activeOpacity={0.65}
      disabled={inactive}
      onPress={onPress}
      style={[styles.action, style]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : (
        <>
          {icon && <Ionicons name={icon} size={17} color={ink} importantForAccessibility="no" />}
          {label && <Text style={[styles.actionLabel, { color: ink }]}>{label}</Text>}
        </>
      )}
    </TouchableOpacity>
  );
}

export const orderDisplayNumber = (order) => order.orderNumber || order.orderId || order.id;
export const orderItems = (order) => Array.isArray(order.items) ? order.items : [];
export const statusKey = (status) => String(status ?? "").trim().toUpperCase();

export const statusLabel = (status) =>
  statusKey(status).toLowerCase().replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

export const orderDateLabel = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 20,
});

export const orderAmount = (value) => {
  if (!["number", "string"].includes(typeof value) || String(value).trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? inr.format(number) : undefined;
};

const positive = { ink: colors.success, fill: colors.successTint, icon: "checkmark-circle-outline" };
const waiting = { ink: colors.warning, fill: colors.warningTint, icon: "time-outline" };
const negative = { ink: colors.danger, fill: colors.dangerTint, icon: "close-circle-outline" };
const neutral = { ink: colors.textSecondary, fill: colors.bgSubtle, icon: "ellipse-outline" };

const STATUS_STYLES = {
  CONFIRMED: positive,
  DELIVERED: positive,
  SUCCESS: positive,
  PAID: positive,
  PENDING: waiting,
  PROCESSING: waiting,
  SHIPPED: waiting,
  OUT_FOR_DELIVERY: waiting,
  CANCELLED: negative,
  CANCELED: negative,
  EXPIRED: negative,
  FAILED: negative,
};

export function OrderStatusBadge({ status }) {
  if (!statusKey(status)) return null;
  const { ink, fill, icon } = STATUS_STYLES[statusKey(status)] || neutral;
  return (
    <View style={[styles.badge, { backgroundColor: fill }]}>
      <Ionicons name={icon} size={15} color={ink} importantForAccessibility="no" />
      <Text style={[styles.badgeLabel, { color: ink }]}>{statusLabel(status)}</Text>
    </View>
  );
}

export function OrderProductImage({ item, compact = false }) {
  const productId = item.productId;
  const directUri = resolveImageUrl(item.imageUrl || item.productImage || item.frontViewurl || item.image);
  const [photo, setPhoto] = useState(null);

  useEffect(() => {
    if (directUri || !productId) return;
    let active = true;
    getProductImages(productId).then((images) => {
      if (!active || !images) return;
      const uri = images.frontViewUrl || images.topViewUrl || images.backViewUrl;
      setPhoto({ productId, uri });
    }).catch(() => {});
    return () => { active = false; };
  }, [directUri, productId]);

  const uri = directUri || (photo?.productId === productId ? photo?.uri : undefined);
  return (
    <View style={[styles.imageTile, compact && styles.compactImage]}>
      {uri ? (
        <ProductImage uri={uri} style={styles.image} />
      ) : (
        <Ionicons name="cube-outline" size={22} color={colors.goldInk} importantForAccessibility="no" />
      )}
    </View>
  );
}

export function OrderSection({ title, children }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
      {children}
    </View>
  );
}

export function OrderField({ label, value }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text selectable style={styles.fieldValue}>{String(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: space.xs, minHeight: layout.touchTarget,
  },
  actionLabel: { ...type.body, fontWeight: "500", flexShrink: 1, textAlign: "center" },
  badge: {
    flexDirection: "row", alignItems: "center", alignSelf: "flex-start", flexShrink: 1,
    gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill,
  },
  badgeLabel: { ...type.small, fontWeight: "700", flexShrink: 1 },
  imageTile: {
    width: 58, height: 58, borderRadius: radius.md, overflow: "hidden",
    backgroundColor: colors.imageTile, alignItems: "center", justifyContent: "center",
  },
  compactImage: { width: 44, height: 44, borderRadius: radius.sm },
  image: { width: "100%", height: "100%" },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
    paddingTop: space.lg, marginTop: space.md,
  },
  heading: { ...type.title, fontWeight: "700", marginBottom: space.sm },
  field: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "baseline",
    gap: space.md, paddingVertical: space.xs,
  },
  fieldLabel: { ...type.body, color: colors.textSecondary, flex: 1 },
  fieldValue: { ...type.bodyStrong, flex: 1.35, textAlign: "right", fontVariant: ["tabular-nums"] },
});
