import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, radius, space, type, font, weight, textStyles, button } from "../theme";
import { getProductImages } from "../api/sharedCatalogReads";
import { resolveImageUrl } from "../utils/resolveImageUrl";
import ProductImage from "./ProductImage";

export function OrderAction({
  label, accessibilityLabel = label, icon, onPress, disabled, loading, expanded, style, variant,
}) {
  const inactive = Boolean(disabled || loading);
  // variant (optional): "pill" | "pillPrimary" | "pillDanger" — compact rounded buttons for the order list.
  const pill = variant ? PILL[variant] : null;
  const ink = disabled ? colors.textDisabled : pill?.ink || colors.textSecondary;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy: Boolean(loading), expanded }}
      activeOpacity={0.65}
      disabled={inactive}
      onPress={onPress}
      style={[styles.action, pill && styles.pill, pill?.box, style]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : (
        <>
          {icon && <Ionicons name={icon} size={17} color={ink} importantForAccessibility="no" />}
          {label && <Text style={[styles.actionLabel, pill && styles.pillLabel, { color: ink }]}>{label}</Text>}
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

// "24 Dec 2026, 11:56 pm" (website order history format).
export const orderDateTimeLabel = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const day = date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const h = date.getHours();
  const time = `${h % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  return `${day}, ${time}`;
};

// Online / Wallet / COD label, as the website shows it.
export const paymentModeLabel = (order) => {
  if (order?.paymentModeDisplay) return String(order.paymentModeDisplay);
  const mode = statusKey(order?.paymentMode || order?.paymentMethod);
  return mode === "CASHFREE" ? "ONLINE" : mode || undefined;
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

const MODE_PILL = { ink: colors.primaryLight, fill: colors.primaryTint };

const STATUS_STYLES = {
  CONFIRMED: positive,
  DELIVERED: positive,
  SUCCESS: positive,
  PAID: positive,
  COMPLETED: positive,
  PENDING: waiting,
  PAYMENT_PENDING: waiting,
  PROCESSING: waiting,
  SHIPPED: waiting,
  OUT_FOR_DELIVERY: waiting,
  CANCELLED: negative,
  CANCELED: negative,
  EXPIRED: negative,
  FAILED: negative,
};

// { ink, fill } colours for a status (green / amber / red / grey).
export const statusTone = (status) => STATUS_STYLES[statusKey(status)] || neutral;

// One status pill (order status) plus a payment problem and the payment
// mode as plain text — the same fields the website shows, each shown once.
export function OrderStatusLine({ order, style }) {
  const statusUpper = statusKey(order?.orderStatus);
  const payUpper = statusKey(order?.paymentStatus);
  const payOk = !payUpper || payUpper === statusUpper || ["SUCCESS", "PAID", "COMPLETED"].includes(payUpper);
  const pillStatus = statusUpper || payUpper;
  const pillText = pillStatus === "SUCCESS" ? "Successful" : statusLabel(pillStatus);
  const mode = paymentModeLabel(order);
  const side = [
    payOk ? null : `Payment ${statusLabel(payUpper).toLowerCase()}`,
    mode ? statusLabel(mode) : null,
  ].filter(Boolean).join("  ·  ");
  const tone = statusTone(pillStatus);
  return (
    <View style={[styles.statusRow, style]}>
      {pillStatus ? (
        <View style={[styles.statusPill, { backgroundColor: tone.fill }]}>
          <View style={[styles.statusDot, { backgroundColor: tone.ink }]} />
          <Text style={[styles.statusText, { color: tone.ink }]} numberOfLines={1}>{pillText}</Text>
        </View>
      ) : null}
      {side ? <Text style={styles.statusSide} numberOfLines={1}>{side}</Text> : null}
    </View>
  );
}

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

// Small "Order: SUCCESS" style tag (website order history). tone follows the status.
export function StatusPill({ label, status, plain = false }) {
  const key = statusKey(status);
  if (!label && !key) return null;
  const tone = plain ? MODE_PILL : STATUS_STYLES[key] || neutral;
  return (
    <View style={[styles.pillTag, { backgroundColor: tone.fill }]}>
      <Text style={[styles.pillTagText, { color: tone.ink }]} numberOfLines={1}>
        {label ? `${label}: ${key}` : key}
      </Text>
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

// Order-list buttons: design-standard small buttons (secondary / primary / danger tint).
const PILL = {
  pill: { ink: colors.onActionSecondary, box: { backgroundColor: colors.actionSecondaryBg } },
  pillPrimary: { ink: colors.onActionPrimary, box: { backgroundColor: colors.actionPrimary } },
  pillDanger: { ink: colors.negative, box: { backgroundColor: colors.negativeTint } },
};

const styles = StyleSheet.create({
  pill: {
    minHeight: button.height.sm, paddingHorizontal: button.paddingX.sm, borderRadius: button.radius, borderWidth: 0,
  },
  pillLabel: { fontSize: button.fontSize.sm, fontWeight: button.fontWeight },
  action: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: space.xs, minHeight: layout.touchTarget,
  },
  actionLabel: { ...type.body, fontWeight: "500", flexShrink: 1, textAlign: "center" },
  badge: {
    flexDirection: "row", alignItems: "center", alignSelf: "flex-start", flexShrink: 1,
    gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill,
  },
  badgeLabel: { ...type.small, fontWeight: "600", flexShrink: 1 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  statusPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: "600" },
  statusSide: { flexShrink: 1, fontSize: 12, fontWeight: "500", color: colors.textSecondary },
  pillTag: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  pillTagText: { fontSize: 11, fontWeight: "600", letterSpacing: 0.2 },
  imageTile: {
    width: 58, height: 58, borderRadius: radius.sm, overflow: "hidden",
    backgroundColor: colors.imageTile, alignItems: "center", justifyContent: "center",
  },
  compactImage: { width: 44, height: 44, borderRadius: radius.sm },
  image: { width: "100%", height: "100%" },
  section: {
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.dividerLine,
    paddingTop: space.lg, marginTop: space.md,
  },
  heading: { ...textStyles.title, marginBottom: space.sm },
  field: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "baseline",
    gap: space.md, paddingVertical: space.xs,
  },
  fieldLabel: { ...type.body, color: colors.textSecondary, flex: 1 },
  fieldValue: { ...type.bodyStrong, flex: 1.35, textAlign: "right", fontVariant: ["tabular-nums"] },
});
