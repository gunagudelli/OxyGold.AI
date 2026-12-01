import React, { memo } from "react";
import { Text, TouchableOpacity, ActivityIndicator, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

// Same gold gradient as the oxygold.ai web buttons.
export const GOLD_GRADIENT = ["#C29B27", "#8B6914"];
export const GOLD_DARK = "#8B6914";
export const GOLD = "#C29B27";

// Gold gradient fill — drop inside any button with overflow: "hidden".
export const GoldFill = memo(() => (
  <LinearGradient
    colors={GOLD_GRADIENT}
    start={{ x: 0, y: 0 }}
    end={{ x: 1, y: 0 }}
    style={StyleSheet.absoluteFill}
    pointerEvents="none"
  />
));

const PgActionButton = ({ label, onPress, disabled, loading, size = "sm", variant, icon, style }) => {
  const lg = size === "lg";
  const outline = variant === "outline";
  const inactive = disabled || loading;
  const fg = outline ? GOLD_DARK : "#FFFFFF";

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.85}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={[
        styles.btn,
        lg ? styles.btnLg : styles.btnSm,
        outline ? styles.btnOutline : styles.btnGold,
        inactive && styles.busy,
        style,
      ]}
    >
      {!outline && <GoldFill />}
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.content}>
          {!!icon && <Ionicons name={icon} size={lg ? 16 : 14} color={fg} importantForAccessibility="no" />}
          <Text style={[styles.label, lg && styles.labelLg, { color: fg }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  btn: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  btnSm: { height: 34, paddingHorizontal: 14, borderRadius: 12 },
  btnLg: { flex: 1, height: 50, paddingHorizontal: 16, borderRadius: 14 },
  btnGold: {
    backgroundColor: GOLD_DARK,
    shadowColor: GOLD_DARK,
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  btnOutline: { backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: GOLD },
  busy: { opacity: 0.6 },
  content: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { fontSize: 12, fontWeight: "600", letterSpacing: 0.2 },
  labelLg: { fontSize: 15, fontWeight: "700", letterSpacing: 0.3 },
});

export default memo(PgActionButton);
