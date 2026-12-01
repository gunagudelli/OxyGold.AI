import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

export default function PgLoader({ label = "Loading…", fullscreen = true, dark = false }) {
  return (
    <View
      style={[styles.container, fullscreen && styles.fullscreen, dark && styles.dark]}
      accessibilityRole="progressbar"
      accessibilityLabel={label || "Loading"}
      accessibilityState={{ busy: true }}
    >
      <ActivityIndicator size="small" color={dark ? colors.onChromeMuted : colors.primary} />
      {!!label && <Text style={[styles.label, dark && styles.labelDark]}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 28 },
  fullscreen: { flex: 1, backgroundColor: colors.bgSubtle },
  dark: { backgroundColor: colors.chromeDeep },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: "500", textAlign: "center" },
  labelDark: { color: colors.onChromeMuted },
});
