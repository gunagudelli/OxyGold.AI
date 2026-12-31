import React, { useEffect, useRef } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as pgTheme from "../theme";

// Short "coupon applied" confirmation shown after the customer applies a coupon.
// Display only: closes by itself after a moment, or on tap.
const SHOW_MS = 2200;

export default function CouponAppliedToast({ visible, code, saved, onHide }) {
  const pop = useRef(new Animated.Value(0)).current;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  useEffect(() => {
    if (!visible) return undefined;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
    const t = setTimeout(() => onHideRef.current?.(), SHOW_MS);
    return () => clearTimeout(t);
  }, [visible, pop]);

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const amount = Number(saved) > 0 ? `₹${Number(saved).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onHide}>
      <Pressable style={styles.overlay} onPress={onHide} accessibilityLabel="Close">
        <Animated.View style={[styles.card, { opacity: pop, transform: [{ scale }] }]} accessibilityLiveRegion="polite">
          <View style={styles.tick}>
            <Ionicons name="checkmark" size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.title} numberOfLines={1}>'{code}' applied!</Text>
          {amount ? <Text style={styles.saved}>You saved {amount}</Text> : null}
          <Text style={styles.note}>Discount added to your bill</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(28,20,14,0.35)", padding: 32 },
  card: {
    width: "100%",
    maxWidth: 300,
    alignItems: "center",
    gap: 4,
    paddingVertical: 22,
    paddingHorizontal: 20,
    borderRadius: pgTheme.radius.sheet,
    backgroundColor: pgTheme.colors.cardBg,
  },
  tick: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pgTheme.colors.positive,
    marginBottom: 8,
  },
  title: { fontSize: pgTheme.font.title, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.textTitle },
  saved: { fontSize: pgTheme.font.section, fontWeight: pgTheme.weight.bold, color: pgTheme.colors.positive },
  note: { fontSize: pgTheme.font.caption, color: pgTheme.colors.textCaption, marginTop: 2 },
});
