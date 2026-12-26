import * as pgTheme from "../theme";
import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import GuestLoginSheet from "./GuestLoginSheet";

// Shown on login-only screens (Wishlist, Cart) when the user is a guest.
// Opens the half-screen OTP login; once logged in, userId changes in the
// store and the screen loads its data by itself.
const PgGuestPrompt = ({ icon = "person-circle-outline", title, subtitle }) => {
  const [showSheet, setShowSheet] = useState(false);
  return (
    <View style={s.wrap}>
      <View style={s.iconCircle}>
        <Ionicons name={icon} size={44} color={pgTheme.colors.primary} />
      </View>
      <Text style={s.title}>{title}</Text>
      {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
      <TouchableOpacity accessibilityRole="button" style={s.btn} onPress={() => setShowSheet(true)} activeOpacity={0.85}>
        <Text style={s.btnText}>Login</Text>
      </TouchableOpacity>
      <GuestLoginSheet
        visible={showSheet}
        onClose={() => setShowSheet(false)}
        onSuccess={() => setShowSheet(false)}
      />
    </View>
  );
};

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: pgTheme.space.xxl },
  iconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: pgTheme.colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: pgTheme.space.lg,
  },
  title: { fontSize: pgTheme.type.heading.fontSize, fontWeight: "600", color: pgTheme.colors.text, marginBottom: 6, textAlign: "center" },
  subtitle: { fontSize: pgTheme.type.body.fontSize, color: pgTheme.colors.textMuted, textAlign: "center", lineHeight: 19, marginBottom: 22 },
  btn: { backgroundColor: pgTheme.colors.buyNowBg, borderRadius: 10, minHeight: 46, justifyContent: "center", paddingHorizontal: 40, paddingVertical: pgTheme.space.sm },
  btnText: { color: pgTheme.colors.buyNowInk, fontSize: 14, fontWeight: "600" },
});

export default PgGuestPrompt;
