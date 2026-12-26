import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, radius, space } from "../theme";

// One empty / error state for every screen: ivory icon circle, title, one
// line of help and (optionally) one action. `tone="error"` tints the icon red.
function PgEmptyState({ icon = "file-tray-outline", title, text, actionLabel, onAction, actionIcon, tone, style, compact }) {
  const error = tone === "error";
  return (
    <View style={[styles.wrap, compact && styles.compact, style]} accessibilityLiveRegion="polite">
      <View style={[styles.icon, error && styles.iconError]}>
        <Ionicons name={icon} size={26} color={error ? colors.danger : colors.goldInk} importantForAccessibility="no" />
      </View>
      {!!title && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
      {!!text && <Text style={styles.text}>{text}</Text>}
      {!!actionLabel && !!onAction && (
        <TouchableOpacity style={styles.btn} onPress={onAction} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={actionLabel}>
          {!!actionIcon && <Ionicons name={actionIcon} size={16} color={colors.onPrimary} importantForAccessibility="no" />}
          <Text style={styles.btnText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: space.xl, paddingVertical: space.xxl, gap: space.sm },
  compact: { paddingVertical: space.xl },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.ivory,
    borderWidth: 1,
    borderColor: colors.ivoryBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
  },
  iconError: { backgroundColor: colors.dangerTint, borderColor: colors.dangerBorder },
  title: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  text: { fontSize: 13, lineHeight: 19, color: colors.textMuted, textAlign: "center", maxWidth: 300 },
  btn: {
    marginTop: space.md,
    minHeight: layout.buttonHeight,
    minWidth: 180,
    paddingHorizontal: space.xl,
    borderRadius: radius.md,
    backgroundColor: colors.buyNowBg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  btnText: { fontSize: 14, fontWeight: "600", color: colors.onPrimary },
});

export default memo(PgEmptyState);
